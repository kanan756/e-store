/**
 * @file lib/sheets.ts
 * @description Google Sheets data layer for the CLASPO E-Commerce application.
 *   Acts as the primary database — Users, Orders, User Activity, Password Reset,
 *   Products, Blogs, Inquiries, Quotes, and Subscribers are read from and written
 *   to a Google Spreadsheet via the Google Sheets API v4.
 *
 *   Tabs:
 *     - Users          : userId, fullName, username, phoneNumber, email, passwordHash,
 *                        provider, profileImage, emailVerified, createdAt, updatedAt
 *     - Orders         : orderId, userId, orderNumber, customerName, email, phoneNumber,
 *                        shippingAddress, items, subtotal, shippingCharge, discount,
 *                        totalAmount, paymentMethod, paymentStatus, orderStatus,
 *                        transactionId, createdAt, updatedAt
 *     - User Activity  : activityId, userId, activityType, description, createdAt
 *     - Password Reset : resetId, userId, email, tokenHash, expiresAt, used, createdAt
 *     - Products, Blogs, Inquiries, Quotes, Subscribers
 */

import { google } from "googleapis"
import { cache } from "react"
import fs from "fs"
import path from "path"
import { Category, DEFAULT_CLASPO_CATEGORIES, DEFAULT_CATEGORY_NAMES } from "./categories"

// ── Rate Limiting / Caching ───────────────────────────────────────────────────
// Google Sheets has a 60 requests per minute quota. This wrapper caches results
// in-memory for TTL duration while consolidating concurrent in-flight requests.
function withTTL<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  ttlMs = 60_000
): T & { invalidate: () => void } {
  const cacheMap = new Map<string, { data: any; timestamp: number }>()
  const inflightMap = new Map<string, Promise<any>>()

  const wrapped = (async (...args: any[]) => {
    const key = JSON.stringify(args)
    const cached = cacheMap.get(key)

    if (cached && Date.now() - cached.timestamp < ttlMs) {
      return cached.data
    }

    const inflight = inflightMap.get(key)
    if (inflight) return inflight

    const promise = fn(...args)
      .then((data) => {
        cacheMap.set(key, { data, timestamp: Date.now() })
        inflightMap.delete(key)
        return data
      })
      .catch((err) => {
        inflightMap.delete(key)
        throw err
      })

    inflightMap.set(key, promise)
    return promise
  }) as T & { invalidate: () => void }

  wrapped.invalidate = () => {
    cacheMap.clear()
  }

  return wrapped
}

// ── Auth & Sheet ID Helpers ───────────────────────────────────────────────────
let cachedAuth: any = null

export function getAuth() {
  if (cachedAuth) return cachedAuth

  const rawKey = process.env.GOOGLE_PRIVATE_KEY ?? ""
  const privateKey = rawKey
    .replace(/^"|"$/g, "")
    .replace(/\\n/g, "\n")
    .trim()

  cachedAuth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: privateKey,
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  })

  return cachedAuth
}

export function getSheetId(): string {
  const raw = process.env.GOOGLE_SHEET_ID ?? ""
  const match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)
  return match ? match[1] : raw.trim()
}

export function isSheetsConfigured(): boolean {
  const sheetId = getSheetId()
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
  const key = process.env.GOOGLE_PRIVATE_KEY
  return Boolean(sheetId && email && key)
}

// ── Schema Definitions ────────────────────────────────────────────────────────
export const REQUIRED_SHEETS = {
  Users: [
    "userId",
    "fullName",
    "username",
    "phoneNumber",
    "email",
    "passwordHash",
    "provider",
    "profileImage",
    "emailVerified",
    "createdAt",
    "updatedAt",
  ],
  Orders: [
    "orderId",
    "userId",
    "orderNumber",
    "customerName",
    "email",
    "phoneNumber",
    "shippingAddress",
    "items",
    "subtotal",
    "shippingCharge",
    "discount",
    "totalAmount",
    "paymentMethod",
    "paymentStatus",
    "orderStatus",
    "transactionId",
    "createdAt",
    "updatedAt",
    "acceptedAt",
    "rejectedAt",
    "rejectionReason",
    "packingAt",
    "readyToShipAt",
    "shippingAt",
    "collectedAt",
    "lastStatusUpdatedAt",
    "lastStatusUpdatedBy",
    "deliveryPincode",
    "shippingProvider",
    "shipmentActualWeight",
    "shipmentChargeableWeight",
    "shipmentDimensions",
    "shippingCalculationDate",
  ],
  OrderStatusHistory: [
    "historyId",
    "orderId",
    "previousStatus",
    "newStatus",
    "changedAt",
    "changedBy",
    "remarks",
  ],
  "User Activity": [
    "activityId",
    "userId",
    "activityType",
    "description",
    "createdAt",
  ],
  "Password Reset": [
    "resetId",
    "userId",
    "email",
    "tokenHash",
    "expiresAt",
    "used",
    "createdAt",
  ],
  "Stock Transactions": [
    "transactionId",
    "eventId",
    "orderId",
    "paymentId",
    "productId",
    "productName",
    "colorName",
    "action",
    "quantity",
    "previousStock",
    "updatedStock",
    "status",
    "createdAt",
  ],
} as const

export const STORE_SHEETS = {
  Categories: [
    "categoryId",
    "categoryName",
    "slug",
    "description",
    "imageUrl",
    "badge",
    "displayOrder",
  ],
  Products: [
    "productId",
    "productName",
    "slug",
    "sku",
    "category",
    "shortDescription",
    "description",
    "price",
    "discountPrice",
    "stock",
    "primaryImage",
    "additionalImages",
    "primaryVideo",
    "additionalVideos",
    "status",
    "createdAt",
    "updatedAt",
    "reviews",
    "howToUse",
    "colors",
    "activeStock",
    "length",
    "width",
    "height",
    "actualWeight",
    "weightUnit",
    "packOptions",
  ],
  Blogs: [
    "blogId",
    "title",
    "keywords",
    "slug",
    "publishDate",
    "content",
    "metaDescription",
    "imageUrl",
    "imagePublicId",
    "published",
    "createdAt",
    "updatedAt",
  ],
  Inquiries: [
    "id",
    "name",
    "email",
    "subject",
    "message",
    "submittedAt",
    "status",
  ],
  Quotes: [
    "id",
    "name",
    "email",
    "phone",
    "company",
    "application",
    "quantity",
    "description",
    "submittedAt",
    "status",
    "hasAttachment",
  ],
  Subscribers: [
    "id",
    "email",
    "source",
    "submittedAt",
    "status",
  ],
  VisitorEvents: [
    "eventId",
    "page",
    "referrer",
    "utmSource",
    "utmMedium",
    "utmCampaign",
    "timestamp",
  ],
} as const

// ── Types ─────────────────────────────────────────────────────────────────────
export interface User {
  rowIndex?: number
  userId: string
  fullName: string
  username: string
  phoneNumber: string
  email: string
  passwordHash: string
  provider: "credentials" | "google"
  profileImage: string
  emailVerified: string
  createdAt: string
  updatedAt: string
}

// Backward compatibility alias for customer references
export type Customer = User

export interface Order {
  rowIndex?: number
  orderId: string
  userId: string
  orderNumber: string
  customerName: string
  email: string
  phoneNumber: string
  shippingAddress: string
  items: string
  product: string // alias for UI compatibility
  subtotal: number
  shippingCharge: number
  discount: number
  totalAmount: number
  amount: number // alias for UI compatibility
  paymentMethod: string
  paymentStatus: string
  orderStatus: string
  status: string // alias for UI compatibility
  transactionId: string
  createdAt: string
  updatedAt: string
  comments?: string
  updatedBy?: string
  // Extended fields for order management & tracking
  acceptedAt?: string
  rejectedAt?: string
  rejectionReason?: string
  packingAt?: string
  readyToShipAt?: string
  shippingAt?: string
  collectedAt?: string
  lastStatusUpdatedAt?: string
  lastStatusUpdatedBy?: string
  // Delhivery shipping integration fields
  deliveryPincode?: string
  shippingProvider?: string
  shipmentActualWeight?: number
  shipmentChargeableWeight?: number
  shipmentDimensions?: string
  shippingCalculationDate?: string
}

export interface OrderStatusHistoryItem {
  rowIndex?: number
  historyId: string
  orderId: string
  previousStatus: string
  newStatus: string
  changedAt: string
  changedBy: string
  remarks?: string
}

export interface UserActivityRecord {
  rowIndex?: number
  activityId: string
  userId: string
  activityType: string
  description: string
  createdAt: string
}

export interface PasswordResetRecord {
  rowIndex?: number
  resetId: string
  userId: string
  email: string
  tokenHash: string
  expiresAt: string
  used: string
  createdAt: string
}

export interface ProductMediaItem {
  id?: string
  url: string
  publicId?: string
  width?: number
  height?: number
  isPrimary?: boolean
}

export interface ProductVideoItem {
  id?: string
  url: string
  publicId?: string
  thumbnail?: string
  duration?: number
  title?: string
}

export interface ProductReviewItem {
  id: string
  productId?: string
  customerId?: string
  reviewerName: string
  reviewerEmail?: string
  orderId?: string
  verified?: boolean
  title: string
  description: string
  rating: number
  createdAt?: string
}

export interface ProductHowToStep {
  id: string
  stepNumber: number
  title?: string
  instruction: string
}

export interface ProductColorVariant {
  id: string
  name: string
  hex: string
  available: boolean
  activeStock?: number | null
  stock?: number | null
}

export interface ProductPackOption {
  id: string
  quantity: number
  label: string
  price: number
  discountPrice?: number | null
  available: boolean
  activeStock?: number | null
  stock?: number | null
  length?: number | null
  width?: number | null
  height?: number | null
  actualWeight?: number | null
  weightUnit?: "g" | "kg" | null
}

export type { Category } from "./categories"
export { DEFAULT_CLASPO_CATEGORIES, DEFAULT_CATEGORY_NAMES } from "./categories"

export interface Product {
  rowIndex?: number
  id: string              // productId (e.g. prod_...)
  productId?: string       // alias for clarity
  name: string            // productName
  productName?: string     // alias
  slug?: string           // slug
  handle: string          // URL slug (backward compatible)
  sku?: string            // SKU
  partNumber?: string     // alias to sku
  category: string
  shortDescription?: string
  description: string
  price: number           // Regular price
  discountPrice?: number | null  // Discounted price
  activeStock?: number    // Manager-set physical stock quantity
  stock?: number          // Passive Stock = activeStock - reserved quantity (never goes negative)
  inStock: boolean        // Stock status (stock > 0 and status === 'Active')
  imageUrl: string        // Primary image URL (backward compatible)
  primaryImage?: string
  additionalImages?: ProductMediaItem[]
  primaryVideo?: string
  additionalVideos?: ProductVideoItem[]
  reviews?: ProductReviewItem[]
  howToUse?: ProductHowToStep[]
  colors?: ProductColorVariant[]
  packOptions?: ProductPackOption[]
  averageRating?: number
  reviewCount?: number
  status?: "Active" | "Inactive" | string
  createdAt?: string
  updatedAt?: string
  // Delhivery shipping & package dimensions
  length?: number
  width?: number
  height?: number
  actualWeight?: number
  weightUnit?: "g" | "kg" | string
}

export interface Blog {
  rowIndex?: number
  blogId: string
  title: string
  keywords: string
  slug: string
  publishDate: string
  content: string
  metaDescription: string
  imageUrl: string
  imagePublicId: string
  published: boolean
  createdAt: string
  updatedAt: string
}

export interface Inquiry {
  rowIndex?: number
  id: string
  name: string
  email: string
  subject: string
  message: string
  submittedAt: string
  status: string
}

export interface Quote {
  rowIndex?: number
  id: string
  name: string
  email: string
  phone: string
  company: string
  application: string
  quantity: string
  description: string
  submittedAt: string
  status: string
  hasAttachment?: string
}

export interface Subscriber {
  rowIndex?: number
  id: string
  email: string
  source: string
  submittedAt: string
  status: string
}

export interface VisitorEvent {
  page: string
  referrer: string
  utmSource: string
  utmMedium: string
  utmCampaign: string
}

export function columnIndexToLetter(colIndex: number): string {
  let temp: number
  let letter = ""
  let n = colIndex
  while (n > 0) {
    temp = (n - 1) % 26
    letter = String.fromCharCode(temp + 65) + letter
    n = Math.floor((n - temp - 1) / 26)
  }
  return letter || "A"
}

