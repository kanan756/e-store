"use client"

import { useEffect, useRef } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { recordCustomerNavigation } from "@/lib/navigation-history"

export default function StoreNavigationTracker() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const lastRecordedRef = useRef<string>("")

  useEffect(() => {
    if (!pathname) return
    const queryString = searchParams ? searchParams.toString() : ""
    const fullUrl = queryString ? `${pathname}?${queryString}` : pathname

    if (fullUrl !== lastRecordedRef.current) {
      lastRecordedRef.current = fullUrl
      recordCustomerNavigation(fullUrl)
    }
  }, [pathname, searchParams])

  return null
}
