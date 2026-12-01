import { getProductMetrics, getProducts, invalidateProductsCache } from "@/lib/sheets"
import DashboardClient from "./DashboardClient"

export const dynamic = "force-dynamic"

export default async function ProductManagerHomePage() {
  invalidateProductsCache()
  const metrics = await getProductMetrics()
  const initialProducts = await getProducts(true)

  return (
    <DashboardClient
      initialMetrics={metrics}
      initialProducts={initialProducts}
    />
  )
}
