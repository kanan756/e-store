import { getOrderStatusCountsFromSheet, getPaginatedOrdersFromSheet } from "@/lib/sheets"
import OrdersClient from "./OrdersClient"

export const metadata = {
  title: "Orders – CLASPO Product Manager",
}

export default async function OrdersPage() {
  const [{ orders, pagination }, statusCounts] = await Promise.all([
    getPaginatedOrdersFromSheet(1, 10),
    getOrderStatusCountsFromSheet(),
  ])
  return (
    <OrdersClient
      initialOrders={orders}
      initialPagination={pagination}
      initialStatusCounts={statusCounts}
    />
  )
}