// ── Database Initialization (Auto-Create Tabs & Headers) ──────────────────────
let dbInitPromise: Promise<void> | null = null

export async function ensureAllSheetsInitialized(): Promise<void> {
  if (dbInitPromise) return dbInitPromise

  dbInitPromise = (async () => {
    if (!isSheetsConfigured()) {
      return
    }

    try {
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      const meta = await sheets.spreadsheets.get({ spreadsheetId })
      const existingSheetList = meta.data.sheets ?? []
      const existingTitles = new Set(existingSheetList.map((s) => s.properties?.title ?? ""))

      const allDefinitions: Record<string, readonly string[]> = {
        ...REQUIRED_SHEETS,
        ...STORE_SHEETS,
      }

      const sheetsToCreate: string[] = []
      for (const title of Object.keys(allDefinitions)) {
        if (!existingTitles.has(title)) {
          sheetsToCreate.push(title)
        }
      }

      // Add missing sheets in batch (safe against concurrent multi-worker initializations)
      if (sheetsToCreate.length > 0) {
        try {
          await sheets.spreadsheets.batchUpdate({
            spreadsheetId,
            requestBody: {
              requests: sheetsToCreate.map((title) => ({
                addSheet: { properties: { title } },
              })),
            },
          })
        } catch (addErr: any) {
          const msg = String(addErr?.message || addErr?.cause?.message || "")
          if (!msg.includes("already exists")) {
            throw addErr
          }
        }
      }

      // Populate header row for each tab if not already present (using single batchGet for efficiency)
      const allTitles = Object.keys(allDefinitions)
      const headerBatch = await sheets.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges: allTitles.map((t) => `${t}!1:1`),
      })
      const valueRanges = headerBatch.data.valueRanges || []

      for (let i = 0; i < allTitles.length; i++) {
        const title = allTitles[i]
        const columns = allDefinitions[title]
        const currentHeaders = valueRanges[i]?.values?.[0] ?? []

        // Ensure grid has enough columns before updating header ranges
        const sheetObj = existingSheetList.find((s) => s.properties?.title === title)
        const currentColCount = sheetObj?.properties?.gridProperties?.columnCount ?? 26
        if (currentColCount < columns.length && sheetObj?.properties?.sheetId !== undefined) {
          try {
            await sheets.spreadsheets.batchUpdate({
              spreadsheetId,
              requestBody: {
                requests: [
                  {
                    updateSheetProperties: {
                      properties: {
                        sheetId: sheetObj.properties.sheetId,
                        gridProperties: {
                          columnCount: Math.max(columns.length + 10, 40),
                        },
                      },
                      fields: "gridProperties.columnCount",
                    },
                  },
                ],
              },
            })
          } catch {
            // ignore if already expanded or concurrent
          }
        }

        if (currentHeaders.length === 0) {
          await sheets.spreadsheets.values.update({
            spreadsheetId,
            range: `${title}!A1:${columnIndexToLetter(columns.length)}1`,
            valueInputOption: "RAW",
            requestBody: {
              values: [columns as string[]],
            },
          })
        } else if (currentHeaders.length < columns.length) {
          const startCol = columnIndexToLetter(currentHeaders.length + 1)
          const endCol = columnIndexToLetter(columns.length)
          await sheets.spreadsheets.values.update({
            spreadsheetId,
            range: `${title}!${startCol}1:${endCol}1`,
            valueInputOption: "RAW",
            requestBody: {
              values: [columns.slice(currentHeaders.length) as string[]],
            },
          })
        }
      }

      // If default "Sheet1" exists and our main sheets are initialized, remove empty Sheet1
      const sheet1 = existingSheetList.find((s) => s.properties?.title === "Sheet1")
      if (sheet1 && sheet1.properties?.sheetId !== undefined) {
        const sheet1Check = await sheets.spreadsheets.values.get({
          spreadsheetId,
          range: "Sheet1!A1:B2",
        })
        const hasData = (sheet1Check.data.values?.length ?? 0) > 0
        if (!hasData && existingSheetList.length > 1) {
          try {
            await sheets.spreadsheets.batchUpdate({
              spreadsheetId,
              requestBody: {
                requests: [{ deleteSheet: { sheetId: sheet1.properties.sheetId } }],
              },
            })
          } catch {
            // Ignore if Sheet1 is the only sheet or cannot be deleted
          }
        }
      }
    } catch (err) {
      console.error("ensureAllSheetsInitialized error:", err)
      dbInitPromise = null
    }
  })()

  return dbInitPromise
}

// ── Local Fallback Stores (used when offline/local without sheets creds) ────────
const LOCAL_USERS_FILE = path.join(process.cwd(), ".users_store.json")
const LOCAL_ORDERS_FILE = path.join(process.cwd(), ".orders_store.json")
const LOCAL_ORDER_HISTORY_FILE = path.join(process.cwd(), ".order_history_store.json")
const LOCAL_RESET_FILE = path.join(process.cwd(), ".reset_store.json")

// In-memory fallback for user activity when Google Sheets is offline (never write to disk/JSON file)
const inMemoryActivities: UserActivityRecord[] = []

function loadLocalFile<T>(filePath: string): T[] {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8")
      return JSON.parse(data)
    }
  } catch {
    // ignore
  }
  return []
}

function saveLocalFile<T>(filePath: string, data: T[]): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8")
  } catch {
    // ignore
  }
}

// ── Users / Customer Management ───────────────────────────────────────────────
export async function getAllUsers(): Promise<User[]> {
  const localList = loadLocalFile<User>(LOCAL_USERS_FILE)
  if (!isSheetsConfigured()) {
    return localList
  }

  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Users!A2:K",
    })

    const rows = res.data.values ?? []
    const sheetUsers: User[] = rows
      .map((r, i) => ({
        rowIndex: i + 2,
        userId: r[0] ?? "",
        fullName: r[1] ?? "",
        username: r[2] ?? "",
        phoneNumber: r[3] ?? "",
        email: (r[4] ?? "").toLowerCase(),
        passwordHash: r[5] ?? "",
        provider: (r[6] ?? "credentials") as "credentials" | "google",
        profileImage: r[7] ?? "",
        emailVerified: r[8] ?? "",
        createdAt: r[9] ?? "",
        updatedAt: r[10] ?? "",
      }))
      .filter((u) => u.userId !== "")

    // Merge any local user not yet synced
    const sheetIds = new Set(sheetUsers.map((u) => u.userId))
    const merged = [...sheetUsers]
    for (const loc of localList) {
      if (!sheetIds.has(loc.userId)) {
        merged.push(loc)
      }
    }
    return merged
  } catch (err) {
    console.error("Error reading Users sheet:", err)
    return localList
  }
}

export async function getUserByEmail(email: string): Promise<User | null> {
  const cleanEmail = email.trim().toLowerCase()
  const users = await getAllUsers()
  return users.find((u) => u.email.toLowerCase() === cleanEmail) || null
}

export async function getUserByUsername(username: string): Promise<User | null> {
  const cleanUsername = username.trim().toLowerCase()
  const users = await getAllUsers()
  return users.find((u) => u.username.toLowerCase() === cleanUsername) || null
}

export async function getUserById(userId: string): Promise<User | null> {
  const users = await getAllUsers()
  return users.find((u) => u.userId === userId) || null
}

export async function appendUser(user: Omit<User, "rowIndex">): Promise<User> {
  const newUser: User = { ...user }
  const localList = loadLocalFile<User>(LOCAL_USERS_FILE)
  localList.push(newUser)
  saveLocalFile(LOCAL_USERS_FILE, localList)

  if (isSheetsConfigured()) {
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "Users!A:K",
        valueInputOption: "RAW",
        requestBody: {
          values: [
            [
              newUser.userId,
              newUser.fullName,
              newUser.username,
              newUser.phoneNumber,
              newUser.email.toLowerCase(),
              newUser.passwordHash,
              newUser.provider,
              newUser.profileImage || "",
              newUser.emailVerified || "",
              newUser.createdAt,
              newUser.updatedAt,
            ],
          ],
        },
      })
    } catch (err) {
      console.error("Error appending to Users sheet:", err)
    }
  }

  return newUser
}

export async function updateUser(userId: string, updates: Partial<User>): Promise<boolean> {
  let updated = false
  const now = new Date().toISOString()

  const localList = loadLocalFile<User>(LOCAL_USERS_FILE)
  const idx = localList.findIndex((u) => u.userId === userId)
  if (idx !== -1) {
    localList[idx] = { ...localList[idx], ...updates, updatedAt: now }
    saveLocalFile(LOCAL_USERS_FILE, localList)
    updated = true
  }

  if (isSheetsConfigured()) {
    try {
      await ensureAllSheetsInitialized()
      const users = await getAllUsers()
      const target = users.find((u) => u.userId === userId)
      if (target && target.rowIndex) {
        const auth = getAuth()
        const sheets = google.sheets({ version: "v4", auth })
        const spreadsheetId = getSheetId()
        const merged: User = { ...target, ...updates, updatedAt: now }

        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `Users!A${target.rowIndex}:K${target.rowIndex}`,
          valueInputOption: "RAW",
          requestBody: {
            values: [
              [
                merged.userId,
                merged.fullName,
                merged.username,
                merged.phoneNumber,
                merged.email.toLowerCase(),
                merged.passwordHash,
                merged.provider,
                merged.profileImage || "",
                merged.emailVerified || "",
                merged.createdAt,
                merged.updatedAt,
              ],
            ],
          },
        })

        if (idx === -1) {
          localList.push(merged)
          saveLocalFile(LOCAL_USERS_FILE, localList)
        }
        return true
      }
    } catch (err) {
      console.error("Error updating Users sheet:", err)
    }
  }

  return updated
}

// Backward compatibility function aliases for Customer naming
export const getAllCustomers = getAllUsers
export const getCustomerByEmail = getUserByEmail
export const getCustomerByUsername = getUserByUsername
export const getCustomerById = getUserById
export const appendCustomer = appendUser
export const updateCustomer = updateUser

// ── User Activity Logging ─────────────────────────────────────────────────────
// Recent activity cache for in-memory deduplication (5-second window)
const recentActivityHashes = new Map<string, number>()

export async function logUserActivity(
  userId: string,
  activityType: string,
  description: string
): Promise<UserActivityRecord> {
  // Idempotency / deduplication check
  const nowMs = Date.now()
  const dedupKey = `${userId}:${activityType}:${description}`
  const lastLogged = recentActivityHashes.get(dedupKey)
  if (lastLogged && nowMs - lastLogged < 2000) {
    // Return early if identical event logged within 2 seconds
    return {
      activityId: `act_dedup_${nowMs}`,
      userId,
      activityType,
      description,
      createdAt: new Date(lastLogged).toISOString(),
    }
  }
  recentActivityHashes.set(dedupKey, nowMs)
  // Prune dedup cache periodically
  if (recentActivityHashes.size > 200) {
    for (const [key, timestamp] of recentActivityHashes.entries()) {
      if (nowMs - timestamp > 10_000) {
        recentActivityHashes.delete(key)
      }
    }
  }

  const activityId = `act_${nowMs}_${Math.random().toString(36).substring(2, 7)}`
  const createdAt = new Date().toISOString()
  const record: UserActivityRecord = {
    activityId,
    userId,
    activityType,
    description,
    createdAt,
  }

  // Store in memory (ring buffer, capped at 200 items, NEVER on disk/JSON)
  inMemoryActivities.push(record)
  if (inMemoryActivities.length > 200) {
    inMemoryActivities.shift()
  }

  if (isSheetsConfigured()) {
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "User Activity!A:E",
        valueInputOption: "RAW",
        requestBody: {
          values: [[activityId, userId, activityType, description, createdAt]],
        },
      })
    } catch (err) {
      console.error("Error logging user activity to sheet:", err)
    }
  }

  return record
}

export async function getUserActivities(userId: string): Promise<UserActivityRecord[]> {
  const fallbackList = inMemoryActivities.filter((a) => a.userId === userId)
  if (!isSheetsConfigured()) {
    return fallbackList
  }

  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "User Activity!A2:E",
    })

    const rows = res.data.values ?? []
    return rows
      .map((r, i) => ({
        rowIndex: i + 2,
        activityId: r[0] ?? "",
        userId: r[1] ?? "",
        activityType: r[2] ?? "",
        description: r[3] ?? "",
        createdAt: r[4] ?? "",
      }))
      .filter((a) => a.userId === userId)
  } catch (err) {
    console.error("Error fetching user activities:", err)
    return fallbackList
  }
}

