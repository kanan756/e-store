import { getAllOrders, getProducts } from "@/lib/sheets"
import { paginateItems, sortByDateDesc } from "@/lib/pagination"
import OrderTrackingClient from "./OrderTrackingClient"

export const metadata = {
  title: "Order Tracking Management – CLASPO Product Manager",
}

export default async function OrderTrackingPage() {
  const [allOrders, products] = await Promise.all([
    getAllOrders(),
    getProducts(true),
  ])

  const sorted = sortByDateDesc(allOrders, (o) => o.createdAt)
  const initialStatusCounts: Record<string, number> = {}
  for (const o of sorted) {
    const s = o.orderStatus || "Processing"
    initialStatusCounts[s] = (initialStatusCounts[s] || 0) + 1
  }

  const acceptedOrders = sorted.filter((o) => o.orderStatus === "Accepted")
  const { items: initialOrders, pagination: initialPagination } = paginateItems(acceptedOrders, 1, 10)

  return (
    <OrderTrackingClient
      initialOrders={initialOrders}
      initialPagination={initialPagination}
      initialStatusCounts={initialStatusCounts}
      products={products}
    />
  )
}
