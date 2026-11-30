import { signOut } from "next-auth/react"
import { broadcastCustomerLogout } from "@/lib/device-activity"

/**
 * Performs a clean customer logout:
 * 1. Clears the customer's local browsing activity cache from IndexedDB on this device.
 * 2. Emits a cross-tab synchronization event via BroadcastChannel & LocalStorage so all open tabs clear their local cache.
 * 3. Does NOT delete Google Sheets activity records.
 * 4. Calls NextAuth signOut to invalidate session and redirect to login.
 */
export async function customerSignOut(options?: {
  userId?: string
  callbackUrl?: string
}): Promise<void> {
  const { userId, callbackUrl = "/login" } = options || {}

  try {
    // 1 & 2: Clear local device cache & notify all other open tabs
    await broadcastCustomerLogout(userId)
  } catch (err) {
    console.error("Error clearing local device activity during logout:", err)
  }

  // 3. Complete NextAuth signout
  await signOut({ callbackUrl })
}