// ── Password Reset Management ─────────────────────────────────────────────────
export async function appendPasswordReset(
  record: Omit<PasswordResetRecord, "rowIndex">
): Promise<PasswordResetRecord> {
  const localList = loadLocalFile<PasswordResetRecord>(LOCAL_RESET_FILE)
  localList.push(record)
  saveLocalFile(LOCAL_RESET_FILE, localList)

  if (isSheetsConfigured()) {
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "Password Reset!A:G",
        valueInputOption: "RAW",
        requestBody: {
          values: [
            [
              record.resetId,
              record.userId,
              record.email.toLowerCase(),
              record.tokenHash,
              record.expiresAt,
              record.used,
              record.createdAt,
            ],
          ],
        },
      })
    } catch (err) {
      console.error("Error appending to Password Reset sheet:", err)
    }
  }

  return record
}

export async function getPasswordResetByTokenHash(
  tokenHash: string,
  email?: string
): Promise<PasswordResetRecord | null> {
  const cleanEmail = email ? email.trim().toLowerCase() : undefined
  const localList = loadLocalFile<PasswordResetRecord>(LOCAL_RESET_FILE)
  const localMatch = localList.find(
    (r) => r.tokenHash === tokenHash && (!cleanEmail || r.email.toLowerCase() === cleanEmail) && r.used !== "true"
  )

  if (!isSheetsConfigured()) {
    return localMatch || null
  }

  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Password Reset!A2:G",
    })

    const rows = res.data.values ?? []
    const sheetRecords: PasswordResetRecord[] = rows.map((r, i) => ({
      rowIndex: i + 2,
      resetId: r[0] ?? "",
      userId: r[1] ?? "",
      email: (r[2] ?? "").toLowerCase(),
      tokenHash: r[3] ?? "",
      expiresAt: r[4] ?? "",
      used: r[5] ?? "false",
      createdAt: r[6] ?? "",
    }))

    const match = sheetRecords.find(
      (r) => r.tokenHash === tokenHash && (!cleanEmail || r.email.toLowerCase() === cleanEmail) && r.used !== "true"
    )

    return match || localMatch || null
  } catch (err) {
    console.error("Error reading Password Reset sheet:", err)
    return localMatch || null
  }
}

export async function markPasswordResetAsUsed(resetId: string): Promise<boolean> {
  let updated = false
  const localList = loadLocalFile<PasswordResetRecord>(LOCAL_RESET_FILE)
  const idx = localList.findIndex((r) => r.resetId === resetId)
  if (idx !== -1) {
    localList[idx].used = "true"
    saveLocalFile(LOCAL_RESET_FILE, localList)
    updated = true
  }

  if (isSheetsConfigured()) {
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: "Password Reset!A2:G",
      })

      const rows = res.data.values ?? []
      const rowIndex = rows.findIndex((r) => r[0] === resetId)
      if (rowIndex !== -1) {
        const targetRow = rowIndex + 2
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `Password Reset!F${targetRow}`,
          valueInputOption: "RAW",
          requestBody: { values: [["true"]] },
        })
        return true
      }
    } catch (err) {
      console.error("Error marking Password Reset as used:", err)
    }
  }

  return updated
}

// ── Orders Management (Sheet 2: Orders) ───────────────────────────────────────

export function invalidateOrdersCache() {
  getAllOrders.invalidate()
  getOrdersByEmail.invalidate()
  getOrdersByUserId.invalidate()
  getOrderByPaymentId.invalidate()
}

// ── Order Tracking & Lifecycle Constants ──────────────────────────────────────
export const ORDER_LIFECYCLE_SEQUENCE = [
  "Pending",
  "Accepted",
  "Packing",
  "Ready to Ship",
  "Shipping",
  "Collected by Customer",
] as const

export const ALLOWED_STATUS_TRANSITIONS: Record<string, string[]> = {
  Pending: ["Accepted", "Rejected"],
  Processing: ["Accepted", "Packing", "Ready to Ship", "Shipping", "Collected by Customer", "Rejected"],
  Accepted: ["Packing", "Ready to Ship", "Shipping", "Collected by Customer", "Rejected"],
  Packing: ["Ready to Ship", "Shipping", "Collected by Customer"],
  "Ready to Ship": ["Shipping", "Collected by Customer"],
  Shipping: ["Collected by Customer"],
  Shipped: ["Collected by Customer"],
  "Collected by Customer": [],
  Delivered: [],
  Rejected: [],
  Cancelled: [],
}

export const NEXT_STATUS_MAP: Record<string, string> = {
  Pending: "Accepted",
  Processing: "Accepted",
  Accepted: "Packing",
  Packing: "Ready to Ship",
  "Ready to Ship": "Shipping",
  Shipping: "Collected by Customer",
  Shipped: "Collected by Customer",
}

export const NEXT_ACTION_LABELS: Record<string, string> = {
  Pending: "Accept Order",
  Processing: "Accept Order",
  Accepted: "Start Packing",
  Packing: "Ready to Ship",
  "Ready to Ship": "Ship Order",
  Shipping: "Mark as Collected",
  Shipped: "Mark as Collected",
}

// ── Order Status History Management ───────────────────────────────────────────
export async function getOrderStatusHistory(orderId?: string): Promise<OrderStatusHistoryItem[]> {
  const localHistory = loadLocalFile<OrderStatusHistoryItem>(LOCAL_ORDER_HISTORY_FILE)
  if (!isSheetsConfigured()) {
    return orderId ? localHistory.filter((h) => h.orderId === orderId) : localHistory
  }

  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "OrderStatusHistory!A2:G",
    })

    const rows = res.data.values ?? []
    const sheetHistory: OrderStatusHistoryItem[] = rows
      .filter((r) => r[0])
      .map((r, i) => ({
        rowIndex: i + 2,
        historyId: r[0] ?? "",
        orderId: r[1] ?? "",
        previousStatus: r[2] ?? "",
        newStatus: r[3] ?? "",
        changedAt: r[4] ?? "",
        changedBy: r[5] ?? "",
        remarks: r[6] ?? "",
      }))

    const list = sheetHistory.length > 0 ? sheetHistory : localHistory
    return orderId ? list.filter((h) => h.orderId === orderId) : list
  } catch (err) {
    console.error("Error reading OrderStatusHistory sheet:", err)
    return orderId ? localHistory.filter((h) => h.orderId === orderId) : localHistory
  }
}

export async function appendOrderStatusHistory(
  item: Omit<OrderStatusHistoryItem, "rowIndex">
): Promise<OrderStatusHistoryItem> {
  const historyItem: OrderStatusHistoryItem = { ...item }
  const localHistory = loadLocalFile<OrderStatusHistoryItem>(LOCAL_ORDER_HISTORY_FILE)
  localHistory.push(historyItem)
  saveLocalFile(LOCAL_ORDER_HISTORY_FILE, localHistory)

  if (isSheetsConfigured()) {
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "OrderStatusHistory!A:G",
        valueInputOption: "RAW",
        requestBody: {
          values: [
            [
              historyItem.historyId,
              historyItem.orderId,
              historyItem.previousStatus,
              historyItem.newStatus,
              historyItem.changedAt,
              historyItem.changedBy,
              historyItem.remarks || "",
            ],
          ],
        },
      })
    } catch (err) {
      console.error("Error appending to OrderStatusHistory sheet:", err)
    }
  }

  return historyItem
}

