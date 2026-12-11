import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

const PM_COOKIE_NAME = "claspo_pm_session"

function base64UrlToUint8Array(base64url: string): Uint8Array {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/")
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=")
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function decodeBase64UrlJson<T>(base64url: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(base64url)
    const text = new TextDecoder().decode(bytes)
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

async function verifyPMCookieEdge(token: string | undefined): Promise<boolean> {
  if (!token || !token.includes(".")) return false
  const parts = token.split(".")
  if (parts.length !== 2) return false
  const [payload, signature] = parts
  if (!payload || !signature) return false

  const secret = process.env.PRODUCT_MANAGER_SESSION_SECRET || process.env.NEXTAUTH_SECRET
  if (!secret || secret.trim().length < 16) return false

  try {
    const enc = new TextEncoder()
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    )

    const sigBytes = base64UrlToUint8Array(signature)
    const valid = await crypto.subtle.verify("HMAC", key, sigBytes as BufferSource, enc.encode(payload))
    if (!valid) return false

    const session = decodeBase64UrlJson<{
      role?: string
      roles?: string[]
      email?: string
      managerId?: string
      tokenVersion?: number
      expiresAt?: number
    }>(payload)

    if (!session) return false
    const now = Math.floor(Date.now() / 1000)
    if (!session.expiresAt || session.expiresAt < now) return false
    const hasValidRole =
      Boolean(session.role && session.role.trim().length > 0) ||
      (Array.isArray(session.roles) && session.roles.length > 0)
    if (!hasValidRole) return false
    if (!session.email || !session.managerId) return false
    if (typeof session.tokenVersion !== "number" || session.tokenVersion < 1) return false

    return true
  } catch {
    return false
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (
    pathname === "/api/product-manager/auth/login" ||
    pathname === "/api/product-manager/auth/logout"
  ) {
    return NextResponse.next()
  }

  const token = request.cookies.get(PM_COOKIE_NAME)?.value
  const isValid = await verifyPMCookieEdge(token)

  if (!isValid) {
    if (pathname.startsWith("/api/product-manager")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const loginUrl = new URL("/secure-product-login?error=unauthorized", request.url)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/secure-product-manager/:path*", "/api/product-manager/:path*"],
}
