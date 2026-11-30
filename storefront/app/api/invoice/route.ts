import { NextResponse } from "next/server";
import { generateInvoicePdf, InvoiceLineItem } from "@/lib/pdf";
import { verifyInvoiceToken } from "@/lib/invoice-token";

function parseProductString(product: string): Array<{ name: string; quantity: number }> {
  return product
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((segment) => {
      const m = segment.match(/^(.+)\s+x(\d+)$/i);
      return m
        ? { name: m[1].trim(), quantity: parseInt(m[2], 10) }
        : { name: segment, quantity: 1 };
    });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const paymentId = searchParams.get("paymentId");
  const token = searchParams.get("token") ?? "";

  if (!paymentId) {
    return NextResponse.json({ error: "Missing paymentId" }, { status: 400 });
  }

  if (!verifyInvoiceToken(paymentId, token)) {
    return NextResponse.json({ error: "Invalid or missing download token" }, { status: 403 });
  }

  try {
    const { getOrderByPaymentId, getProducts } = await import("@/lib/sheets");
    const [order, products] = await Promise.all([
      getOrderByPaymentId(paymentId),
      getProducts().catch(() => []),
    ]);

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const productMap = new Map(
      products.map((p) => [
        p.name.toLowerCase(),
        p.discountPrice != null && p.discountPrice > 0 && p.discountPrice < p.price
          ? p.discountPrice
          : p.price,
      ])
    );

    const orderId = order.orderId;
    const customerName = order.customerName || "Customer";
    const email = order.email || "";
    const productStr = order.product || "CLASPO Order";
    const amount = order.totalAmount || order.amount || 0;

    let items: InvoiceLineItem[] = [];

    // If order has JSON items stored, parse them directly
    if (order.items && order.items.startsWith("[")) {
      try {
        const parsedJson = JSON.parse(order.items);
        if (Array.isArray(parsedJson)) {
          items = parsedJson.map((i: any) => ({
            name: i.name || "Item",
            quantity: i.quantity || 1,
            unitPrice: i.effectivePrice || i.regularPrice || productMap.get((i.name || "").toLowerCase()) || 0,
          }));
        }
      } catch {}
    }

    if (items.length === 0) {
      const parsed = parseProductString(productStr);
      items = parsed.map((entry) => ({
        name: entry.name,
        quantity: entry.quantity,
        unitPrice: productMap.get(entry.name.toLowerCase()) ?? 0,
      }));
    }

    const pdfBuffer = await generateInvoicePdf({
      orderId,
      customerName,
      email,
      items,
      amount,
    });

    return new NextResponse(pdfBuffer as any, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Invoice_${orderId}.pdf"`,
      },
    });
  } catch (err) {
    console.error("Failed to generate invoice:", err);
    return NextResponse.json({ error: "Failed to generate invoice" }, { status: 500 });
  }
}