// ── Unified Order Status Transition ───────────────────────────────────────────
export async function transitionOrderStatus(params: {
  orderId: string
  newStatus: string
  changedBy: string
  remarks?: string
  rejectionReason?: string
}): Promise<{ success: boolean; error?: string; order?: Order }> {
  const { orderId, newStatus, changedBy, remarks, rejectionReason } = params
  const now = new Date().toISOString()

  invalidateOrdersCache()
  const orders = await getAllOrders()
  const match = orders.find((o) => o.orderId === orderId)
  if (!match) {
    return { success: false, error: "Order not found" }
  }

  const currentStatus = match.orderStatus || "Pending"

  // Prevent duplicate updates
  if (currentStatus === newStatus) {
    return { success: false, error: `Order is already in "${newStatus}" status.` }
  }

  // Validate allowed transition
  const allowed = ALLOWED_STATUS_TRANSITIONS[currentStatus] || []
  if (!allowed.includes(newStatus)) {
    return {
      success: false,
      error: `Invalid status transition: cannot move order from "${currentStatus}" to "${newStatus}".`,
    }
  }

  // Map specific stage timestamps
  const timestampUpdates: Partial<Order> = {
    updatedAt: now,
    lastStatusUpdatedAt: now,
    lastStatusUpdatedBy: changedBy,
    orderStatus: newStatus,
    status: newStatus,
  }

  if (newStatus === "Accepted") timestampUpdates.acceptedAt = now
  else if (newStatus === "Rejected") {
    timestampUpdates.rejectedAt = now
    timestampUpdates.rejectionReason = rejectionReason || remarks || ""
  } else if (newStatus === "Packing") timestampUpdates.packingAt = now
  else if (newStatus === "Ready to Ship") timestampUpdates.readyToShipAt = now
  else if (newStatus === "Shipping") timestampUpdates.shippingAt = now
  else if (newStatus === "Collected by Customer") timestampUpdates.collectedAt = now

  // Local fallback update
  const localOrders = loadLocalFile<Order>(LOCAL_ORDERS_FILE)
  const localIdx = localOrders.findIndex((o) => o.orderId === orderId)
  let updatedOrderRecord: Order = { ...match, ...timestampUpdates }
  if (localIdx !== -1) {
    localOrders[localIdx] = { ...localOrders[localIdx], ...timestampUpdates }
    updatedOrderRecord = localOrders[localIdx]
    saveLocalFile(LOCAL_ORDERS_FILE, localOrders)
  }

  // Google Sheets database update
  if (isSheetsConfigured() && match.rowIndex) {
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      const batchData: Array<{ range: string; values: string[][] }> = [
        { range: `Orders!O${match.rowIndex}`, values: [[newStatus]] },
        { range: `Orders!R${match.rowIndex}`, values: [[now]] },
        { range: `Orders!Z${match.rowIndex}:AA${match.rowIndex}`, values: [[now, changedBy]] },
      ]

      if (newStatus === "Accepted") {
        batchData.push({ range: `Orders!S${match.rowIndex}`, values: [[now]] })
      } else if (newStatus === "Rejected") {
        batchData.push({ range: `Orders!T${match.rowIndex}:U${match.rowIndex}`, values: [[now, rejectionReason || ""]] })
      } else if (newStatus === "Packing") {
        batchData.push({ range: `Orders!V${match.rowIndex}`, values: [[now]] })
      } else if (newStatus === "Ready to Ship") {
        batchData.push({ range: `Orders!W${match.rowIndex}`, values: [[now]] })
      } else if (newStatus === "Shipping") {
        batchData.push({ range: `Orders!X${match.rowIndex}`, values: [[now]] })
      } else if (newStatus === "Collected by Customer") {
        batchData.push({ range: `Orders!Y${match.rowIndex}`, values: [[now]] })
      }

      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: {
          valueInputOption: "RAW",
          data: batchData,
        },
      })
    } catch (err: any) {
      console.error("Failed to update order status in Google Sheets:", err)
      return { success: false, error: err.message || "Failed to update order in database" }
    }
  }

  // Create immutable OrderStatusHistory record
  await appendOrderStatusHistory({
    historyId: `HST-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    orderId,
    previousStatus: currentStatus,
    newStatus,
    changedAt: now,
    changedBy,
    remarks: remarks || (newStatus === "Rejected" ? rejectionReason : `Order moved to ${newStatus}`),
  })

  // Log important business activity for customer
  if (updatedOrderRecord?.userId) {
    let actType = "ORDER_STATUS_CHANGED"
    if (newStatus === "Delivered") actType = "ORDER_DELIVERED"
    else if (newStatus === "Cancelled" || newStatus === "Rejected") actType = "ORDER_CANCELLED"
    await logUserActivity(
      updatedOrderRecord.userId,
      actType,
      `Order ${updatedOrderRecord.orderNumber || orderId} status updated to ${newStatus}`
    ).catch(() => {})
  }

  invalidateOrdersCache()
  return { success: true, order: updatedOrderRecord }
}

export async function acceptOrder(orderId: string, changedBy = "manager"): Promise<{ success: boolean; error?: string }> {
  return transitionOrderStatus({
    orderId,
    newStatus: "Accepted",
    changedBy,
  })
}

export async function rejectOrder(
  orderId: string,
  rejectionReason = "",
  changedBy = "manager"
): Promise<{ success: boolean; error?: string }> {
  return transitionOrderStatus({
    orderId,
    newStatus: "Rejected",
    changedBy,
    rejectionReason,
  })
}

export async function appendOrder(orderData: {
  orderId?: string
  customerName: string
  email: string
  userId?: string
  orderNumber?: string
  phoneNumber?: string
  shippingAddress?: string
  items?: string
  product?: string
  subtotal?: number
  shippingCharge?: number
  discount?: number
  totalAmount?: number
  amount?: number
  paymentMethod?: string
  paymentStatus?: string
  orderStatus?: string
  transactionId?: string
  paymentId?: string
  deliveryPincode?: string
  shippingProvider?: string
  shipmentActualWeight?: number
  shipmentChargeableWeight?: number
  shipmentDimensions?: string
  shippingCalculationDate?: string
}): Promise<string> {
  const orderId = orderData.orderId || `ORD-${Date.now()}`
  const orderNumber = orderData.orderNumber || `CLS-${Date.now().toString().slice(-6)}`
  const cleanEmail = orderData.email.trim().toLowerCase()

  // Try to associate with an existing user if userId wasn't provided
  let resolvedUserId = orderData.userId || ""
  if (!resolvedUserId) {
    try {
      const user = await getUserByEmail(cleanEmail)
      if (user) {
        resolvedUserId = user.userId
      }
    } catch {
      // ignore
    }
  }

  const items = orderData.items || orderData.product || "CLASPO Electronics Order"
  const totalAmount = orderData.totalAmount ?? orderData.amount ?? 0
  const subtotal = orderData.subtotal ?? totalAmount
  const shippingCharge = orderData.shippingCharge ?? 0
  const discount = orderData.discount ?? 0
  const paymentMethod = orderData.paymentMethod || "Razorpay"
  const paymentStatus = orderData.paymentStatus || "Paid"
  const orderStatus = orderData.orderStatus || "Pending"
  const transactionId = orderData.transactionId || orderData.paymentId || ""
  const now = new Date().toISOString()

  const orderRecord: Order = {
    orderId,
    userId: resolvedUserId,
    orderNumber,
    customerName: orderData.customerName,
    email: cleanEmail,
    phoneNumber: orderData.phoneNumber || "",
    shippingAddress: orderData.shippingAddress || "",
    items,
    product: items,
    subtotal,
    shippingCharge,
    discount,
    totalAmount,
    amount: totalAmount,
    paymentMethod,
    paymentStatus,
    orderStatus,
    status: orderStatus,
    transactionId,
    comments: transactionId ? `Payment ID: ${transactionId}` : "",
    createdAt: now,
    updatedAt: now,
    deliveryPincode: orderData.deliveryPincode || "",
    shippingProvider: orderData.shippingProvider || "Delhivery",
    shipmentActualWeight: orderData.shipmentActualWeight,
    shipmentChargeableWeight: orderData.shipmentChargeableWeight,
    shipmentDimensions: orderData.shipmentDimensions || "",
    shippingCalculationDate: orderData.shippingCalculationDate || (orderData.deliveryPincode ? now : ""),
  }

  const localOrders = loadLocalFile<Order>(LOCAL_ORDERS_FILE)
  localOrders.push(orderRecord)
  saveLocalFile(LOCAL_ORDERS_FILE, localOrders)

  if (isSheetsConfigured()) {
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "Orders!A:AG",
        valueInputOption: "RAW",
        requestBody: {
          values: [
            [
              orderRecord.orderId,
              orderRecord.userId,
              orderRecord.orderNumber,
              orderRecord.customerName,
              orderRecord.email,
              orderRecord.phoneNumber,
              orderRecord.shippingAddress,
              orderRecord.items,
              orderRecord.subtotal,
              orderRecord.shippingCharge,
              orderRecord.discount,
              orderRecord.totalAmount,
              orderRecord.paymentMethod,
              orderRecord.paymentStatus,
              orderRecord.orderStatus,
              orderRecord.transactionId,
              orderRecord.createdAt,
              orderRecord.updatedAt,
              "", // acceptedAt
              "", // rejectedAt
              "", // rejectionReason
              "", // packingAt
              "", // readyToShipAt
              "", // shippingAt
              "", // collectedAt
              now, // lastStatusUpdatedAt
              "Customer", // lastStatusUpdatedBy
              orderRecord.deliveryPincode || "",
              orderRecord.shippingProvider || "Delhivery",
              orderRecord.shipmentActualWeight != null ? orderRecord.shipmentActualWeight : "",
              orderRecord.shipmentChargeableWeight != null ? orderRecord.shipmentChargeableWeight : "",
              orderRecord.shipmentDimensions || "",
              orderRecord.shippingCalculationDate || "",
            ],
          ],
        },
      })
      invalidateOrdersCache()

      await appendOrderStatusHistory({
        historyId: `HST-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        orderId: orderRecord.orderId,
        previousStatus: "None",
        newStatus: "Pending",
        changedAt: now,
        changedBy: orderRecord.customerName || "Customer",
        remarks: "Customer placed order",
      }).catch(() => {})

      if (resolvedUserId) {
        await logUserActivity(
          resolvedUserId,
          "ORDER_PLACED",
          `Order ${orderNumber} placed for ${orderRecord.items}`
        ).catch(() => {})
      }
    } catch (err) {
      console.error("Error appending to Orders sheet:", err)
    }
  }

  return orderId
}

export const getOrdersByEmail = withTTL(async (email: string): Promise<Order[]> => {
  const cleanEmail = email.trim().toLowerCase()
  const localOrders = loadLocalFile<Order>(LOCAL_ORDERS_FILE).filter(
    (o) => o.email.toLowerCase() === cleanEmail
  )

  if (!isSheetsConfigured()) {
    return localOrders
  }

  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Orders!A2:AG",
    })

    const rows = res.data.values ?? []
    return rows
      .filter((r) => (r[4] ?? "").toLowerCase() === cleanEmail)
      .map((r, i) => {
        const orderId = r[0] ?? ""
        const userId = r[1] ?? ""
        const orderNumber = r[2] ?? ""
        const customerName = r[3] ?? ""
        const rowEmail = r[4] ?? ""
        const phoneNumber = r[5] ?? ""
        const shippingAddress = r[6] ?? ""
        const items = r[7] ?? ""
        const subtotal = Number(r[8]) || 0
        const shippingCharge = Number(r[9]) || 0
        const discount = Number(r[10]) || 0
        const totalAmount = Number(r[11]) || 0
        const paymentMethod = r[12] ?? ""
        const paymentStatus = r[13] ?? ""
        const rawStatus = (r[14] ?? "").trim()
        const orderStatus = rawStatus || "Pending"
        const transactionId = r[15] ?? ""
        const createdAt = r[16] ?? ""
        const updatedAt = r[17] ?? ""

        return {
          rowIndex: i + 2,
          orderId,
          userId,
          orderNumber,
          customerName,
          email: rowEmail,
          phoneNumber,
          shippingAddress,
          items,
          product: items, // alias for existing UI
          subtotal,
          shippingCharge,
          discount,
          totalAmount,
          amount: totalAmount, // alias for existing UI
          paymentMethod,
          paymentStatus,
          orderStatus,
          status: orderStatus, // alias for existing UI
          transactionId,
          comments: transactionId ? `Payment ID: ${transactionId}` : "",
          createdAt,
          updatedAt,
          acceptedAt: r[18] ?? "",
          rejectedAt: r[19] ?? "",
          rejectionReason: r[20] ?? "",
          packingAt: r[21] ?? "",
          readyToShipAt: r[22] ?? "",
          shippingAt: r[23] ?? "",
          collectedAt: r[24] ?? "",
          lastStatusUpdatedAt: r[25] ?? (r[17] ?? ""),
          lastStatusUpdatedBy: r[26] ?? "",
          deliveryPincode: r[27] ?? "",
          shippingProvider: r[28] ?? "",
          shipmentActualWeight: r[29] !== undefined && r[29] !== "" ? Number(r[29]) : undefined,
          shipmentChargeableWeight: r[30] !== undefined && r[30] !== "" ? Number(r[30]) : undefined,
          shipmentDimensions: r[31] ?? "",
          shippingCalculationDate: r[32] ?? "",
        }
      })
  } catch (err) {
    console.error("Error reading Orders sheet:", err)
    return localOrders
  }
})

export const getOrdersByUserId = withTTL(async (userId: string): Promise<Order[]> => {
  const localOrders = loadLocalFile<Order>(LOCAL_ORDERS_FILE).filter((o) => o.userId === userId)
  if (!isSheetsConfigured()) {
    return localOrders
  }

  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Orders!A2:AG",
    })

    const rows = res.data.values ?? []
    return rows
      .filter((r) => r[1] === userId)
      .map((r, i) => ({
        rowIndex: i + 2,
        orderId: r[0] ?? "",
        userId: r[1] ?? "",
        orderNumber: r[2] ?? "",
        customerName: r[3] ?? "",
        email: r[4] ?? "",
        phoneNumber: r[5] ?? "",
        shippingAddress: r[6] ?? "",
        items: r[7] ?? "",
        product: r[7] ?? "",
        subtotal: Number(r[8]) || 0,
        shippingCharge: Number(r[9]) || 0,
        discount: Number(r[10]) || 0,
        totalAmount: Number(r[11]) || 0,
        amount: Number(r[11]) || 0,
        paymentMethod: r[12] ?? "",
        paymentStatus: r[13] ?? "",
        orderStatus: (r[14] ?? "").trim() || "Pending",
        status: (r[14] ?? "").trim() || "Pending",
        transactionId: r[15] ?? "",
        comments: r[15] ? `Payment ID: ${r[15]}` : "",
        createdAt: r[16] ?? "",
        updatedAt: r[17] ?? "",
        acceptedAt: r[18] ?? "",
        rejectedAt: r[19] ?? "",
        rejectionReason: r[20] ?? "",
        packingAt: r[21] ?? "",
        readyToShipAt: r[22] ?? "",
        shippingAt: r[23] ?? "",
        collectedAt: r[24] ?? "",
        lastStatusUpdatedAt: r[25] ?? (r[17] ?? ""),
        lastStatusUpdatedBy: r[26] ?? "",
        deliveryPincode: r[27] ?? "",
        shippingProvider: r[28] ?? "",
        shipmentActualWeight: r[29] !== undefined && r[29] !== "" ? Number(r[29]) : undefined,
        shipmentChargeableWeight: r[30] !== undefined && r[30] !== "" ? Number(r[30]) : undefined,
        shipmentDimensions: r[31] ?? "",
        shippingCalculationDate: r[32] ?? "",
      }))
  } catch (err) {
    console.error("Error fetching orders by userId:", err)
    return localOrders
  }
})

export const getAllOrders = withTTL(async (): Promise<Order[]> => {
  const localOrders = loadLocalFile<Order>(LOCAL_ORDERS_FILE)
  if (!isSheetsConfigured()) {
    return localOrders
  }

  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Orders!A2:AG",
    })

    const rows = res.data.values ?? []
    return rows
      .filter((r) => r[0])
      .map((r, i) => ({
        rowIndex: i + 2,
        orderId: r[0] ?? "",
        userId: r[1] ?? "",
        orderNumber: r[2] ?? "",
        customerName: r[3] ?? "",
        email: r[4] ?? "",
        phoneNumber: r[5] ?? "",
        shippingAddress: r[6] ?? "",
        items: r[7] ?? "",
        product: r[7] ?? "",
        subtotal: Number(r[8]) || 0,
        shippingCharge: Number(r[9]) || 0,
        discount: Number(r[10]) || 0,
        totalAmount: Number(r[11]) || 0,
        amount: Number(r[11]) || 0,
        paymentMethod: r[12] ?? "",
        paymentStatus: r[13] ?? "",
        orderStatus: (r[14] ?? "").trim() || "Pending",
        status: (r[14] ?? "").trim() || "Pending",
        transactionId: r[15] ?? "",
        comments: r[15] ? `Payment ID: ${r[15]}` : "",
        createdAt: r[16] ?? "",
        updatedAt: r[17] ?? "",
        acceptedAt: r[18] ?? "",
        rejectedAt: r[19] ?? "",
        rejectionReason: r[20] ?? "",
        packingAt: r[21] ?? "",
        readyToShipAt: r[22] ?? "",
        shippingAt: r[23] ?? "",
        collectedAt: r[24] ?? "",
        lastStatusUpdatedAt: r[25] ?? (r[17] ?? ""),
        lastStatusUpdatedBy: r[26] ?? "",
        deliveryPincode: r[27] ?? "",
        shippingProvider: r[28] ?? "",
        shipmentActualWeight: r[29] !== undefined && r[29] !== "" ? Number(r[29]) : undefined,
        shipmentChargeableWeight: r[30] !== undefined && r[30] !== "" ? Number(r[30]) : undefined,
        shipmentDimensions: r[31] ?? "",
        shippingCalculationDate: r[32] ?? "",
      }))
  } catch (err) {
    console.error("Error reading all orders:", err)
    return localOrders
  }
})

