import { NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getProductManagerSession } from "@/lib/pm-auth"
import { getCouponById, updateCoupon, withCouponLock } from "@/lib/sheets"
import { getCouponStatus, istDateTimeToIso } from "@/lib/coupons"
import { deleteProductMedia } from "@/lib/cloudinary"

const updateCouponSchema = z.object({
  discountPercentage: z.coerce
    .number()
    .gt(0, "Discount percentage must be greater than 0.")
    .max(100, "Discount percentage cannot exceed 100.")
    .optional(),
  validFromDate: z.string().trim().optional(),
  validFromTime: z.string().trim().optional(),
  validTillDate: z.string().trim().optional(),
  validTillTime: z.string().trim().optional(),
  bannerImageUrl: z.string().trim().optional(),
  bannerImagePublicId: z.string().trim().optional(),
  isPublished: z.boolean().optional(),
  isEnabled: z.boolean().optional(),
})

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ couponId: string }> }
) {
  const session = await getProductManagerSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized access" }, { status: 401 })
  }

  try {
    const { couponId } = await params
    if (!couponId) {
      return NextResponse.json({ error: "Coupon ID is required" }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const parsed = updateCouponSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      )
    }

    const data = parsed.data

    const result = await withCouponLock(async () => {
      const existing = await getCouponById(couponId)
      if (!existing) {
        return { notFound: true as const }
      }

      let nextValidFrom = existing.validFrom
      let nextValidTill = existing.validTill

      if (data.validFromDate !== undefined || data.validFromTime !== undefined) {
        if (!data.validFromDate || !data.validFromTime) {
          throw new Error("Both Valid From date and time are required.")
        }
        const iso = istDateTimeToIso(data.validFromDate, data.validFromTime)
        if (!iso) throw new Error("Invalid Valid From date or time.")
        nextValidFrom = iso
      }

      if (data.validTillDate !== undefined || data.validTillTime !== undefined) {
        if (!data.validTillDate || !data.validTillTime) {
          throw new Error("Both Valid Till date and time are required.")
        }
        const iso = istDateTimeToIso(data.validTillDate, data.validTillTime)
        if (!iso) throw new Error("Invalid Valid Till date or time.")
        nextValidTill = iso
      }

      if (new Date(nextValidTill).getTime() <= new Date(nextValidFrom).getTime()) {
        throw new Error("Expiry date and time must be later than the starting date and time.")
      }

      const nextBannerUrl = data.bannerImageUrl ?? existing.bannerImageUrl
      const nextBannerPublicId = data.bannerImagePublicId ?? existing.bannerImagePublicId
      const nextPublished = data.isPublished ?? existing.isPublished

      if (nextPublished && !nextBannerUrl) {
        throw new Error("Please upload a coupon banner image before publishing.")
      }

      if (
        data.bannerImagePublicId !== undefined &&
        existing.bannerImagePublicId &&
        existing.bannerImagePublicId !== data.bannerImagePublicId
      ) {
        await deleteProductMedia(existing.bannerImagePublicId, "image").catch(() => false)
      }

      const updated = await updateCoupon(couponId, {
        discountPercentage:
          data.discountPercentage !== undefined
            ? Math.round(data.discountPercentage * 100) / 100
            : existing.discountPercentage,
        validFrom: nextValidFrom,
        validTill: nextValidTill,
        bannerImageUrl: nextBannerUrl,
        bannerImagePublicId: nextBannerPublicId,
        isPublished: nextPublished,
        isEnabled: data.isEnabled ?? existing.isEnabled,
      })

      return { notFound: false as const, coupon: updated }
    })

    if (result.notFound || !result.coupon) {
      return NextResponse.json({ error: "Coupon not found" }, { status: 404 })
    }

    revalidatePath("/")
    return NextResponse.json({
      success: true,
      coupon: {
        ...result.coupon,
        status: getCouponStatus(result.coupon),
      },
    })
  } catch (err: any) {
    console.error("[PM] PATCH /api/product-manager/coupons/[couponId]:", err)
    const msg = err?.message || "Failed to update coupon"
    const status =
      msg.includes("required") || msg.includes("Invalid") || msg.includes("later") || msg.includes("upload")
        ? 400
        : 500
    return NextResponse.json({ error: msg }, { status })
  }
}
