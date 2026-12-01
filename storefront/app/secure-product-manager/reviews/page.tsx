import { redirect } from "next/navigation"
import { getProductManagerSession } from "@/lib/pm-auth"
import {
  buildProductManagerReviewsData,
  getProducts,
  invalidateProductsCache,
} from "@/lib/sheets"
import ReviewsClient from "./ReviewsClient"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Product Reviews – CLASPO Product Manager",
}

export default async function ManagerReviewsPage() {
  const session = await getProductManagerSession()
  if (!session) {
    redirect("/secure-product-login?error=unauthorized")
  }

  invalidateProductsCache()
  const products = await getProducts(true)
  const initialPayload = buildProductManagerReviewsData(products)

  return <ReviewsClient initialPayload={initialPayload} />
}