export const getOrderByPaymentId = withTTL(async (paymentId: string): Promise<Order | null> => {
  const orders = await getAllOrders()
  return (
    orders.find(
      (o) => o.transactionId === paymentId || (o.comments && o.comments.includes(paymentId))
    ) ?? null
  )
})

export async function updateOrderStatus(
  rowIndex: number,
  status: string,
  comments: string
): Promise<void> {
  if (!isSheetsConfigured()) return
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()
  const now = new Date().toISOString()

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `Orders!O${rowIndex}:R${rowIndex}`,
    valueInputOption: "RAW",
    requestBody: {
      values: [[status, comments, "", now]],
    },
  })
}

// ── Categories ────────────────────────────────────────────────────────────────
const CATEGORIES_CACHE_TTL_MS = 120_000
let categoriesCache: { data: Category[]; timestamp: number } | null = null
let categoriesInflight: Promise<Category[]> | null = null

export function invalidateCategoriesCache() {
  categoriesCache = null
}

export async function getCategories(): Promise<Category[]> {
  if (!isSheetsConfigured()) {
    return DEFAULT_CLASPO_CATEGORIES
  }

  if (categoriesCache && Date.now() - categoriesCache.timestamp < CATEGORIES_CACHE_TTL_MS) {
    return categoriesCache.data
  }

  if (categoriesInflight) {
    return categoriesInflight
  }

  categoriesInflight = (async () => {
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: "Categories!A1:G",
      })

      const allRows = res.data.values ?? []
      if (allRows.length <= 1) {
        categoriesCache = { data: DEFAULT_CLASPO_CATEGORIES, timestamp: Date.now() }
        return DEFAULT_CLASPO_CATEGORIES
      }

      const dataRows = allRows.slice(1)
      const categories: Category[] = dataRows
        .map((r, i) => ({
          id: r[0] || `cat_${i + 1}`,
          name: r[1] || "",
          slug: r[2] || (r[1] ? r[1].toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : `category-${i + 1}`),
          description: r[3] || "",
          imageUrl: r[4] || "",
          badge: r[5] || "",
          displayOrder: r[6] ? Number(r[6]) : i + 1,
        }))
        .filter((c) => Boolean(c.name && c.name.trim() !== ""))
        .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))

      if (categories.length === 0) {
        categoriesCache = { data: DEFAULT_CLASPO_CATEGORIES, timestamp: Date.now() }
        return DEFAULT_CLASPO_CATEGORIES
      }

      categoriesCache = { data: categories, timestamp: Date.now() }
      return categories
    } catch (err) {
      console.warn("Failed to fetch categories from Google Sheets:", err)
      return categoriesCache?.data ?? DEFAULT_CLASPO_CATEGORIES
    } finally {
      categoriesInflight = null
    }
  })()

  return categoriesInflight
}

// ── Products ──────────────────────────────────────────────────────────────────
const PRODUCTS_CACHE_TTL_MS = 120_000
let productsCache: { data: Product[]; timestamp: number } | null = null
let productsInflight: Promise<Product[]> | null = null

export function invalidateProductsCache() {
  productsCache = null
}

