import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { getCustomerWalletSummary, getUserByEmail } from "@/lib/sheets"

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 })
  }

  try {
    const user = await getUserByEmail(session.user.email)
    const customerId = user?.userId || session.user.email.toLowerCase()
    const summary = await getCustomerWalletSummary(customerId)
    return NextResponse.json(summary)
  } catch (err: any) {
    console.error("Failed to fetch wallet summary:", err)
    return NextResponse.json({ error: "Unable to load CLASPO Wallet." }, { status: 500 })
  }
}
