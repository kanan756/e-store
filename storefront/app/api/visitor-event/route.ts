import { NextResponse } from "next/server"

export async function POST(request: Request) {
  // Ordinary browsing activities are strictly cached locally on device (IndexedDB)
  // and must NOT be saved to Google Sheets or backend databases.
  return NextResponse.json({ success: true, message: "Ordinary browsing activity is cached locally on client device." })
}