function parseSheetNumber(val: unknown): number | null {
  if (val === null || val === undefined) return null
  const cleaned = String(val).replace(/[₹$,\s]/g, "").trim()
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

async function fetchAllProductsFromSheets(): Promise<Product[]> {
  if (!isSheetsConfigured()) {
    return []
  }

  if (productsCache && Date.now() - productsCache.timestamp < PRODUCTS_CACHE_TTL_MS) {
    return productsCache.data
  }

  if (productsInflight) {
    return productsInflight
  }

  productsInflight = (async () => {
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: "Products!A1:AA",
      })

      const allRows = res.data.values ?? []
      if (allRows.length <= 1) {
        productsCache = { data: [], timestamp: Date.now() }
        return []
      }

      const headerRow = allRows[0] ?? []
      const isNewSchema = headerRow[0]?.toLowerCase().includes("productid")
      const dataRows = allRows.slice(1)

      const products: Product[] = dataRows
        .map((r, i) => {
          const rowIndex = i + 2
          if (isNewSchema) {
            const productId = r[0] || `prod_${rowIndex}`
            const productName = r[1] || ""
            const slug = r[2] || slugify(productName)
            const sku = r[3] || ""
            const category = r[4] || "General"
            const shortDescription = r[5] || ""
            const description = r[6] || ""
            const price = parseSheetNumber(r[7]) ?? 0
            const parsedDiscount = parseSheetNumber(r[8])
            const discountPrice =
              parsedDiscount !== null && parsedDiscount > 0 ? parsedDiscount : undefined
            const stock = Math.max(0, Math.floor(parseSheetNumber(r[9]) ?? 0))
            const primaryImage = r[10] || ""

            let additionalImages: ProductMediaItem[] = []
            try {
              if (r[11]) {
                const parsed = JSON.parse(r[11])
                if (Array.isArray(parsed)) additionalImages = parsed
              }
            } catch {}

            const primaryVideo = r[12] || ""
            let additionalVideos: ProductVideoItem[] = []
            try {
              if (r[13]) {
                const parsed = JSON.parse(r[13])
                if (Array.isArray(parsed)) additionalVideos = parsed
              }
            } catch {}

            const status: "Active" | "Inactive" = (r[14] || "Active") === "Inactive" ? "Inactive" : "Active"
            const createdAt = r[15] || new Date().toISOString()
            const updatedAt = r[16] || createdAt

            let reviews: ProductReviewItem[] = []
            try {
              if (r[17]) {
                const parsed = JSON.parse(r[17])
                if (Array.isArray(parsed)) {
                  reviews = parsed
                    .filter((rev): rev is ProductReviewItem => Boolean(rev && typeof rev === "object" && (!rev.productId || rev.productId === productId)))
                    .map((rev) => ({
                      ...rev,
                      productId: rev.productId || productId,
                      verified: rev.verified ?? Boolean(rev.orderId),
                    }))
                }
              }
            } catch {}

            let howToUse: ProductHowToStep[] = []
            try {
              if (r[18]) {
                const parsed = JSON.parse(r[18])
                if (Array.isArray(parsed)) howToUse = parsed
              }
            } catch {}

            let colors: ProductColorVariant[] = []
            try {
              if (r[19]) {
                const parsed = JSON.parse(r[19])
                if (Array.isArray(parsed)) {
                  colors = parsed
                    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object" && c.name))
                    .map((c, idx) => ({
                      id: typeof c.id === "string" && c.id ? c.id : `color_${idx}_${String(c.name).toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
                      name: String(c.name).trim(),
                      hex: typeof c.hex === "string" && /^#[0-9a-fA-F]{3,8}$/.test(c.hex.trim()) ? c.hex.trim() : "#17191C",
                      available: c.available !== false,
                      activeStock: c.activeStock !== undefined && c.activeStock !== null && c.activeStock !== "" && Number.isFinite(Number(c.activeStock))
                        ? Math.max(0, Math.floor(Number(c.activeStock)))
                        : null,
                      stock: c.stock !== undefined && c.stock !== null && c.stock !== "" && Number.isFinite(Number(c.stock))
                        ? Math.max(0, Math.floor(Number(c.stock)))
                        : null,
                    }))
                }
              }
            } catch {}

            const reviewCount = reviews.length
            const averageRating =
              reviewCount > 0
                ? reviews.reduce((sum, rev) => sum + (Number(rev.rating) || 0), 0) / reviewCount
                : 0

            // Compose imageUrl for backward compatibility: primaryImage or first additional image
            const fallbackImage = additionalImages.length > 0 ? additionalImages[0].url : ""
            const resolvedImageUrl = primaryImage || fallbackImage || ""

            // Active Stock (column U, index 20): manager-set physical stock
            // Passive Stock (column J, index 9): automatically decremented by orders
            const rawActiveStock = parseSheetNumber(r[20])
            const activeStock = rawActiveStock !== null ? Math.max(0, Math.floor(rawActiveStock)) : undefined

            // Dimensions & Weight (columns V-Z, indices 21-25)
            const length = parseSheetNumber(r[21]) ?? undefined
            const width = parseSheetNumber(r[22]) ?? undefined
            const height = parseSheetNumber(r[23]) ?? undefined
            const actualWeight = parseSheetNumber(r[24]) ?? undefined
            const rawWeightUnit = (r[25] || "").trim().toLowerCase()
            const weightUnit = rawWeightUnit === "kg" ? "kg" : (actualWeight ? "g" : undefined)

            // Pack / Quantity Options (column AA, index 26)
            let packOptions: ProductPackOption[] = []
            try {
              if (r[26]) {
                const parsed = JSON.parse(r[26])
                if (Array.isArray(parsed)) {
                  packOptions = parsed
                    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object" && Number(p.quantity) > 0))
                    .map((p, idx) => {
                      const qty = Math.max(1, Math.floor(Number(p.quantity)))
                      const label = typeof p.label === "string" && p.label.trim() ? p.label.trim() : `Pack of ${qty}`
                      const packPrice = Number.isFinite(Number(p.price)) ? Math.max(0, Number(p.price)) : price
                      const rawDisc = p.discountPrice !== undefined && p.discountPrice !== null && p.discountPrice !== "" && Number.isFinite(Number(p.discountPrice))
                        ? Math.max(0, Number(p.discountPrice))
                        : null
                      return {
                        id: typeof p.id === "string" && p.id ? p.id : `pack_${qty}_${idx}`,
                        quantity: qty,
                        label,
                        price: packPrice,
                        discountPrice: rawDisc !== null && rawDisc > 0 ? rawDisc : null,
                        available: p.available !== false,
                        activeStock: p.activeStock !== undefined && p.activeStock !== null && p.activeStock !== "" && Number.isFinite(Number(p.activeStock))
                          ? Math.max(0, Math.floor(Number(p.activeStock)))
                          : null,
                        stock: p.stock !== undefined && p.stock !== null && p.stock !== "" && Number.isFinite(Number(p.stock))
                          ? Math.max(0, Math.floor(Number(p.stock)))
                          : null,
                        length: p.length !== undefined && p.length !== null && p.length !== "" && Number.isFinite(Number(p.length)) && Number(p.length) > 0
                          ? Number(p.length)
                          : null,
                        width: p.width !== undefined && p.width !== null && p.width !== "" && Number.isFinite(Number(p.width)) && Number(p.width) > 0
                          ? Number(p.width)
                          : null,
                        height: p.height !== undefined && p.height !== null && p.height !== "" && Number.isFinite(Number(p.height)) && Number(p.height) > 0
                          ? Number(p.height)
                          : null,
                        actualWeight: p.actualWeight !== undefined && p.actualWeight !== null && p.actualWeight !== "" && Number.isFinite(Number(p.actualWeight)) && Number(p.actualWeight) > 0
                          ? Number(p.actualWeight)
                          : null,
                        weightUnit: (p.weightUnit === "kg" ? "kg" : p.weightUnit === "g" ? "g" : null) as "g" | "kg" | null,
                      }
                    })
                    .sort((a, b) => a.quantity - b.quantity)
                }
              }
            } catch {}

            return {
              rowIndex,
              id: productId,
              productId,
              name: productName,
              productName,
              slug,
              handle: slug,
              sku,
              partNumber: sku,
              category,
              shortDescription,
              description,
              price,
              discountPrice,
              activeStock,
              stock,
              inStock: status === "Active" && stock > 0,
              imageUrl: resolvedImageUrl,
              primaryImage,
              additionalImages,
              primaryVideo,
              additionalVideos,
              reviews,
              howToUse,
              colors,
              packOptions,
              averageRating,
              reviewCount,
              status,
              createdAt,
              updatedAt,
              length,
              width,
              height,
              actualWeight,
              weightUnit,
            }
          } else {
            // Legacy 8-column layout
            const name = r[0] ?? ""
            const category = r[1] ?? ""
            const description = r[2] ?? ""
            const imageUrl = r[3] ?? ""
            const price = parseSheetNumber(r[4]) ?? 0
            const handle = r[5] ?? slugify(name)
            const inStock = (r[6] ?? "true").toLowerCase() !== "false"
            const partNumber = r[7] ?? ""

            return {
              rowIndex,
              id: String(i + 1),
              productId: String(i + 1),
              name,
              productName: name,
              category,
              description,
              imageUrl,
              primaryImage: imageUrl,
              price,
              handle,
              slug: handle,
              inStock,
              stock: inStock ? 100 : 0,
              reviews: [],
              howToUse: [],
              averageRating: 0,
              reviewCount: 0,
              status: (inStock ? "Active" : "Inactive") as "Active" | "Inactive",
              partNumber,
              sku: partNumber,
            }
          }
        })
        .filter((p) => Boolean(p.name && p.name.trim() !== ""))

      productsCache = { data: products, timestamp: Date.now() }
      return products
    } catch (err) {
      console.warn("Failed to fetch products from Google Sheets:", err)
      return productsCache?.data ?? []
    } finally {
      productsInflight = null
    }
  })()

  return productsInflight
}

export async function getProducts(includeInactive = false): Promise<Product[]> {
  const products = await fetchAllProductsFromSheets()
  if (!includeInactive) {
    return products.filter((p) => p.status !== "Inactive")
  }
  return products
}

export async function getProductByHandle(handle: string): Promise<Product | null> {
  const products = await getProducts(true)
  return products.find((p) => p.handle === handle || p.slug === handle || p.id === handle) ?? null
}

export async function getProductById(productId: string): Promise<Product | null> {
  const products = await getProducts(true)
  return products.find((p) => p.id === productId || p.productId === productId || String(p.rowIndex) === productId) ?? null
}

export async function getProductMetrics(): Promise<{
  total: number
  active: number
  inactive: number
  outOfStock: number
}> {
  const all = await getProducts(true)
  let active = 0
  let inactive = 0
  let outOfStock = 0

  for (const p of all) {
    if (p.status === "Inactive") {
      inactive++
    } else {
      active++
      if ((p.stock ?? 0) <= 0) {
        outOfStock++
      }
    }
  }

  return {
    total: all.length,
    active,
    inactive,
    outOfStock,
  }
}

export async function createProduct(product: {
  productId?: string
  productName: string
  slug?: string
  sku?: string
  category: string
  shortDescription?: string
  description?: string
  price: number
  discountPrice?: number
  stock?: number
  activeStock?: number
  primaryImage?: string
  additionalImages?: ProductMediaItem[]
  primaryVideo?: string
  additionalVideos?: ProductVideoItem[]
  reviews?: ProductReviewItem[]
  howToUse?: ProductHowToStep[]
  colors?: ProductColorVariant[]
  packOptions?: ProductPackOption[]
  status?: "Active" | "Inactive"
  length?: number
  width?: number
  height?: number
  actualWeight?: number
  weightUnit?: "g" | "kg" | string
}): Promise<Product> {
  if (!isSheetsConfigured()) throw new Error("Google Sheets not configured")
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()

  const productId = product.productId || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  const slug = product.slug ? slugify(product.slug) : slugify(product.productName)
  const sku = product.sku || ""
  const category = product.category || "General"
  const shortDescription = product.shortDescription || ""
  const description = product.description || ""
  const price = product.price || 0
  const discountPrice = product.discountPrice != null ? product.discountPrice : ""
  // Active Stock: manager-set physical quantity
  const activeStockVal = product.activeStock != null ? product.activeStock : (product.stock != null ? product.stock : 0)
  // Passive Stock = Active Stock (at creation; decremented by orders later)
  const stock = product.stock != null ? product.stock : activeStockVal
  const primaryImage = product.primaryImage || (product.additionalImages?.[0]?.url || "")
  const additionalImagesJson = product.additionalImages ? JSON.stringify(product.additionalImages) : "[]"
  const primaryVideo = product.primaryVideo || (product.additionalVideos?.[0]?.url || "")
  const additionalVideosJson = product.additionalVideos ? JSON.stringify(product.additionalVideos) : "[]"
  const reviewsJson = product.reviews ? JSON.stringify(product.reviews) : "[]"
  const howToUseJson = product.howToUse ? JSON.stringify(product.howToUse) : "[]"
  const colorsJson = product.colors ? JSON.stringify(product.colors) : "[]"
  const packOptionsJson = product.packOptions ? JSON.stringify(product.packOptions) : "[]"
  const status = product.status || "Active"
  const lengthVal = product.length != null && product.length > 0 ? product.length : ""
  const widthVal = product.width != null && product.width > 0 ? product.width : ""
  const heightVal = product.height != null && product.height > 0 ? product.height : ""
  const actualWeightVal = product.actualWeight != null && product.actualWeight > 0 ? product.actualWeight : ""
  const weightUnitVal = product.weightUnit || (actualWeightVal ? "g" : "")
  const now = new Date().toISOString()

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: "Products!A:AA",
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          productId,
          product.productName,
          slug,
          sku,
          category,
          shortDescription,
          description,
          price,
          discountPrice,
          stock,
          primaryImage,
          additionalImagesJson,
          primaryVideo,
          additionalVideosJson,
          status,
          now,
          now,
          reviewsJson,
          howToUseJson,
          colorsJson,
          activeStockVal,
          lengthVal,
          widthVal,
          heightVal,
          actualWeightVal,
          weightUnitVal,
          packOptionsJson,
        ],
      ],
    },
  })

  invalidateProductsCache()

  return {
    id: productId,
    productId,
    name: product.productName,
    productName: product.productName,
    slug,
    handle: slug,
    sku,
    partNumber: sku,
    category,
    shortDescription,
    description,
    price,
    discountPrice: typeof discountPrice === "number" ? discountPrice : undefined,
    activeStock: activeStockVal,
    stock,
    inStock: status === "Active" && stock > 0,
    imageUrl: primaryImage,
    primaryImage,
    additionalImages: product.additionalImages,
    primaryVideo,
    additionalVideos: product.additionalVideos,
    reviews: product.reviews ?? [],
    howToUse: product.howToUse ?? [],
    colors: product.colors ?? [],
    packOptions: product.packOptions ?? [],
    status,
    createdAt: now,
    updatedAt: now,
    length: typeof lengthVal === "number" ? lengthVal : undefined,
    width: typeof widthVal === "number" ? widthVal : undefined,
    height: typeof heightVal === "number" ? heightVal : undefined,
    actualWeight: typeof actualWeightVal === "number" ? actualWeightVal : undefined,
    weightUnit: weightUnitVal || undefined,
  }
}

export async function updateProductById(
  productId: string,
  updates: Partial<Product>
): Promise<Product | null> {
  if (!isSheetsConfigured()) throw new Error("Google Sheets not configured")
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()

  const existing = await getProductById(productId)
  if (!existing || !existing.rowIndex) return null

  const updatedName = updates.productName ?? updates.name ?? existing.name
  const updatedSlug = updates.slug ?? updates.handle ?? existing.handle
  const updatedSku = updates.sku ?? updates.partNumber ?? existing.sku ?? ""
  const updatedCategory = updates.category ?? existing.category
  const updatedShortDesc = updates.shortDescription ?? existing.shortDescription ?? ""
  const updatedDesc = updates.description ?? existing.description
  const updatedPrice = updates.price ?? existing.price
  const updatedDiscount = updates.discountPrice !== undefined ? updates.discountPrice : existing.discountPrice
  const updatedStock = updates.stock !== undefined ? updates.stock : (existing.stock ?? (existing.inStock ? 50 : 0))
  const updatedActiveStock = updates.activeStock !== undefined ? updates.activeStock : existing.activeStock
  const updatedPrimaryImage = updates.primaryImage ?? updates.imageUrl ?? existing.primaryImage ?? existing.imageUrl
  const updatedAdditionalImages = updates.additionalImages ?? existing.additionalImages ?? []
  const updatedPrimaryVideo = updates.primaryVideo ?? existing.primaryVideo ?? ""
  const updatedAdditionalVideos = updates.additionalVideos ?? existing.additionalVideos ?? []
  const updatedReviews = updates.reviews ?? existing.reviews ?? []
  const updatedHowToUse = updates.howToUse ?? existing.howToUse ?? []
  const updatedColors = updates.colors !== undefined ? updates.colors : (existing.colors ?? [])
  const updatedPackOptions = updates.packOptions !== undefined ? updates.packOptions : (existing.packOptions ?? [])
  const updatedStatus = updates.status ?? existing.status ?? "Active"
  const now = new Date().toISOString()

  const updatedLength = updates.length !== undefined ? updates.length : existing.length
  const updatedWidth = updates.width !== undefined ? updates.width : existing.width
  const updatedHeight = updates.height !== undefined ? updates.height : existing.height
  const updatedWeight = updates.actualWeight !== undefined ? updates.actualWeight : existing.actualWeight
  const updatedWeightUnit = updates.weightUnit !== undefined ? updates.weightUnit : (existing.weightUnit || (updatedWeight ? "g" : ""))

  const rowValues = [
    existing.id,
    updatedName,
    updatedSlug,
    updatedSku,
    updatedCategory,
    updatedShortDesc,
    updatedDesc,
    updatedPrice,
    updatedDiscount != null ? updatedDiscount : "",
    updatedStock,
    updatedPrimaryImage,
    JSON.stringify(updatedAdditionalImages),
    updatedPrimaryVideo,
    JSON.stringify(updatedAdditionalVideos),
    updatedStatus,
    existing.createdAt || now,
    now,
    JSON.stringify(updatedReviews),
    JSON.stringify(updatedHowToUse),
    JSON.stringify(updatedColors),
    updatedActiveStock != null ? updatedActiveStock : "",
    updatedLength != null && updatedLength > 0 ? updatedLength : "",
    updatedWidth != null && updatedWidth > 0 ? updatedWidth : "",
    updatedHeight != null && updatedHeight > 0 ? updatedHeight : "",
    updatedWeight != null && updatedWeight > 0 ? updatedWeight : "",
    updatedWeightUnit || "",
    JSON.stringify(updatedPackOptions),
  ]

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `Products!A${existing.rowIndex}:AA${existing.rowIndex}`,
    valueInputOption: "RAW",
    requestBody: {
      values: [rowValues],
    },
  })

  invalidateProductsCache()

  return {
    ...existing,
    name: updatedName,
    productName: updatedName,
    slug: updatedSlug,
    handle: updatedSlug,
    sku: updatedSku,
    partNumber: updatedSku,
    category: updatedCategory,
    shortDescription: updatedShortDesc,
    description: updatedDesc,
    price: updatedPrice,
    discountPrice: updatedDiscount,
    activeStock: updatedActiveStock,
    stock: updatedStock,
    inStock: updatedStatus === "Active" && updatedStock > 0,
    primaryImage: updatedPrimaryImage,
    imageUrl: updatedPrimaryImage,
    additionalImages: updatedAdditionalImages,
    primaryVideo: updatedPrimaryVideo,
    additionalVideos: updatedAdditionalVideos,
    reviews: updatedReviews,
    howToUse: updatedHowToUse,
    colors: updatedColors,
    packOptions: updatedPackOptions,
    status: updatedStatus,
    updatedAt: now,
    length: typeof updatedLength === "number" ? updatedLength : undefined,
    width: typeof updatedWidth === "number" ? updatedWidth : undefined,
    height: typeof updatedHeight === "number" ? updatedHeight : undefined,
    actualWeight: typeof updatedWeight === "number" ? updatedWeight : undefined,
    weightUnit: updatedWeightUnit || undefined,
  }
}

export async function deleteProductById(
  productId: string,
  softDelete = true
): Promise<boolean> {
  if (!isSheetsConfigured()) return false
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()

  const existing = await getProductById(productId)
  if (!existing || !existing.rowIndex) return false

  if (softDelete) {
    // Soft delete: set status to Inactive so historical orders and links are protected
    await updateProductById(productId, { status: "Inactive" })
    return true
  }

  // Hard delete if explicitly requested
  const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId })
  const sheet = spreadsheet.data.sheets?.find((s) => s.properties?.title === "Products")
  const sheetId = sheet?.properties?.sheetId
  if (sheetId === undefined) return false

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: sheetId,
              dimension: "ROWS",
              startIndex: existing.rowIndex - 1,
              endIndex: existing.rowIndex,
            },
          },
        },
      ],
    },
  })

  invalidateProductsCache()

  return true
}

export async function appendProduct(product: Omit<Product, "id">): Promise<void> {
  await createProduct({
    productName: product.name,
    category: product.category,
    description: product.description,
    price: product.price,
    primaryImage: product.imageUrl,
    slug: product.handle,
    sku: product.partNumber,
    stock: product.inStock ? 50 : 0,
    status: product.inStock ? "Active" : "Inactive",
  })
}

export async function updateProduct(rowIndex: number, product: Omit<Product, "id">): Promise<void> {
  const products = await getProducts(true)
  const target = products.find((p) => p.rowIndex === rowIndex)
  if (target) {
    await updateProductById(target.id, {
      name: product.name,
      category: product.category,
      description: product.description,
      price: product.price,
      primaryImage: product.imageUrl,
      imageUrl: product.imageUrl,
      handle: product.handle,
      sku: product.partNumber,
      stock: product.inStock ? 50 : 0,
      status: product.inStock ? "Active" : "Inactive",
    })
  }
}

export async function deleteProduct(rowIndex: number): Promise<void> {
  const products = await getProducts(true)
  const target = products.find((p) => p.rowIndex === rowIndex)
  if (target) {
    await deleteProductById(target.id, true)
  }
}

// ── Blogs ─────────────────────────────────────────────────────────────────────
// Column layout (12 cols): blogId | title | keywords | slug | publishDate | content | metaDescription | imageUrl | imagePublicId | published | createdAt | updatedAt
// Legacy rows (8 cols): title | keywords | slug | publishDate | content | metaDescription | imageUrl | published
// Detection: if col A looks like a date or plain text (not a blog_... id), treat as legacy row.

function parseBlogRow(r: string[], i: number): Blog {
  const isNewSchema = r[0]?.startsWith("blog_") || r[0]?.startsWith("BLG-")
  if (isNewSchema) {
    return {
      rowIndex: i + 2,
      blogId: r[0] ?? "",
      title: r[1] ?? "",
      keywords: r[2] ?? "",
      slug: r[3] ?? slugify(r[1] ?? ""),
      publishDate: r[4] ?? "",
      content: r[5] ?? "",
      metaDescription: r[6] ?? "",
      imageUrl: r[7] ?? "",
      imagePublicId: r[8] ?? "",
      published: (r[9] ?? "true").toLowerCase() !== "false",
      createdAt: r[10] ?? "",
      updatedAt: r[11] ?? "",
    }
  }
  // Legacy 8-col row (title first)
  return {
    rowIndex: i + 2,
    blogId: slugify(r[0] ?? ""),
    title: r[0] ?? "",
    keywords: r[1] ?? "",
    slug: r[2] ?? slugify(r[0] ?? ""),
    publishDate: r[3] ?? "",
    content: r[4] ?? "",
    metaDescription: r[5] ?? "",
    imageUrl: r[6] ?? "",
    imagePublicId: "",
    published: (r[7] ?? "true").toLowerCase() !== "false",
    createdAt: r[3] ?? "",
    updatedAt: r[3] ?? "",
  }
}

export const getBlogs = cache(
  withTTL(async (publishedOnly = false): Promise<Blog[]> => {
    if (!isSheetsConfigured()) {
      return []
    }
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: "Blogs!A2:L",
      })

      const rows = res.data.values ?? []
      return rows
        .map((r, i) => parseBlogRow(r as string[], i))
        .filter((b) => b.title !== "")
        .filter((b) => !publishedOnly || b.published)
    } catch (err) {
      console.warn("Failed to fetch blogs from Google Sheets:", err)
      return []
    }
  })
)

export async function getBlogBySlug(slug: string): Promise<Blog | null> {
  const blogs = await getBlogs()
  return blogs.find((b) => b.slug === slug) ?? null
}

export async function getBlogById(blogId: string): Promise<Blog | null> {
  const blogs = await getBlogs()
  return blogs.find((b) => b.blogId === blogId || b.slug === blogId) ?? null
}

export async function appendBlog(blog: Omit<Blog, "rowIndex">): Promise<Blog> {
  const now = new Date().toISOString()
  const blogId = blog.blogId || `blog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  const slug = blog.slug || slugify(blog.title)
  const publishDate = blog.publishDate || now.split("T")[0]

  if (isSheetsConfigured()) {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: "Blogs!A:L",
      valueInputOption: "RAW",
      requestBody: {
        values: [
          [
            blogId,
            blog.title,
            blog.keywords ?? "",
            slug,
            publishDate,
            blog.content,
            blog.metaDescription ?? "",
            blog.imageUrl ?? "",
            blog.imagePublicId ?? "",
            blog.published !== false ? "true" : "false",
            now,
            now,
          ],
        ],
      },
    })
  }

  return { ...blog, blogId, slug, publishDate, createdAt: now, updatedAt: now }
}

export async function updateBlog(rowIndex: number, updates: Partial<Blog>): Promise<void> {
  if (!isSheetsConfigured()) return
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()

  const now = new Date().toISOString()

  // Read existing row first to merge
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `Blogs!A${rowIndex}:L${rowIndex}`,
  })
  const existing = (res.data.values?.[0] ?? []) as string[]
  const current = parseBlogRow(existing, rowIndex - 2)

  const merged = {
    blogId: current.blogId,
    title: updates.title ?? current.title,
    keywords: updates.keywords ?? current.keywords,
    slug: updates.slug ?? current.slug,
    publishDate: updates.publishDate ?? current.publishDate,
    content: updates.content ?? current.content,
    metaDescription: updates.metaDescription ?? current.metaDescription,
    imageUrl: updates.imageUrl ?? current.imageUrl,
    imagePublicId: updates.imagePublicId ?? current.imagePublicId,
    published: updates.published !== undefined ? updates.published : current.published,
    createdAt: current.createdAt,
    updatedAt: now,
  }

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `Blogs!A${rowIndex}:L${rowIndex}`,
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          merged.blogId,
          merged.title,
          merged.keywords,
          merged.slug,
          merged.publishDate,
          merged.content,
          merged.metaDescription,
          merged.imageUrl,
          merged.imagePublicId,
          merged.published ? "true" : "false",
          merged.createdAt,
          merged.updatedAt,
        ],
      ],
    },
  })
}

export async function deleteBlog(rowIndex: number): Promise<void> {
  if (!isSheetsConfigured()) return
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()

  const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId })
  const sheet = spreadsheet.data.sheets?.find((s) => s.properties?.title === "Blogs")
  const sheetId = sheet?.properties?.sheetId
  if (sheetId === undefined) throw new Error("Blogs sheet not found")

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: sheetId,
              dimension: "ROWS",
              startIndex: rowIndex - 1,
              endIndex: rowIndex,
            },
          },
        },
      ],
    },
  })
}

