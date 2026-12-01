import { NextResponse } from "next/server"
import { z } from "zod"
import { getProductManagerSession } from "@/lib/pm-auth"
import { getBlogs, appendBlog } from "@/lib/sheets"
import { revalidatePath } from "next/cache"
import { stripEmoji } from "@/lib/sanitize"

const createBlogSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(300).transform(stripEmoji),
  content: z.string().trim().min(10, "Content must be at least 10 characters").max(50000),
  keywords: z.string().trim().max(500).optional().default(""),
  metaDescription: z.string().trim().max(500).optional().default(""),
  imageUrl: z.string().trim().max(1000).optional().default(""),
  imagePublicId: z.string().trim().max(500).optional().default(""),
  published: z.boolean().optional().default(false),
})

export async function GET() {
  const session = await getProductManagerSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    // Get ALL blogs (including drafts) for the management portal
    const blogs = await getBlogs(false)
    return NextResponse.json({ blogs })
  } catch (err: any) {
    console.error("[PM] GET /api/product-manager/blogs:", err)
    return NextResponse.json({ error: "Failed to fetch blogs" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const session = await getProductManagerSession()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await request.json().catch(() => ({}))
    const parsed = createBlogSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid blog data" },
        { status: 400 }
      )
    }

    const { title, content, keywords, metaDescription, imageUrl, imagePublicId, published } =
      parsed.data

    // Generate slug from title
    const slug = title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 100)

    const now = new Date().toISOString()

    const blog = await appendBlog({
      blogId: `blog_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title,
      content,
      keywords,
      metaDescription,
      imageUrl,
      imagePublicId,
      slug,
      published,
      publishDate: now.split("T")[0],
      createdAt: now,
      updatedAt: now,
    })

    revalidatePath("/")
    revalidatePath("/blog")
    revalidatePath(`/blog/${slug}`)
    revalidatePath("/api/blogs")
    revalidatePath("/secure-product-manager/blogs")

    return NextResponse.json({ success: true, blog }, { status: 201 })
  } catch (err: any) {
    console.error("[PM] POST /api/product-manager/blogs:", err)
    return NextResponse.json({ error: err.message || "Failed to create blog" }, { status: 500 })
  }
}
