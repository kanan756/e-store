"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import Image from "next/image"
import type { Blog } from "@/lib/sheets"

export default function BlogsClient() {
  const [blogs, setBlogs] = useState<Blog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Blog | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [toast, setToast] = useState("")

  useEffect(() => {
    fetchBlogs()
  }, [])

  async function fetchBlogs() {
    setLoading(true)
    setError("")
    try {
      const res = await fetch("/api/product-manager/blogs")
      const data = await res.json()
      if (res.ok) {
        setBlogs(data.blogs || [])
      } else {
        setError(data.error || "Failed to load blogs")
      }
    } catch {
      setError("Network error. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(""), 3500)
  }

  async function handleTogglePublish(blog: Blog) {
    if (!blog.blogId) return
    setTogglingId(blog.blogId)
    try {
      const res = await fetch(`/api/product-manager/blogs/${blog.blogId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !blog.published }),
      })
      const data = await res.json()
      if (res.ok) {
        setBlogs((prev) =>
          prev.map((b) =>
            b.blogId === blog.blogId ? { ...b, published: !blog.published } : b
          )
        )
        showToast(data.published ? "Blog published successfully!" : "Blog unpublished.")
      } else {
        showToast("Error: " + (data.error || "Failed to update status"))
      }
    } catch {
      showToast("Network error. Please try again.")
    } finally {
      setTogglingId(null)
    }
  }

  async function handleDelete(blog: Blog) {
    if (!blog.blogId) return
    setDeletingId(blog.blogId)
    setConfirmDelete(null)
    try {
      const res = await fetch(`/api/product-manager/blogs/${blog.blogId}`, {
        method: "DELETE",
      })
      const data = await res.json()
      if (res.ok) {
        setBlogs((prev) => prev.filter((b) => b.blogId !== blog.blogId))
        showToast("Blog deleted successfully.")
      } else {
        showToast("Error: " + (data.error || "Failed to delete blog"))
      }
    } catch {
      showToast("Network error. Please try again.")
    } finally {
      setDeletingId(null)
    }
  }

  const isValidImage = (url?: string) =>
    !!url && url !== "-" && (url.startsWith("http") || url.startsWith("/"))

  return (
    <div>
      {/* Toast */}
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
          marginBottom: 28,
        }}
      >
        <div>
          <h1 className="pm-page-title">Blog Management</h1>
          <p style={{ fontSize: 14, color: "#9CA3AF", marginTop: 4 }}>
            Manage blog posts. Published posts are visible to customers.
          </p>
        </div>
        <Link href="/secure-product-manager/blogs/add" className="pm-btn-primary">
          + Add Blog
        </Link>
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ textAlign: "center", padding: "60px 0", color: "#9CA3AF" }}>
          <div className="pm-spinner" />
          <p style={{ marginTop: 12 }}>Loading blogs…</p>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="pm-alert pm-alert-error">
          {error}{" "}
          <button onClick={fetchBlogs} className="pm-btn-secondary" style={{ marginLeft: 12 }}>
            Retry
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && blogs.length === 0 && (
        <div
          style={{
            textAlign: "center",
            padding: "80px 20px",
            background: "#1E2028",
            borderRadius: 16,
            border: "1px solid #2D3045",
          }}
        >
          <svg
            width="56"
            height="56"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#4B5563"
            strokeWidth="1.5"
            style={{ marginBottom: 16 }}
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
          <p style={{ fontSize: 18, color: "#9CA3AF", marginBottom: 16 }}>
            No blog posts yet.
          </p>
          <Link href="/secure-product-manager/blogs/add" className="pm-btn-primary">
            Create Your First Blog
          </Link>
        </div>
      )}

      {/* Blog table */}
      {!loading && !error && blogs.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table className="pm-table">
            <thead>
              <tr>
                <th>Image</th>
                <th>Title</th>
                <th>Created</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {blogs.map((blog) => (
                <tr key={blog.blogId || blog.slug}>
                  {/* Image */}
                  <td style={{ width: 80 }}>
                    <div
                      style={{
                        width: 68,
                        height: 48,
                        borderRadius: 8,
                        overflow: "hidden",
                        background: "#2D3045",
                        position: "relative",
                        flexShrink: 0,
                      }}
                    >
                      {isValidImage(blog.imageUrl) ? (
                        <Image
                          src={blog.imageUrl}
                          alt={blog.title}
                          fill
                          style={{ objectFit: "cover" }}
                          unoptimized
                        />
                      ) : (
                        <div
                          style={{
                            width: "100%",
                            height: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <svg
                            width="20"
                            height="20"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#4B5563"
                            strokeWidth="1.5"
                          >
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                            <polyline points="14 2 14 8 20 8" />
                          </svg>
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Title */}
                  <td>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "#F3F4F6" }}>
                      {blog.title}
                    </div>
                    {blog.metaDescription && (
                      <div
                        style={{
                          fontSize: 12,
                          color: "#6B7280",
                          marginTop: 4,
                          maxWidth: 320,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {blog.metaDescription}
                      </div>
                    )}
                  </td>

                  {/* Created date */}
                  <td>
                    <span style={{ fontSize: 13, color: "#9CA3AF" }}>
                      {blog.publishDate
                        ? new Date(blog.publishDate).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "—"}
                    </span>
                  </td>

                  {/* Status */}
                  <td>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 12px",
                        borderRadius: 20,
                        fontSize: 12,
                        fontWeight: 700,
                        background: blog.published ? "rgba(22,163,74,0.15)" : "rgba(107,114,128,0.15)",
                        color: blog.published ? "#4ade80" : "#9CA3AF",
                      }}
                    >
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background: blog.published ? "#4ade80" : "#6B7280",
                        }}
                      />
                      {blog.published ? "Published" : "Draft"}
                    </span>
                  </td>

                  {/* Actions */}
                  <td>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {/* Publish toggle */}
                      <button
                        onClick={() => handleTogglePublish(blog)}
                        disabled={togglingId === blog.blogId}
                        className={blog.published ? "pm-btn-secondary" : "pm-btn-primary"}
                        style={{ fontSize: 12, padding: "5px 12px", minWidth: 80 }}
                        title={blog.published ? "Unpublish" : "Publish"}
                      >
                        {togglingId === blog.blogId
                          ? "..."
                          : blog.published
                          ? "Unpublish"
                          : "Publish"}
                      </button>

                      {/* Edit */}
                      <Link
                        href={`/secure-product-manager/blogs/edit/${blog.blogId}`}
                        className="pm-btn-secondary"
                        style={{ fontSize: 12, padding: "5px 12px" }}
                      >
                        Edit
                      </Link>

                      {/* Delete */}
                      <button
                        onClick={() => setConfirmDelete(blog)}
                        disabled={deletingId === blog.blogId}
                        className="pm-btn-danger"
                        style={{ fontSize: 12, padding: "5px 12px" }}
                      >
                        {deletingId === blog.blogId ? "..." : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            style={{
              background: "#1E2028",
              border: "1px solid #2D3045",
              borderRadius: 16,
              padding: 32,
              maxWidth: 440,
              width: "100%",
            }}
          >
            <h3 style={{ fontSize: 18, fontWeight: 800, color: "#F3F4F6", marginBottom: 12 }}>
              Delete Blog?
            </h3>
            <p style={{ fontSize: 14, color: "#9CA3AF", marginBottom: 24 }}>
              Permanently delete <strong style={{ color: "#F3F4F6" }}>{confirmDelete.title}</strong>?
              The blog image will also be removed from media storage. This cannot be undone.
            </p>
            <div style={{ display: "flex", gap: 12 }}>
              <button
                onClick={() => handleDelete(confirmDelete)}
                className="pm-btn-danger"
                style={{ flex: 1 }}
              >
                Yes, Delete
              </button>
              <button
                onClick={() => setConfirmDelete(null)}
                className="pm-btn-secondary"
                style={{ flex: 1 }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