export async function updateBlogPublished(rowIndex: number, published: boolean): Promise<void> {
  if (!isSheetsConfigured()) return
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()

  const now = new Date().toISOString()

  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: "RAW",
      data: [
        { range: `Blogs!J${rowIndex}`, values: [[published ? "true" : "false"]] },
        { range: `Blogs!L${rowIndex}`, values: [[now]] },
      ],
    },
  })
}

// ── Inquiries ─────────────────────────────────────────────────────────────────
export async function appendInquiry(
  inq: Omit<Inquiry, "id" | "submittedAt" | "status">
): Promise<void> {
  if (!isSheetsConfigured()) return
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()
  const now = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: "Inquiries!A:G",
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          `INQ-${Date.now()}`,
          inq.name,
          inq.email,
          inq.subject,
          inq.message,
          now,
          "New",
        ],
      ],
    },
  })
}

export const getAllInquiries = withTTL(
  async (): Promise<(Inquiry & { rowIndex: number })[]> => {
    if (!isSheetsConfigured()) return []
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: "Inquiries!A2:G",
      })

      const rows = res.data.values ?? []
      return rows
        .map((r, i) => ({
          rowIndex: i + 2,
          id: r[0] ?? "",
          name: r[1] ?? "",
          email: r[2] ?? "",
          subject: r[3] ?? "",
          message: r[4] ?? "",
          submittedAt: r[5] ?? "",
          status: r[6] ?? "New",
        }))
        .filter((r) => r.id !== "")
    } catch {
      return []
    }
  }
)

export async function updateInquiryStatus(rowIndex: number, status: string): Promise<void> {
  if (!isSheetsConfigured()) return
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `Inquiries!G${rowIndex}`,
    valueInputOption: "RAW",
    requestBody: { values: [[status]] },
  })
}

// ── Quotes ────────────────────────────────────────────────────────────────────
export async function appendQuote(
  q: Omit<Quote, "id" | "submittedAt" | "status">
): Promise<void> {
  if (!isSheetsConfigured()) return
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()
  const now = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: "Quotes!A:K",
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          `QUO-${Date.now()}`,
          q.name,
          q.email,
          q.phone,
          q.company,
          q.application,
          q.quantity,
          q.description,
          now,
          "New",
          q.hasAttachment ?? "No",
        ],
      ],
    },
  })
}

export const getAllQuotes = withTTL(async (): Promise<(Quote & { rowIndex: number })[]> => {
  if (!isSheetsConfigured()) return []
  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Quotes!A2:K",
    })

    const rows = res.data.values ?? []
    return rows
      .map((r, i) => ({
        rowIndex: i + 2,
        id: r[0] ?? "",
        name: r[1] ?? "",
        email: r[2] ?? "",
        phone: r[3] ?? "",
        company: r[4] ?? "",
        application: r[5] ?? "",
        quantity: r[6] ?? "",
        description: r[7] ?? "",
        submittedAt: r[8] ?? "",
        status: r[9] ?? "New",
        hasAttachment: r[10] ?? "No",
      }))
      .filter((r) => r.id !== "")
  } catch {
    return []
  }
})

export async function updateQuoteStatus(rowIndex: number, status: string): Promise<void> {
  if (!isSheetsConfigured()) return
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `Quotes!J${rowIndex}`,
    valueInputOption: "RAW",
    requestBody: { values: [[status]] },
  })
}

// ── Subscribers ───────────────────────────────────────────────────────────────
export async function appendSubscriber(
  sub: Omit<Subscriber, "id" | "submittedAt" | "status">
): Promise<void> {
  if (!isSheetsConfigured()) return
  await ensureAllSheetsInitialized()
  const auth = getAuth()
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = getSheetId()
  const now = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: "Subscribers!A:E",
    valueInputOption: "RAW",
    requestBody: {
      values: [[`SUB-${Date.now()}`, sub.email, sub.source, now, "Active"]],
    },
  })
}

export const getAllSubscribers = withTTL(
  async (): Promise<(Subscriber & { rowIndex: number })[]> => {
    if (!isSheetsConfigured()) return []
    try {
      await ensureAllSheetsInitialized()
      const auth = getAuth()
      const sheets = google.sheets({ version: "v4", auth })
      const spreadsheetId = getSheetId()

      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: "Subscribers!A2:E",
      })

      const rows = res.data.values ?? []
      return rows
        .map((r, i) => ({
          rowIndex: i + 2,
          id: r[0] ?? "",
          email: r[1] ?? "",
          source: r[2] ?? "",
          submittedAt: r[3] ?? "",
          status: r[4] ?? "Active",
        }))
        .filter((r) => r.id !== "")
    } catch {
      return []
    }
  }
)

// ── Visitor Events ────────────────────────────────────────────────────────────
export async function appendVisitorEvent(event: VisitorEvent): Promise<void> {
  if (!isSheetsConfigured()) return
  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()
    const now = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: "VisitorEvents!A:G",
      valueInputOption: "RAW",
      requestBody: {
        values: [
          [
            `EVT-${Date.now()}`,
            event.page,
            event.referrer,
            event.utmSource,
            event.utmMedium,
            event.utmCampaign,
            now,
          ],
        ],
      },
    })
  } catch (err) {
    console.warn("[visitor-event] Failed to record visitor event:", err instanceof Error ? err.message : err)
  }
}

// ── Inventory / Stock Transactions ────────────────────────────────────────────
const LOCAL_STOCK_TX_FILE = path.join(process.cwd(), "data", "stock-transactions.json")

export interface StockTransactionItem {
  transactionId: string
  eventId: string
  orderId: string
  paymentId: string
  productId: string
  productName: string
  colorName: string
  action: "deduct" | "restore"
  quantity: number
  previousStock: number
  updatedStock: number
  status: string
  createdAt: string
}

export interface StockOrderLineInput {
  productId?: string
  handle?: string
  name?: string
  quantity: number
  colorId?: string
  colorName?: string
}

let stockLockChain: Promise<void> = Promise.resolve()

