"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { adminClient, kronerToOre } from "@/lib/admin/sanity";
import { priceFor } from "@/lib/colour-prices";
import { requireAdmin } from "@/lib/admin/session";
import { ORDER_STATUSES } from "@/lib/order-status";
import { refundVippsPayment, VippsError } from "@/lib/vipps";
import { ORDER_PREFIX, VIPPS_ORDER_DOC_ID, manualOrderDocId } from "@/lib/doc-ids";

/** The quick buttons in the order list's preview: change the status, nothing else. */
export async function setOrderStatus(formData: FormData) {
  await requireAdmin();
  const parsed = z.object({ id: z.string().startsWith(ORDER_PREFIX), status: z.enum(ORDER_STATUSES) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error("Invalid status change");
  await adminClient().patch(parsed.data.id).set({ status: parsed.data.status }).commit();
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${parsed.data.id}`);
}

const LINE_SLOTS = 6;

type Product = { _id: string; name?: string; priceOre?: number; sizing?: string; sizes?: { label?: string; priceOre?: number | null }[] | null };

/**
 * An order Ida adds herself: a PR gift, a sale at a market, a dress paid for by Vipps in person.
 * It sits in the same list as the shop's orders, counts the stock down (unless she says not to)
 * and is marked `manual` so it is never mistaken for a card payment. No email is sent.
 */
export async function createManualOrder(formData: FormData) {
  await requireAdmin();
  const text = (k: string, max: number) => String(formData.get(k) ?? "").trim().slice(0, max);
  const kind = formData.get("kind") === "sale" ? "sale" : "pr";
  const status = z.enum(ORDER_STATUSES).catch("delivered").parse(formData.get("status"));
  const name = text("name", 200);
  if (!name) redirect("/admin/orders/new?error=" + encodeURIComponent("Add the person's name."));

  const client = adminClient();
  const products = await client.fetch<Product[]>(`*[_type == "product" && !(_id in path("drafts.**"))]{ _id, "name": name[_key == "en"][0].value, priceOre, sizing, "sizes": sizes[]{ label, priceOre } }`);
  const byId = new Map(products.map((p) => [p._id, p]));

  const lines: { productId?: string; name: string; quantity: number; unitPriceOre: number; size?: string }[] = [];
  for (let i = 0; i < LINE_SLOTS; i++) {
    const id = text(`product_${i}`, 100);
    const custom = text(`custom_${i}`, 120);
    const p = id ? byId.get(id) : undefined;
    if (!p && !custom) continue;
    const quantity = Math.min(Math.max(parseInt(text(`qty_${i}`, 3), 10) || 1, 1), 99);
    const typed = kronerToOre(formData.get(`price_${i}`));
    const size = text(`size_${i}`, 20) || undefined;
    // A gift costs nothing unless she types a price; a sale defaults to the shop price, the size's own when it has one.
    const shopPrice = p ? priceFor({ priceOre: p.priceOre ?? 0, colors: [], sizing: p.sizing ?? undefined, sizes: (p.sizes ?? []).filter((z) => z?.label).map((z) => ({ label: z.label!, priceOre: z.priceOre })) }, null, size) : 0;
    const unitPriceOre = Math.max(0, typed ?? (kind === "pr" ? 0 : shopPrice));
    lines.push({ ...(p ? { productId: p._id } : {}), name: p?.name ?? custom, quantity, unitPriceOre, ...(size ? { size } : {}) });
  }
  if (!lines.length) redirect("/admin/orders/new?error=" + encodeURIComponent("Add at least one product."));

  const subtotalOre = lines.reduce((s, l) => s + l.unitPriceOre * l.quantity, 0);
  const shippingOre = Math.max(0, kronerToOre(formData.get("shipping")) ?? 0);
  const totalOre = subtotalOre + shippingOre;
  const day = text("orderedAt", 10);
  const orderedAt = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00`).toISOString() : new Date().toISOString();
  const ref = randomBytes(4).toString("hex").toUpperCase();
  const docId = manualOrderDocId(ref.toLowerCase());

  let tx = client.transaction().create({
    _id: docId,
    _type: "order",
    manual: kind,
    orderNumber: `FL-${ref}`,
    status,
    orderedAt,
    language: formData.get("language") === "en" ? "en" : "no",
    customer: { name, email: text("email", 200).toLowerCase(), phone: text("phone", 50), address: text("address", 500), note: text("note", 1000) },
    items: lines.map((l, i) => ({
      _key: `line-${i}`,
      _type: "orderItem",
      ...(l.productId ? { product: { _type: "reference", _ref: l.productId, _weak: true } } : {}),
      name: l.name,
      quantity: l.quantity,
      unitPriceOre: l.unitPriceOre,
      ...(l.size ? { size: l.size } : {}),
      measurements: [],
    })),
    subtotalOre,
    shippingOre,
    vatIncludedOre: Math.round((totalOre * 0.25) / 1.25),
    totalOre,
    currency: "nok",
    paymentProvider: kind === "pr" ? "none" : text("paidWith", 40) || "other",
    origin: { label: kind === "pr" ? "PR / gift" : "Added by hand" },
    internalNote: text("internalNote", 2000),
  });
  if (formData.get("stock") === "on") {
    for (const l of lines) {
      if (!l.productId) continue;
      if (l.size) tx = tx.patch(l.productId, (p) => p.dec({ [`sizes[label=="${l.size!.replace(/"/g, "")}"].stock`]: l.quantity }));
      else tx = tx.patch(l.productId, (p) => p.setIfMissing({ stock: 0 }).dec({ stock: l.quantity }));
    }
  }
  await tx.commit({ autoGenerateArrayKeys: false });
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/products");
  redirect(`/admin/orders/${docId}?saved=1`);
}

type StoredOrder = {
  orderNumber?: string;
  language?: string;
  demo?: boolean;
  customer?: { name?: string; email?: string; address?: string };
  items?: { name?: string; quantity?: number; unitPriceOre?: number; size?: string; colour?: string; measurements?: { label?: string; value?: string }[]; image?: string | null }[];
  subtotalOre?: number; shippingOre?: number; discountOre?: number; discountCode?: string; vatIncludedOre?: number; totalOre?: number;
};

/**
 * Sends the order confirmation (again): for an order whose email failed, or a customer who lost it.
 * Built from the stored order, so it says exactly what the original said.
 */
export async function resendConfirmation(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id.startsWith(ORDER_PREFIX)) throw new Error("Invalid order");
  const o = await adminClient().fetch<StoredOrder | null>(
    `*[_id == $id][0]{ orderNumber, language, demo, customer, subtotalOre, shippingOre, discountOre, discountCode, vatIncludedOre, totalOre, items[]{ name, quantity, unitPriceOre, size, colour, measurements, "image": coalesce(image, product->images[0].asset->url) } }`,
    { id },
  );
  // Declared with an explicit type, so the checker knows nothing runs after a call to it.
  const back: (q: string) => never = (q) => redirect(`/admin/orders/${id}?${q}`);
  if (!o || !o.orderNumber) back("error=" + encodeURIComponent("Order not found."));
  if (o.demo) back("error=" + encodeURIComponent("Test-mode orders have no real customer to email."));
  if (!o.customer?.email) back("error=" + encodeURIComponent("This order has no email address."));
  const { sendOrderConfirmation } = await import("@/lib/notify");
  try {
    const sent = await sendOrderConfirmation({
      orderNumber: o.orderNumber,
      language: o.language === "no" ? "no" : "en",
      customer: { name: o.customer.name ?? "", email: o.customer.email, address: o.customer.address ?? "" },
      lines: (o.items ?? []).map((it) => ({ name: it.name ?? "", quantity: it.quantity ?? 1, unitPriceOre: it.unitPriceOre ?? 0, ...(it.size ? { size: it.size } : {}), ...(it.colour ? { colour: it.colour } : {}), measurements: (it.measurements ?? []).map((m) => ({ label: m.label ?? "", value: m.value ?? "" })), ...(it.image ? { image: it.image } : {}) })),
      totals: { subtotalOre: o.subtotalOre ?? 0, shippingOre: o.shippingOre ?? 0, discountOre: o.discountOre ?? 0, ...(o.discountCode ? { discountCode: o.discountCode } : {}), vatIncludedOre: o.vatIncludedOre ?? 0, totalOre: o.totalOre ?? 0 },
    });
    if (!sent) back("error=" + encodeURIComponent("Email isn't connected — see Setup."));
    await adminClient().patch(id).set({ confirmationSentAt: new Date().toISOString() }).commit();
  } catch (err) {
    back("error=" + encodeURIComponent(err instanceof Error ? err.message : "Sending failed"));
  }
  revalidatePath(`/admin/orders/${id}`);
  back("confirmed=1");
}

