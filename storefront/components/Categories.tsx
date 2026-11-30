"use client"

import Link from "next/link"
import Image from "next/image"
import type { Category } from "@/lib/categories"
import { DEFAULT_CLASPO_CATEGORIES } from "@/lib/categories"

interface CategoriesProps {
  categories?: Category[]
}

export default function Categories({ categories }: CategoriesProps) {
  const displayCategories = categories && categories.length > 0 ? categories : DEFAULT_CLASPO_CATEGORIES

  return (
    <section style={{ background: "#F5F5F5", padding: "80px 0", borderBottom: "1px solid #E5E5E5" }}>
      <div style={{ maxWidth: 1360, margin: "0 auto", padding: "0 24px" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "48px", flexWrap: "wrap", gap: "20px" }}>
          <div>
            <div
              style={{
                display: "inline-block",
                background: "#FFF0E5",
                color: "#D9570A",
                fontSize: "12px",
                fontWeight: 800,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                padding: "6px 14px",
                borderRadius: "4px",
                border: "1px solid rgba(243, 107, 18, 0.25)",
                marginBottom: "12px",
              }}
            >
              Curated Collections
            </div>
            <h2
              style={{
                fontSize: "clamp(26px, 3.5vw, 36px)",
                fontWeight: 900,
                letterSpacing: "-0.02em",
                color: "#17191C",
                fontFamily: "var(--font-sora), sans-serif",
                margin: "0 0 8px",
              }}
            >
              Discover Smarter Living
            </h2>
            <p style={{ fontSize: "16px", color: "#747474", margin: 0, maxWidth: "600px" }}>
              Explore practical products designed to make every corner of your home more functional.
            </p>
          </div>

          <Link
            href="/products"
            style={{
              color: "#F36B12",
              fontSize: "14px",
              fontWeight: 700,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              transition: "transform 0.15s ease, color 0.15s ease",
            }}
            onMouseEnter={e => {
              e.currentTarget.style.color = "#D9570A"
              e.currentTarget.style.transform = "translateX(3px)"
            }}
            onMouseLeave={e => {
              e.currentTarget.style.color = "#F36B12"
              e.currentTarget.style.transform = "translateX(0)"
            }}
          >
            <span>View All Categories</span>
            <span style={{ fontSize: "16px" }}>&rarr;</span>
          </Link>
        </div>

        {/* Dynamic Category Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))",
            gap: "24px",
          }}
        >
          {displayCategories.map(cat => {
            const href = `/products?category=${encodeURIComponent(cat.name)}`
            const img = cat.imageUrl || "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?q=80&w=800"
            const badge = cat.badge || "Featured"

            return (
              <Link
                key={cat.id || cat.name}
                href={href}
                style={{
                  background: "#FFFFFF",
                  borderRadius: "12px",
                  border: "1px solid #E5E5E5",
                  overflow: "hidden",
                  textDecoration: "none",
                  display: "flex",
                  flexDirection: "column",
                  boxShadow: "0 2px 10px rgba(0, 0, 0, 0.03)",
                  transition: "transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease",
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = "#F36B12"
                  e.currentTarget.style.transform = "translateY(-4px)"
                  e.currentTarget.style.boxShadow = "0 10px 24px rgba(243, 107, 18, 0.12)"
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = "#E5E5E5"
                  e.currentTarget.style.transform = "translateY(0)"
                  e.currentTarget.style.boxShadow = "0 2px 10px rgba(0, 0, 0, 0.03)"
                }}
              >
                {/* Image Preview */}
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    aspectRatio: "16/10",
                    background: "#FFF0E5",
                    overflow: "hidden",
                  }}
                >
                  <Image
                    src={img}
                    alt={cat.name}
                    fill
                    style={{ objectFit: "cover" }}
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  />

                  {badge && (
                    <div
                      style={{
                        position: "absolute",
                        top: 14,
                        right: 14,
                        background: "#F36B12",
                        color: "#FFFFFF",
                        fontSize: 11,
                        fontWeight: 800,
                        padding: "4px 10px",
                        borderRadius: "4px",
                        letterSpacing: "0.04em",
                        boxShadow: "0 2px 8px rgba(243, 107, 18, 0.35)",
                      }}
                    >
                      {badge}
                    </div>
                  )}
                </div>

                {/* Text Body */}
                <div style={{ padding: "24px 22px", display: "flex", flexDirection: "column", flexGrow: 1 }}>
                  <h3
                    style={{
                      fontSize: 19,
                      fontWeight: 800,
                      color: "#17191C",
                      marginBottom: 8,
                      letterSpacing: "-0.01em",
                    }}
                  >
                    {cat.name}
                  </h3>
                  <p
                    style={{
                      fontSize: 14,
                      color: "#747474",
                      lineHeight: 1.6,
                      margin: "0 0 16px 0",
                      flexGrow: 1,
                    }}
                  >
                    {cat.description}
                  </p>

                  <div
                    style={{
                      fontSize: 13.5,
                      fontWeight: 700,
                      color: "#F36B12",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <span>Explore Collection</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12,5 19,12 12,19" />
                    </svg>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}
