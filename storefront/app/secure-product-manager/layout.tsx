import { redirect } from "next/navigation"
import { getProductManagerSession } from "@/lib/pm-auth"
import "@/styles/product-manager.css"
import PmSidebar from "./PmSidebar"

export const metadata = {
  title: "CLASPO Product Management Portal",
  robots: {
    index: false,
    follow: false,
  },
}

export default async function SecureProductManagerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getProductManagerSession()

  if (!session) {
    redirect("/secure-product-login?error=unauthorized")
  }

  return (
    <div className="pm-portal-shell">
      <PmSidebar userEmail={session.email} />

      {/* ── Main Work Area ── */}
      <div className="pm-container">{children}</div>
    </div>
  )
}