/**
 * Full refund of a Vipps order, from its page. Money moves here, so: the admin check, the id
 * shape, the "sure" tick, and an idempotency key fixed per order so a double click can't refund
 * twice. Vipps itself refuses once the captured amount is back with the customer.
 */
export async function refundVippsOrder(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!VIPPS_ORDER_DOC_ID.test(id)) throw new Error("Invalid order");
  const back: (q: string) => never = (q) => redirect(`/admin/orders/${id}?${q}`);
  if (formData.get("sure") !== "on") back("error=" + encodeURIComponent("Tick the box to confirm the refund."));
  const o = await adminClient().fetch<{ vippsReference?: string; totalOre?: number; status?: string } | null>(`*[_id == $id][0]{ vippsReference, totalOre, status }`, { id });
  if (!o?.vippsReference || !o.totalOre) back("error=" + encodeURIComponent("This order has no Vipps payment to refund."));
  if (o.status === "refunded") back("error=" + encodeURIComponent("This order is already refunded."));
  try {
    const aggregate = await refundVippsPayment(o.vippsReference, o.totalOre, `refund-${o.vippsReference}-full`);
    if (aggregate.refundedAmount.value < o.totalOre) back("error=" + encodeURIComponent(`Vipps confirmed only ${aggregate.refundedAmount.value / 100} kr of the refund. Check the Vipps portal.`));
  } catch (err) {
    back("error=" + encodeURIComponent(err instanceof VippsError ? `Vipps refused the refund (${err.status}). ${err.body.slice(0, 200)}` : err instanceof Error ? err.message : "Vipps refused the refund"));
  }
  await adminClient().patch(id).set({ status: "refunded" }).commit();
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  back("refunded=1");
}


/** The customer's name, phone and address typed in by hand: for an order that came without them, or an address that changed. */
export async function saveCustomerDetails(formData: FormData) {
  await requireAdmin();
  const parsed = z
    .object({ id: z.string().startsWith(ORDER_PREFIX), name: z.string().trim().max(200), phone: z.string().trim().max(60), address: z.string().max(1000) })
    .safeParse({ id: formData.get("id"), name: formData.get("name") ?? "", phone: formData.get("phone") ?? "", address: formData.get("address") ?? "" });
  if (!parsed.success) throw new Error("Invalid customer details");
  const { id, name, phone } = parsed.data;
  // One line per part in the box; the order keeps them as it always has, joined with commas.
  const address = parsed.data.address.split(/\r?\n/).map((l) => l.trim().replace(/,+$/, "")).filter(Boolean).join(", ").slice(0, 500);
  await adminClient().patch(id).setIfMissing({ customer: {} }).set({ "customer.name": name, "customer.phone": phone, "customer.address": address }).commit();
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}?saved=1`);
}
