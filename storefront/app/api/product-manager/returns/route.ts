import { NextResponse } from "next/server"
import { getProductManagerSession } from "@/lib/pm-auth"
import { getAllOrders, getProducts, getReturnRequests } from "@/lib/sheets"

export async function GET() {
  const session = await getProductManagerSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const [returns, orders, products] = await Promise.all([
      getReturnRequests(),
      getAllOrders(),
      getProducts(true),
    ])

    const orderMap = new Map(orders.map((o) => [o.orderId, o]))
    const productMap = new Map(products.map((p) => [p.productId || p.id, p]))

    const enriched = returns.map((r) => {
      const order = orderMap.get(r.orderId)
      const firstPid = (r.productId || "").split(",")[0]
      const product = productMap.get(firstPid)
      const pack =
        r.packId && Array.isArray(product?.packOptions)
          ? product.packOptions.find((p) => p.id === (r.packId || "").split(",")[0])
          : undefined

      let orderItems: Array<{ name: string; packLabel?: string; quantity: number; imageUrl?: string }> = []
      try {
        if (order?.items && order.items.trim().startsWith("[")) {
          const parsed = JSON.parse(order.items)
          if (Array.isArray(parsed)) {
            orderItems = parsed.map((it) => ({
              name: String(it.name || "Product"),
              packLabel: it.packLabel ? String(it.packLabel) : undefined,
              quantity: Math.max(1, Math.floor(Number(it.quantity ?? it.qty) || 1)),
              imageUrl: it.imageUrl ? String(it.imageUrl) : undefined,
            }))
          }
        }
      } catch {}

      return {
        ...r,
        customerName: order?.customerName || "Customer",
        customerEmail: order?.email || "",
        customerPhone: order?.phoneNumber || "",
        productName:
          orderItems.length > 1
            ? `Full Order (${orderItems.length} items)`
            : orderItems[0]?.name || product?.name || r.productId,
        productImage: orderItems[0]?.imageUrl || product?.primaryImage || product?.imageUrl || "",
        packLabel:
          orderItems.length > 1
            ? `${r.returnQuantity} total units`
            : orderItems[0]?.packLabel || pack?.label || (r.packId ? r.packId : "Standard"),
        orderItems,
      }
    })

    return NextResponse.json({ returns: enriched })
  } catch (err: any) {
    console.error("Failed to load manager return requests:", err)
    return NextResponse.json({ error: "Failed to load return requests" }, { status: 500 })
  }
}
