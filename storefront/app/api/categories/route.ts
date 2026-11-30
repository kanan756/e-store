import { NextResponse } from "next/server"
import { getCategories } from "@/lib/sheets"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET() {
  try {
    const categories = await getCategories()
    return NextResponse.json({ success: true, categories })
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch categories" },
      { status: 500 }
    )
  }
}
