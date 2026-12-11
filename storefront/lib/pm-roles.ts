export type PMRole =
  | "super_admin"
  | "order_status_manager"
  | "return_cancel_manager"
  | "refund_manager"
  | "catalog_manager"

export interface PMRoleDefinition {
  id: PMRole
  label: string
  shortLabel: string
  description: string
}

export const PM_ROLE_DEFINITIONS: PMRoleDefinition[] = [
  {
    id: "super_admin",
    label: "Main Admin (Full Access)",
    shortLabel: "Main Admin",
    description: "Full access to all portal modules, user accounts, and role assignments.",
  },
  {
    id: "order_status_manager",
    label: "Order Status Manager",
    shortLabel: "Order Status",
    description: "Accept orders and update order status (Packing, Ready to Ship, Shipping, Collected).",
  },
  {
    id: "return_cancel_manager",
    label: "Return & Cancellation Manager",
    shortLabel: "Returns & Cancellations",
    description: "Review, approve, or reject customer return and cancellation requests & shipments.",
  },
  {
    id: "refund_manager",
    label: "Refund & Credit Manager",
    shortLabel: "Refunds",
    description: "Manage cancelled/returned product refund status and approve wallet/payment refunds.",
  },
  {
    id: "catalog_manager",
    label: "Catalog & Marketing Manager",
    shortLabel: "Catalog & Content",
    description: "Manage products, inventory, reviews, blogs, and discount coupons.",
  },
]

const VALID_ROLES = new Set<PMRole>(PM_ROLE_DEFINITIONS.map((r) => r.id))

/**
 * Parse comma-separated roles from Google Sheets.
 * Legacy `"product_manager"` automatically maps to `["super_admin"]`.
 */
export function parsePMRoles(raw: string | undefined | null): PMRole[] {
  const cleaned = String(raw ?? "").trim().toLowerCase()
  if (!cleaned) return []
  if (cleaned === "product_manager") return ["super_admin"]

  const parts = cleaned
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)

  const roles: PMRole[] = []
  for (const part of parts) {
    if (part === "product_manager") {
      if (!roles.includes("super_admin")) roles.push("super_admin")
    } else if (VALID_ROLES.has(part as PMRole) && !roles.includes(part as PMRole)) {
      roles.push(part as PMRole)
    }
  }
  return roles
}

export function serializePMRoles(roles: PMRole[]): string {
  const unique = Array.from(new Set(roles.filter((r) => VALID_ROLES.has(r))))
  if (unique.includes("super_admin")) return "super_admin"
  return unique.join(",")
}

export function hasPMRole(
  userRoles: readonly PMRole[] | undefined,
  allowedRoles: readonly PMRole[]
): boolean {
  if (!userRoles || userRoles.length === 0) return false
  if (userRoles.includes("super_admin")) return true
  return allowedRoles.some((r) => userRoles.includes(r))
}

export function getPMRoleLabel(role: PMRole): string {
  return PM_ROLE_DEFINITIONS.find((d) => d.id === role)?.shortLabel ?? role
}

export function canAccessPMPath(userRoles: readonly PMRole[] | undefined, pathname: string): boolean {
  if (!userRoles || userRoles.length === 0) return false
  if (userRoles.includes("super_admin")) return true

  if (pathname === "/secure-product-manager" || pathname === "/secure-product-manager/notifications") {
    return true
  }
  if (pathname.startsWith("/secure-product-manager/users")) {
    return false
  }
  if (
    pathname.startsWith("/secure-product-manager/order-tracking") ||
    pathname.startsWith("/secure-product-manager/orders")
  ) {
    return hasPMRole(userRoles, ["order_status_manager", "return_cancel_manager", "refund_manager"])
  }
  if (pathname.startsWith("/secure-product-manager/returns")) {
    return hasPMRole(userRoles, ["return_cancel_manager", "refund_manager"])
  }
  if (
    pathname.startsWith("/secure-product-manager/products") ||
    pathname.startsWith("/secure-product-manager/reviews") ||
    pathname.startsWith("/secure-product-manager/blogs") ||
    pathname.startsWith("/secure-product-manager/coupons")
  ) {
    return hasPMRole(userRoles, ["catalog_manager"])
  }
  return false
}
