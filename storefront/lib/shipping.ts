/**
 * @file lib/shipping.ts
 * @description Centralized business logic and constants for shipping calculations.
 */

/**
 * Free shipping threshold: Orders with merchandise subtotal strictly greater than ₹899
 * qualify for free shipping.
 * - Subtotal <= 899 -> Standard Delhivery shipping charge applies.
 * - Subtotal > 899 -> Free shipping (₹0).
 */
export const FREE_SHIPPING_THRESHOLD = 899

export function isEligibleForFreeShipping(subtotal: number): boolean {
  return typeof subtotal === "number" && subtotal > FREE_SHIPPING_THRESHOLD
}
