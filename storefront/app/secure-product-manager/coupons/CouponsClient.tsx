"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Image from "next/image"
import {
  formatIstDisplay,
  isoToIstDateAndTime,
  istDateTimeToIso,
  type CouponStatus,
} from "@/lib/coupons"

interface PmCoupon {
  couponId: string
  couponCode: string
  discountPercentage: number
  validFrom: string
  validTill: string
  bannerImageUrl: string
  bannerImagePublicId: string
  isPublished: boolean
  isEnabled: boolean
  createdAt: string
  updatedAt: string
  status: CouponStatus
  usedCount?: number
}

const STATUS_BADGE: Record<CouponStatus, { bg: string; color: string; border: string }> = {
  Active: { bg: "#ECFDF5", color: "#059669", border: "#A7F3D0" },
  Scheduled: { bg: "#EFF6FF", color: "#2563EB", border: "#BFDBFE" },
  Expired: { bg: "#F3F4F6", color: "#6B7280", border: "#E5E7EB" },
  Disabled: { bg: "#FEF2F2", color: "#DC2626", border: "#FECACA" },
}

export default function CouponsClient() {
  const [coupons, setCoupons] = useState<PmCoupon[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [toast, setToast] = useState("")
  const [statusFilter, setStatusFilter] = useState<"All" | CouponStatus>("All")
  const [searchQuery, setSearchQuery] = useState("")

  // Form state
  const [showForm, setShowForm] = useState(false)
  const [editingCoupon, setEditingCoupon] = useState<PmCoupon | null>(null)
  const [couponCode, setCouponCode] = useState("")
  const [generatingCode, setGeneratingCode] = useState(false)
  const [discountPercentage, setDiscountPercentage] = useState("")
  const [validFromDate, setValidFromDate] = useState("")
  const [validFromTime, setValidFromTime] = useState("")
  const [validTillDate, setValidTillDate] = useState("")
  const [validTillTime, setValidTillTime] = useState("")
  const [bannerImageUrl, setBannerImageUrl] = useState("")
  const [bannerImagePublicId, setBannerImagePublicId] = useState("")
  const [uploadingBanner, setUploadingBanner] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState("")
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(""), 3500)
  }

  const fetchCoupons = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await fetch("/api/product-manager/coupons", { cache: "no-store" })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Failed to load coupons")
      } else {
        setCoupons(data.coupons || [])
      }
    } catch {
      setError("Network error while loading coupons.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchCoupons()
  }, [fetchCoupons])

  const fetchGeneratedCode = useCallback(async () => {
    setGeneratingCode(true)
    try {
      const res = await fetch("/api/product-manager/coupons/generate-code", { cache: "no-store" })
      const data = await res.json()
      if (res.ok && data.couponCode) {
        setCouponCode(data.couponCode)
      } else {
        setFormError(data.error || "Failed to generate coupon code.")
      }
    } catch {
      setFormError("Network error generating coupon code.")
    } finally {
      setGeneratingCode(false)
    }
  }, [])

  function openCreateForm() {
    setEditingCoupon(null)
    setFormError("")
    setDiscountPercentage("")
    const nowIst = isoToIstDateAndTime(new Date().toISOString())
    const weekLaterIst = isoToIstDateAndTime(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString())
    setValidFromDate(nowIst.date)
    setValidFromTime(nowIst.time)
    setValidTillDate(weekLaterIst.date)
    setValidTillTime(weekLaterIst.time)
    setBannerImageUrl("")
    setBannerImagePublicId("")
    setShowForm(true)
    void fetchGeneratedCode()
  }

  function openEditForm(coupon: PmCoupon) {
    setEditingCoupon(coupon)
    setFormError("")
    setCouponCode(coupon.couponCode)
    setDiscountPercentage(String(coupon.discountPercentage))
    const fromIst = isoToIstDateAndTime(coupon.validFrom)
    const tillIst = isoToIstDateAndTime(coupon.validTill)
    setValidFromDate(fromIst.date)
    setValidFromTime(fromIst.time)
    setValidTillDate(tillIst.date)
    setValidTillTime(tillIst.time)
    setBannerImageUrl(coupon.bannerImageUrl || "")
    setBannerImagePublicId(coupon.bannerImagePublicId || "")
    setShowForm(true)
  }

  async function handleBannerUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setFormError("")
    setUploadingBanner(true)
    try {
      const formData = new FormData()
      formData.append("file", file)
      formData.append("productId", "coupon_banners")
      formData.append("resourceType", "image")

      const res = await fetch("/api/product-manager/upload", {
        method: "POST",
        body: formData,
      })
      const data = await res.json()
      if (!res.ok || !data.media?.url) {
        setFormError(data.error || "Failed to upload banner image.")
      } else {
        setBannerImageUrl(data.media.url)
        setBannerImagePublicId(data.media.publicId || "")
        showToast("Banner image uploaded to Cloudinary.")
      }
    } catch {
      setFormError("Network error uploading banner image.")
    } finally {
      setUploadingBanner(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  async function handleSaveCoupon(publishBanner: boolean) {
    setFormError("")

    const pct = Number(discountPercentage)
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      setFormError("Discount percentage must be greater than 0 and not exceed 100.")
      return
    }

    if (!validFromDate || !validFromTime || !validTillDate || !validTillTime) {
      setFormError("Please select start and expiry dates and times.")
      return
    }

    const fromIso = istDateTimeToIso(validFromDate, validFromTime)
    const tillIso = istDateTimeToIso(validTillDate, validTillTime)
    if (!fromIso || !tillIso) {
      setFormError("Invalid date or time format.")
      return
    }

    if (new Date(tillIso).getTime() <= new Date(fromIso).getTime()) {
      setFormError("Expiry date and time must be later than the starting date and time.")
      return
    }

    if (publishBanner && !bannerImageUrl) {
      setFormError("Please upload a banner image before publishing.")
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        couponCode,
        discountPercentage: pct,
        validFromDate,
        validFromTime,
        validTillDate,
        validTillTime,
        bannerImageUrl,
        bannerImagePublicId,
        isPublished: publishBanner,
        isEnabled: editingCoupon ? editingCoupon.isEnabled : true,
      }

      const url = editingCoupon
        ? `/api/product-manager/coupons/${encodeURIComponent(editingCoupon.couponId)}`
        : "/api/product-manager/coupons"

      const res = await fetch(url, {
        method: editingCoupon ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.error || "Failed to save coupon.")
        return
      }

      showToast(
        publishBanner
          ? `Coupon ${data.coupon?.couponCode || couponCode} saved and published!`
          : `Coupon ${data.coupon?.couponCode || couponCode} saved.`
      )
      setShowForm(false)
      setEditingCoupon(null)
      await fetchCoupons()
    } catch {
      setFormError("Network error saving coupon.")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleToggleEnabled(coupon: PmCoupon) {
    setTogglingId(coupon.couponId)
    try {
      const res = await fetch(
        `/api/product-manager/coupons/${encodeURIComponent(coupon.couponId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isEnabled: !coupon.isEnabled }),
        }
      )
      const data = await res.json()
      if (!res.ok) {
        showToast("Error: " + (data.error || "Failed to update coupon"))
      } else {
        showToast(coupon.isEnabled ? "Coupon disabled." : "Coupon enabled.")
        await fetchCoupons()
      }
    } catch {
      showToast("Error: Network error updating coupon.")
    } finally {
      setTogglingId(null)
    }
  }

  const filteredCoupons = coupons.filter((c) => {
    if (statusFilter !== "All" && c.status !== statusFilter) return false
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase()
      return c.couponCode.toLowerCase().includes(q)
    }
    return true
  })

  const statusCounts = {
    All: coupons.length,
    Active: coupons.filter((c) => c.status === "Active").length,
    Scheduled: coupons.filter((c) => c.status === "Scheduled").length,
    Expired: coupons.filter((c) => c.status === "Expired").length,
    Disabled: coupons.filter((c) => c.status === "Disabled").length,
  }

  return (
    <div>
      {toast && (
        <div
          style={{
            position: "fixed",
            top: 20,
            right: 20,
            background: toast.startsWith("Error") ? "#DC2626" : "#16a34a",
            color: "#fff",
            padding: "12px 20px",
            borderRadius: 10,
            fontWeight: 600,
            fontSize: 14,
            zIndex: 9999,
            boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
          }}
        >
          {toast}
        </div>
      )}

      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 22,
        }}
      >
        <div>
          <h1 className="pm-page-title">Coupon Management</h1>
          <p style={{ fontSize: 14, color: "#6B7280", marginTop: 4, marginBottom: 0 }}>
            Create promotional coupons, upload hero banners, and manage active discounts (IST / Asia/Kolkata).
          </p>
        </div>
        <button type="button" className="pm-btn pm-btn-primary" onClick={openCreateForm}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Create Coupon
        </button>
      </div>

      {/* Create / Edit Coupon Form */}
      {showForm && (
        <div className="pm-card" style={{ padding: 24, marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0, color: "#17191C" }}>
              {editingCoupon ? `Edit Coupon (${editingCoupon.couponCode})` : "Create New Coupon"}
            </h2>
            <button
              type="button"
              className="pm-btn pm-btn-secondary"
              style={{ padding: "6px 12px", fontSize: 13 }}
              onClick={() => {
                setShowForm(false)
                setEditingCoupon(null)
              }}
            >
              Cancel
            </button>
          </div>

          {formError && (
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                color: "#B91C1C",
                padding: "10px 14px",
                borderRadius: 8,
                fontSize: 13.5,
                fontWeight: 600,
                marginBottom: 16,
              }}
            >
              {formError}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18 }}>
            {/* Auto-generated Coupon Code */}
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 6 }}>
                Coupon Code (Auto-Generated, 9 Characters)
              </label>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="text"
                  value={generatingCode ? "Generating..." : couponCode}
                  readOnly
                  style={{
                    flex: 1,
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: "1px solid #D1D5DB",
                    background: "#F9FAFB",
                    fontFamily: "monospace",
                    fontWeight: 800,
                    fontSize: 16,
                    letterSpacing: "0.1em",
                    color: "#17191C",
                  }}
                />
                {!editingCoupon && (
                  <button
                    type="button"
                    className="pm-btn pm-btn-secondary"
                    style={{ padding: "10px 14px", fontSize: 13 }}
                    disabled={generatingCode}
                    onClick={fetchGeneratedCode}
                  >
                    Regenerate
                  </button>
                )}
              </div>
              <p style={{ fontSize: 12, color: "#6B7280", marginTop: 4, marginBottom: 0 }}>
                Automatically generated 9-character uppercase alphanumeric code.
              </p>
            </div>

            {/* Discount Percentage */}
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 6 }}>
                Discount Percentage (%) *
              </label>
              <input
                type="number"
                min={0.01}
                max={100}
                step="0.01"
                placeholder="e.g. 15"
                value={discountPercentage}
                onChange={(e) => setDiscountPercentage(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid #D1D5DB",
                  fontSize: 14,
                }}
              />
              <p style={{ fontSize: 12, color: "#6B7280", marginTop: 4, marginBottom: 0 }}>
                Must be greater than 0 and up to 100%.
              </p>
            </div>

            {/* Valid From */}
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 6 }}>
                Valid From (IST / Asia/Kolkata) *
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <input
                  type="date"
                  value={validFromDate}
                  onChange={(e) => setValidFromDate(e.target.value)}
                  style={{ padding: "9px 10px", borderRadius: 8, border: "1px solid #D1D5DB", fontSize: 13.5 }}
                />
                <input
                  type="time"
                  value={validFromTime}
                  onChange={(e) => setValidFromTime(e.target.value)}
                  style={{ padding: "9px 10px", borderRadius: 8, border: "1px solid #D1D5DB", fontSize: 13.5 }}
                />
              </div>
            </div>

            {/* Valid Till */}
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 6 }}>
                Valid Till / Expiry (IST / Asia/Kolkata) *
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <input
                  type="date"
                  value={validTillDate}
                  onChange={(e) => setValidTillDate(e.target.value)}
                  style={{ padding: "9px 10px", borderRadius: 8, border: "1px solid #D1D5DB", fontSize: 13.5 }}
                />
                <input
                  type="time"
                  value={validTillTime}
                  onChange={(e) => setValidTillTime(e.target.value)}
                  style={{ padding: "9px 10px", borderRadius: 8, border: "1px solid #D1D5DB", fontSize: 13.5 }}
                />
              </div>
            </div>
          </div>

          {/* Banner Upload & Preview */}
          <div style={{ marginTop: 20, paddingTop: 18, borderTop: "1px solid #E5E7EB" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
              <div>
                <label style={{ fontSize: 13.5, fontWeight: 700, color: "#374151" }}>
                  Coupon Hero Banner Image (Cloudinary)
                </label>
                <p style={{ fontSize: 12, color: "#6B7280", margin: "2px 0 0" }}>
                  Original image is preserved; coupon code &amp; discount are rendered as a responsive UI overlay.
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handleBannerUpload}
                  style={{ display: "none" }}
                />
                <button
                  type="button"
                  className="pm-btn pm-btn-secondary"
                  disabled={uploadingBanner}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadingBanner
                    ? "Uploading..."
                    : bannerImageUrl
                    ? "Replace Image"
                    : "Upload Banner Image"}
                </button>
              </div>
            </div>

            {bannerImageUrl && (
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  maxWidth: 600,
                  height: 240,
                  borderRadius: 12,
                  overflow: "hidden",
                  border: "1px solid #E5E7EB",
                  background: "#F9FAFB",
                }}
              >
                <Image
                  src={bannerImageUrl}
                  alt="Coupon Banner Preview"
                  fill
                  unoptimized
                  style={{ objectFit: "cover" }}
                />
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "linear-gradient(to top, rgba(17,24,39,0.82) 0%, rgba(17,24,39,0.2) 55%, transparent 100%)",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-end",
                    padding: 16,
                    color: "#FFFFFF",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <span
                        style={{
                          background: "#F36B12",
                          color: "#FFFFFF",
                          fontSize: 12,
                          fontWeight: 800,
                          padding: "4px 10px",
                          borderRadius: 6,
                          display: "inline-block",
                          marginBottom: 6,
                        }}
                      >
                        {discountPercentage ? `${discountPercentage}% OFF` : "DISCOUNT"}
                      </span>
                      <div style={{ fontSize: 12, color: "#E5E7EB" }}>
                        {validTillDate && validTillTime
                          ? `Valid till ${validTillDate} ${validTillTime} IST`
                          : "Validity preview"}
                      </div>
                    </div>
                    <div
                      style={{
                        background: "rgba(255,255,255,0.95)",
                        color: "#17191C",
                        padding: "6px 12px",
                        borderRadius: 8,
                        fontFamily: "monospace",
                        fontWeight: 800,
                        fontSize: 14,
                        letterSpacing: "0.08em",
                        border: "1.5px dashed #F36B12",
                      }}
                    >
                      {couponCode || "CODE"}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Form Actions */}
          <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 22 }}>
            <button
              type="button"
              className="pm-btn pm-btn-secondary"
              disabled={submitting || uploadingBanner || generatingCode}
              onClick={() => handleSaveCoupon(false)}
            >
              {submitting ? "Saving..." : "Save Without Publishing"}
            </button>
            <button
              type="button"
              className="pm-btn pm-btn-primary"
              disabled={submitting || uploadingBanner || generatingCode}
              onClick={() => handleSaveCoupon(true)}
            >
              {submitting ? "Publishing..." : "Publish / Upload Banner"}
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div
        className="pm-card"
        style={{
          padding: "14px 18px",
          marginBottom: 20,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {(["All", "Active", "Scheduled", "Expired", "Disabled"] as const).map((tab) => {
            const active = statusFilter === tab
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`pm-btn ${active ? "pm-btn-primary" : "pm-btn-secondary"}`}
                style={{ padding: "7px 14px", fontSize: 13, borderRadius: 9999 }}
              >
                {tab} ({statusCounts[tab]})
              </button>
            )
          })}
        </div>

        <input
          type="text"
          placeholder="Search by coupon code..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            minWidth: 220,
            padding: "8px 12px",
            borderRadius: 8,
            border: "1px solid #D1D5DB",
            fontSize: 13.5,
          }}
        />
      </div>

      {/* Coupons List */}
      {loading ? (
        <div className="pm-card" style={{ padding: 36, textAlign: "center", color: "#6B7280" }}>
          Loading coupons...
        </div>
      ) : error ? (
        <div className="pm-card" style={{ padding: 24, color: "#DC2626", fontWeight: 600 }}>
          {error}
        </div>
      ) : filteredCoupons.length === 0 ? (
        <div className="pm-card" style={{ padding: 36, textAlign: "center", color: "#6B7280" }}>
          No coupons found. Click &ldquo;Create Coupon&rdquo; to create your first promotional offer.
        </div>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {filteredCoupons.map((coupon) => {
            const badge = STATUS_BADGE[coupon.status]
            return (
              <div
                key={coupon.couponId}
                className="pm-card"
                style={{
                  padding: 16,
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", flex: "1 1 360px" }}>
                  <div
                    style={{
                      position: "relative",
                      width: 112,
                      height: 68,
                      borderRadius: 8,
                      overflow: "hidden",
                      border: "1px solid #E5E7EB",
                      background: "#F3F4F6",
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {coupon.bannerImageUrl ? (
                      <Image
                        src={coupon.bannerImageUrl}
                        alt={coupon.couponCode}
                        fill
                        unoptimized
                        style={{ objectFit: "cover" }}
                      />
                    ) : (
                      <span style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 600 }}>No Banner</span>
                    )}
                  </div>

                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
                      <span
                        style={{
                          fontFamily: "monospace",
                          fontSize: 16,
                          fontWeight: 800,
                          letterSpacing: "0.08em",
                          color: "#17191C",
                          background: "#FFF7ED",
                          border: "1px dashed #F36B12",
                          padding: "3px 10px",
                          borderRadius: 6,
                        }}
                      >
                        {coupon.couponCode}
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 800, color: "#F36B12" }}>
                        {coupon.discountPercentage}% OFF
                      </span>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          padding: "3px 9px",
                          borderRadius: 9999,
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`,
                        }}
                      >
                        {coupon.status}
                      </span>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          padding: "3px 9px",
                          borderRadius: 9999,
                          background: coupon.isPublished ? "#FFF0E5" : "#F3F4F6",
                          color: coupon.isPublished ? "#D9570A" : "#6B7280",
                        }}
                      >
                        {coupon.isPublished ? "Published" : "Unpublished"}
                      </span>
                    </div>

                    <div style={{ fontSize: 12.5, color: "#4B5563", display: "flex", flexWrap: "wrap", gap: "6px 16px" }}>
                      <span>
                        <strong>Start:</strong> {formatIstDisplay(coupon.validFrom)}
                      </span>
                      <span>
                        <strong>Expiry:</strong> {formatIstDisplay(coupon.validTill)}
                      </span>
                      <span>
                        <strong>Redemptions:</strong> {coupon.usedCount ?? 0}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <button
                    type="button"
                    className="pm-btn pm-btn-secondary"
                    style={{ padding: "7px 14px", fontSize: 13 }}
                    onClick={() => openEditForm(coupon)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="pm-btn pm-btn-secondary"
                    disabled={togglingId === coupon.couponId}
                    style={{
                      padding: "7px 14px",
                      fontSize: 13,
                      color: coupon.isEnabled ? "#DC2626" : "#059669",
                      borderColor: coupon.isEnabled ? "#FECACA" : "#A7F3D0",
                    }}
                    onClick={() => handleToggleEnabled(coupon)}
                  >
                    {togglingId === coupon.couponId
                      ? "Updating..."
                      : coupon.isEnabled
                      ? "Disable"
                      : "Enable"}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
