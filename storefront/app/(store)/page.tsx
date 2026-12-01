import type { Metadata } from "next"
import { getProducts, getBlogs } from "@/lib/sheets"
import Hero from "@/components/Hero"
import ShoppingPlatforms from "@/components/ShoppingPlatforms"
import FeaturedProducts from "@/components/FeaturedProducts"
import PromotionalBanners from "@/components/PromotionalBanners"
import WhyUs from "@/components/WhyUs"
import About from "@/components/About"
import Testimonials from "@/components/Testimonials"
import LatestBlogs from "@/components/LatestBlogs"
import Cta from "@/components/Cta"
import FreeShippingBanner from "@/components/FreeShippingBanner"

export const metadata: Metadata = {
  title: "CLASPO – Smart Home Solutions & Everyday Essentials",
  description:
    "Discover airtight Vacuum Bags, drill-free Adhesive Hooks, plush Microfiber & Fleece Towels, Water Shower Filters, and Car Care Kits at CLASPO.",
  openGraph: {
    title: "CLASPO – Smart Home Solutions & Everyday Essentials",
    description:
      "Discover airtight Vacuum Bags, drill-free Adhesive Hooks, plush Microfiber & Fleece Towels, Water Shower Filters, and Car Care Kits at CLASPO.",
    url: "https://claspo.store",
    siteName: "CLASPO",
    type: "website",
  },
}

export const revalidate = 60

export default async function HomePage() {
  const [products, blogs] = await Promise.all([
    getProducts().catch(() => []),
    getBlogs(true).catch(() => []),
  ])

  return (
    <>
      <FreeShippingBanner variant="floating" />

      {/* 1. Hero Section */}
      <Hero />

      {/* 2. Shop Your Way - Multi-Platform Ordering (Flipkart, Amazon, Instagram, WhatsApp) */}
      <ShoppingPlatforms />

      {/* 3. Featured Products (Discover Our Popular Picks) */}
      <FeaturedProducts products={products} />

      {/* 4. Promotional Banners & Special Deals */}
      <PromotionalBanners />

      {/* 5. Why CLASPO (Small Solutions. Big Difference.) */}
      <WhyUs />

      {/* 6. About CLASPO (Making Everyday Living Smarter, Simpler, and Better) */}
      <About />

      {/* 7. Customer Reviews & Testimonials */}
      <Testimonials />

      {/* 9. Latest Blogs & Home Living Guides */}
      <LatestBlogs blogs={blogs} />

      {/* 10. Stay Connected with CLASPO Newsletter & Support */}
      <Cta />
    </>
  )
}