async function withStockLock<T>(fn: () => Promise<T>): Promise<T> {
  let release!: () => void
  const prev = stockLockChain
  stockLockChain = new Promise<void>((resolve) => {
    release = resolve
  })
  await prev
  try {
    return await fn()
  } finally {
    release()
  }
}

export async function getStockTransactions(): Promise<StockTransactionItem[]> {
  const localTxs = loadLocalFile<StockTransactionItem>(LOCAL_STOCK_TX_FILE)
  if (!isSheetsConfigured()) return localTxs

  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Stock Transactions!A2:M",
    })

    const rows = res.data.values ?? []
    const sheetTxs: StockTransactionItem[] = rows
      .filter((r) => r[0])
      .map((r) => ({
        transactionId: r[0] ?? "",
        eventId: r[1] ?? "",
        orderId: r[2] ?? "",
        paymentId: r[3] ?? "",
        productId: r[4] ?? "",
        productName: r[5] ?? "",
        colorName: r[6] ?? "",
        action: r[7] === "restore" ? "restore" : "deduct",
        quantity: Number(r[8]) || 0,
        previousStock: Number(r[9]) || 0,
        updatedStock: Number(r[10]) || 0,
        status: r[11] ?? "completed",
        createdAt: r[12] ?? "",
      }))

    return sheetTxs.length > 0 ? sheetTxs : localTxs
  } catch (err) {
    console.error("Failed to read Stock Transactions:", err)
    return localTxs
  }
}

async function appendStockTransactions(txs: StockTransactionItem[]): Promise<void> {
  if (txs.length === 0) return

  const localTxs = loadLocalFile<StockTransactionItem>(LOCAL_STOCK_TX_FILE)
  localTxs.push(...txs)
  saveLocalFile(LOCAL_STOCK_TX_FILE, localTxs)

  if (!isSheetsConfigured()) return
  try {
    await ensureAllSheetsInitialized()
    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: "Stock Transactions!A:M",
      valueInputOption: "RAW",
      requestBody: {
        values: txs.map((tx) => [
          tx.transactionId,
          tx.eventId,
          tx.orderId,
          tx.paymentId,
          tx.productId,
          tx.productName,
          tx.colorName,
          tx.action,
          tx.quantity,
          tx.previousStock,
          tx.updatedStock,
          tx.status,
          tx.createdAt,
        ]),
      },
    })
  } catch (err) {
    console.error("Failed to append Stock Transactions to Google Sheets:", err)
  }
}

function findProductForStockLine(products: Product[], line: StockOrderLineInput): Product | undefined {
  if (line.productId) {
    const byId = products.find((p) => p.productId === line.productId || p.id === line.productId)
    if (byId) return byId
  }
  if (line.handle) {
    const byHandle = products.find(
      (p) => p.handle === line.handle || p.slug === line.handle || p.id === line.handle
    )
    if (byHandle) return byHandle
  }
  if (line.name) {
    const cleanName = line.name.trim().toLowerCase()
    return products.find((p) => p.name.trim().toLowerCase() === cleanName)
  }
  return undefined
}

export async function deductStockForOrder(params: {
  eventId: string
  orderId: string
  paymentId: string
  items: StockOrderLineInput[]
}): Promise<{
  alreadyProcessed: boolean
  updatedProducts: Array<{ productId: string; handle: string; previousStock: number; updatedStock: number }>
  transactions: StockTransactionItem[]
}> {
  return withStockLock(async () => {
    const existingTxs = await getStockTransactions()
    const duplicate = existingTxs.some(
      (tx) =>
        tx.action === "deduct" &&
        ((params.eventId && tx.eventId === params.eventId) ||
          (params.orderId && tx.orderId === params.orderId) ||
          (params.paymentId && tx.paymentId === params.paymentId))
    )

    if (duplicate) {
      return { alreadyProcessed: true, updatedProducts: [], transactions: [] }
    }

    invalidateProductsCache()
    const products = await getProducts(true)
    const now = new Date().toISOString()
    const transactions: StockTransactionItem[] = []
    const updatedProducts: Array<{
      productId: string
      handle: string
      previousStock: number
      updatedStock: number
    }> = []

    for (const line of params.items) {
      const qty = Math.max(0, Math.floor(Number(line.quantity) || 0))
      if (qty <= 0) continue

      const product = findProductForStockLine(products, line)
      if (!product) continue

      const resolvedPid = product.productId || product.id
      let previousStock = Math.max(0, product.stock ?? (product.inStock ? 100 : 0))
      let updatedStock = Math.max(0, previousStock - qty)
      let clampedZero = previousStock < qty

      let updatedColors = product.colors
      let resolvedColorName = line.colorName || ""
      let updatedColorSpecific = false

      if (Array.isArray(product.colors) && product.colors.length > 0 && (line.colorId || line.colorName)) {
        updatedColors = product.colors.map((c) => {
          const matches =
            (line.colorId && c.id === line.colorId) ||
            (line.colorName && c.name.trim().toLowerCase() === line.colorName.trim().toLowerCase())
          if (!matches) return c
          resolvedColorName = c.name
          if (c.stock != null) {
            updatedColorSpecific = true
            previousStock = Math.max(0, c.stock)
            const nextColorStock = Math.max(0, previousStock - qty)
            clampedZero = previousStock < qty
            updatedStock = nextColorStock
            return { ...c, stock: nextColorStock }
          }
          return c
        })
      }

      // If colour-specific stock was updated, keep product-level passive stock synced
      // if all colours have stock configured; otherwise only update product.stock when no colour stock.
      let nextProductStock = updatedStock
      if (updatedColorSpecific && Array.isArray(updatedColors)) {
        const allHaveColorStock = updatedColors.every((c) => c.stock != null)
        if (allHaveColorStock) {
          nextProductStock = updatedColors.reduce((sum, c) => sum + Math.max(0, c.stock ?? 0), 0)
        } else {
          nextProductStock = Math.max(0, (product.stock ?? 0) - qty)
        }
      }

      const updated = await updateProductById(product.id, {
        stock: nextProductStock,
        colors: updatedColors,
      })

      if (updated) {
        // Keep local snapshot in sync if multiple lines reference the same product with different colours
        product.stock = nextProductStock
        product.inStock = updated.inStock
        product.colors = updatedColors
      }

      updatedProducts.push({
        productId: resolvedPid,
        handle: product.handle || product.id,
        previousStock,
        updatedStock,
      })

      transactions.push({
        transactionId: `STK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        eventId: params.eventId,
        orderId: params.orderId,
        paymentId: params.paymentId,
        productId: resolvedPid,
        productName: product.name,
        colorName: resolvedColorName,
        action: "deduct",
        quantity: qty,
        previousStock,
        updatedStock,
        status: clampedZero ? "clamped_zero" : "completed",
        createdAt: now,
      })
    }

    await appendStockTransactions(transactions)
    invalidateProductsCache()

    return {
      alreadyProcessed: false,
      updatedProducts,
      transactions,
    }
  })
}

export async function restoreStockForOrder(params: {
  eventId: string
  orderId?: string
  paymentId?: string
  items?: StockOrderLineInput[]
}): Promise<{
  alreadyProcessed: boolean
  skippedNoDeduction: boolean
  updatedProducts: Array<{ productId: string; handle: string; previousStock: number; updatedStock: number }>
  transactions: StockTransactionItem[]
}> {
  return withStockLock(async () => {
    const existingTxs = await getStockTransactions()

    const alreadyRestored = existingTxs.some(
      (tx) =>
        tx.action === "restore" &&
        ((params.eventId && tx.eventId === params.eventId) ||
          (params.orderId && tx.orderId === params.orderId) ||
          (params.paymentId && tx.paymentId === params.paymentId))
    )

    if (alreadyRestored) {
      return {
        alreadyProcessed: true,
        skippedNoDeduction: false,
        updatedProducts: [],
        transactions: [],
      }
    }

    const priorDeductions = existingTxs.filter(
      (tx) =>
        tx.action === "deduct" &&
        ((params.orderId && tx.orderId === params.orderId) ||
          (params.paymentId && tx.paymentId === params.paymentId))
    )

    if (priorDeductions.length === 0 && (!params.items || params.items.length === 0)) {
      return {
        alreadyProcessed: false,
        skippedNoDeduction: true,
        updatedProducts: [],
        transactions: [],
      }
    }

    const targetLines: StockOrderLineInput[] =
      params.items && params.items.length > 0
        ? params.items
        : priorDeductions.map((d) => ({
            productId: d.productId,
            name: d.productName,
            quantity: d.quantity,
            colorName: d.colorName,
          }))

    invalidateProductsCache()
    const products = await getProducts(true)
    const now = new Date().toISOString()
    const transactions: StockTransactionItem[] = []
    const updatedProducts: Array<{
      productId: string
      handle: string
      previousStock: number
      updatedStock: number
    }> = []

    const resolvedOrderId = params.orderId || priorDeductions[0]?.orderId || ""
    const resolvedPaymentId = params.paymentId || priorDeductions[0]?.paymentId || ""

    for (const line of targetLines) {
      const qty = Math.max(0, Math.floor(Number(line.quantity) || 0))
      if (qty <= 0) continue

      const product = findProductForStockLine(products, line)
      if (!product) continue

      const resolvedPid = product.productId || product.id
      let previousStock = Math.max(0, product.stock ?? 0)
      let updatedStock = previousStock + qty

      let updatedColors = product.colors
      let resolvedColorName = line.colorName || ""
      let updatedColorSpecific = false

      if (Array.isArray(product.colors) && product.colors.length > 0 && (line.colorId || line.colorName)) {
        updatedColors = product.colors.map((c) => {
          const matches =
            (line.colorId && c.id === line.colorId) ||
            (line.colorName && c.name.trim().toLowerCase() === line.colorName.trim().toLowerCase())
          if (!matches) return c
          resolvedColorName = c.name
          if (c.stock != null) {
            updatedColorSpecific = true
            previousStock = Math.max(0, c.stock)
            updatedStock = previousStock + qty
            return { ...c, stock: updatedStock }
          }
          return c
        })
      }

      let nextProductStock = updatedStock
      if (updatedColorSpecific && Array.isArray(updatedColors)) {
        const allHaveColorStock = updatedColors.every((c) => c.stock != null)
        if (allHaveColorStock) {
          nextProductStock = updatedColors.reduce((sum, c) => sum + Math.max(0, c.stock ?? 0), 0)
        } else {
          nextProductStock = Math.max(0, (product.stock ?? 0) + qty)
        }
      }

      const updated = await updateProductById(product.id, {
        stock: nextProductStock,
        colors: updatedColors,
      })

      if (updated) {
        product.stock = nextProductStock
        product.inStock = updated.inStock
        product.colors = updatedColors
      }

      updatedProducts.push({
        productId: resolvedPid,
        handle: product.handle || product.id,
        previousStock,
        updatedStock,
      })

      transactions.push({
        transactionId: `STK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        eventId: params.eventId,
        orderId: resolvedOrderId,
        paymentId: resolvedPaymentId,
        productId: resolvedPid,
        productName: product.name,
        colorName: resolvedColorName,
        action: "restore",
        quantity: qty,
        previousStock,
        updatedStock,
        status: "completed",
        createdAt: now,
      })
    }

    await appendStockTransactions(transactions)
    invalidateProductsCache()

    return {
      alreadyProcessed: false,
      skippedNoDeduction: false,
      updatedProducts,
      transactions,
    }
  })
}

export async function updateOrderStatusByPaymentId(
  paymentId: string,
  paymentStatus: string,
  orderStatus: string
): Promise<boolean> {
  if (!isSheetsConfigured() || !paymentId) return false
  try {
    const orders = await getAllOrders()
    const match = orders.find(
      (o) => o.transactionId === paymentId || (o.comments && o.comments.includes(paymentId))
    )
    if (!match || !match.rowIndex) return false

    const auth = getAuth()
    const sheets = google.sheets({ version: "v4", auth })
    const spreadsheetId = getSheetId()
    const now = new Date().toISOString()

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `Orders!N${match.rowIndex}:O${match.rowIndex}`,
      valueInputOption: "RAW",
      requestBody: {
        values: [[paymentStatus, orderStatus]],
      },
    })
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `Orders!R${match.rowIndex}`,
      valueInputOption: "RAW",
      requestBody: {
        values: [[now]],
      },
    })
    invalidateOrdersCache()
    return true
  } catch (err) {
    console.error("Failed to update order status by paymentId:", err)
    return false
  }
}

// ── Utilities ─────────────────────────────────────────────────────────────────
export function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}
