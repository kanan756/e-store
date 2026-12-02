import { NextResponse } from "next/server"
import { z } from "zod"
import { getProductManagerSession } from "@/lib/pm-auth"
import { getAllOrders, updateReturnRequestStatus, type ReturnStatus } from "@/lib/sheets"

const updateReturnSchema = z.object({
  nextStatus: z.enum(["Approved", "Return Received", "Wallet Credited", "Rejected"]),
  managerRemarks: z.string().trim().max(1000).optional(),
  approvedAmount: z.number().min(0).optional(),
})

export async function PATCH(
  request: Request,
  context: { params: Promise<{ returnId: string }> }
) {
  const session = await getProductManagerSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { returnId } = await context.params
    const body = await request.json()
    const parsed = updateReturnSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid return update" },
        { status: 400 }
      )
    }

    const result = await updateReturnRequestStatus({
      returnId,
      nextStatus: parsed.data.nextStatus as ReturnStatus,
      managerRemarks: parsed.data.managerRemarks,
      approvedAmount: parsed.data.approvedAmount,
    })

    // Best-effort customer email notification
    try {
      const orders = await getAllOrders()
      const order = orders.find((o) => o.orderId === result.record.orderId)
      if (order?.email) {
        const { sendReturnStatusEmail } = await import("@/lib/email")
        await sendReturnStatusEmail({
          to: order.email,
          customerName: order.customerName || "Customer",
          returnId: result.record.returnId,
          orderId: result.record.orderId,
          status: result.record.returnStatus,
          amount:
            result.record.returnStatus === "Wallet Credited"
              ? result.record.approvedAmount
              : result.record.requestedAmount,
          remarks: result.record.managerRemarks || undefined,
          walletBalance: result.walletCredited?.availableBalance,
        })
      }
    } catch (emailErr) {
      console.error("Failed to send return status email:", emailErr)
    }

    return NextResponse.json({
      success: true,
      returnRequest: result.record,
      walletCredited: result.walletCredited,
    })
  } catch (err: any) {
    const msg = err?.message || "Failed to update return request."
    const status = msg.includes("not found") ? 404 : msg.includes("Invalid") || msg.includes("required") ? 400 : 500
    return NextResponse.json({ error: msg }, { status })
  }
}
