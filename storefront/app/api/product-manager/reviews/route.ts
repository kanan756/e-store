import { NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { getProductManagerSession } from "@/lib/pm-auth"
import {
  buildProductManagerReviewsData,
  getProductById,
  getProducts,
  invalidateProductsCache,
  updateProductById,
} from "@/lib/sheets"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const session = await getProductManagerSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized access" }, { status: 401 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const productId = searchParams.get("productId")?.trim() || undefined

    invalidateProductsCache()
    const products = await getProducts(true)
    const payload = buildProductManagerReviewsData(products, productId)

    return NextResponse.json(
      {
        success: true,
        ...payload,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    )
  } catch (err: any) {
    console.error("Manager fetch reviews error:", err)
    return NextResponse.json(
      { error: err?.message || "Failed to fetch reviews from Google Sheets." },
      { status: 500 }
    )
  }
}

export async function DELETE(request: Request) {
  const session = await getProductManagerSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized access" }, { status: 401 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const productId = searchParams.get("productId")?.trim() || ""
    const reviewId = searchParams.get("reviewId")?.trim() || ""

    if (!productId || !reviewId) {
      return NextResponse.json(
        { error: "Both productId and reviewId are required." },
        { status: 400 }
      )
    }

    invalidateProductsCache()
    const product = await getProductById(productId)
    if (!product) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 })
    }

    const existingReviews = Array.isArray(product.reviews) ? product.reviews : []
    const nextReviews = existingReviews.filter((r) => r.id !== reviewId)

    if (nextReviews.length === existingReviews.length) {
      return NextResponse.json({ error: "Review not found." }, { status: 404 })
    }

    const updated = await updateProductById(product.id, { reviews: nextReviews })
    if (!updated) {
      return NextResponse.json({ error: "Failed to remove review from Google Sheets." }, { status: 500 })
    }

    revalidatePath("/")
    revalidatePath("/products")
    if (product.handle) {
      revalidatePath(`/products/${product.handle}`)
    }

    return NextResponse.json({
      success: true,
      message: "Review deleted from Google Sheets.",
    })
  } catch (err: any) {
    console.error("Manager delete review error:", err)
    return NextResponse.json(
      { error: err?.message || "Failed to delete review." },
      { status: 500 }
    )
  }
}
