"use server";

import { revalidatePath } from "next/cache";
import { forgetComingSoon } from "@/lib/gate";
import { redirect } from "next/navigation";
import { z } from "zod";
import { readLocalizedBlocks, readLocalizedString, withoutStaleNorwegian } from "@/lib/admin/localized";
import { colourPriceOre } from "@/lib/colour-prices";
import { gramsFrom } from "@/lib/shipping-rates";
import { isTailoredWord, SIZE_LABEL, splitSizes } from "@/lib/admin/size-labels";
import { cleanRich, plainOf } from "@/lib/rich-text";
import { adminClient, kronerToOre } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { type ImageValue, readFit, readImageField, readVideoField, uploadImage, uploadVideo } from "@/lib/admin/media";
import { careTextToKeep, cleanCareIcon, MAX_CARE_ROWS } from "@/lib/care";
import { frontRows } from "@/lib/front-products";
import { cleanCarrier, DEFAULT_CARRIER } from "@/lib/carriers";
import { chosenCategories, cleanTags, parseCategories } from "@/lib/categories";
import { FONT_CHOICES } from "@/lib/brand-shared";
import { ORDER_STATUSES } from "@/lib/order-status";
import { EMAIL_SETTINGS_ID, siteDomain } from "@/lib/email-settings";
import { isEmail, SCENARIO_KEYS, type NotifyScenario } from "@/lib/email-shared";
import { NOBODY_SUBSCRIBER_ID, ORDER_PREFIX, newPrivateDocId } from "@/lib/doc-ids";

/*
 * Every action starts with requireAdmin(). Server actions are reachable by anyone who can POST to
 * the site, so the page being behind a login proves nothing about the action.
 */


export async function saveOrder(formData: FormData) {
  await requireAdmin();
  const parsed = z
    .object({
      id: z.string().startsWith(ORDER_PREFIX),
      status: z.enum(ORDER_STATUSES),
      trackingNumber: z.string().trim().max(100),
      internalNote: z.string().trim().max(2000),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error("Invalid order update");
  const { id, ...fields } = parsed.data;

  await adminClient().patch(id).set(fields).commit();
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}?saved=1`);
}

/**
 * The "Send" button on an order: saves the tracking number, marks the order shipped and emails the
 * customer. Can be pressed again (a corrected number, a lost email); each send is stamped.
 */
export async function sendShippingEmail(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id.startsWith(ORDER_PREFIX)) throw new Error("Invalid order");
  const trackingNumber = String(formData.get("trackingNumber") ?? "").trim().slice(0, 100);
  // Who carries it: the email's button and the customer's own order page follow this.
  const carrier = cleanCarrier(formData.get("carrier"));
  const order = await adminClient().fetch<{ orderNumber?: string; language?: string; demo?: boolean; customer?: { email?: string; name?: string } } | null>(`*[_id == $id][0]{ orderNumber, language, demo, customer }`, { id });
  if (!order) throw new Error("Order not found");
  if (order.demo) {
    // Test-mode order: behave as if sent, without emailing a made-up address.
    await adminClient().patch(id).set({ trackingNumber, carrier, status: "shipped", shippingEmailSentAt: new Date().toISOString() }).commit();
    revalidatePath(`/admin/orders/${id}`);
    redirect(`/admin/orders/${id}?sent=1`);
  }

  const { emailConfigured, sendShippingNotification } = await import("@/lib/notify");
  if (!emailConfigured()) redirect(`/admin/orders/${id}?error=${encodeURIComponent("Email isn't connected yet — see Setup.")}`);
  if (!order.customer?.email) redirect(`/admin/orders/${id}?error=${encodeURIComponent("This order has no customer email.")}`);

  await adminClient().patch(id).set({ trackingNumber, carrier, status: "shipped" }).commit();
  try {
    await sendShippingNotification({
      orderNumber: order.orderNumber ?? id,
      email: order.customer.email,
      name: order.customer.name,
      language: order.language === "no" ? "no" : "en",
      trackingNumber,
      carrier,
    });
  } catch (err) {
    console.error("[admin] shipping email failed", err);
    const { notice } = await import("@/lib/notices");
    await notice({ kind: "error", source: "email", title: `Shipping email for ${order.orderNumber ?? id} failed`, detail: err instanceof Error ? err.message : String(err), href: `/admin/orders/${id}` });
    redirect(`/admin/orders/${id}?error=${encodeURIComponent("The email could not be sent. The order is marked shipped; try again in a moment.")}`);
  }
  await adminClient().patch(id).set({ shippingEmailSentAt: new Date().toISOString() }).commit();
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}?sent=1`);
}


/**
 * Something about the product as typed that can't be saved, said in words for the editor to show.
 * The form's own checks catch most of these before anything is sent; these are the backstop.
 */
class ProductInputError extends Error {}

export async function saveProduct(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  let docId: string;
  try {
    docId = await writeProduct(formData, id);
  } catch (err) {
    // A mistake in the form goes back to the editor as a sentence; anything else is a real fault and stays one.
    if (!(err instanceof ProductInputError)) throw err;
    redirect(`${id ? `/admin/products/${id}` : "/admin/products/new"}?error=${encodeURIComponent(err.message)}`);
  }
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  revalidatePath(`/admin/products/${docId}`);
  redirect(`/admin/products/${docId}?saved=1`);
}

async function writeProduct(formData: FormData, id: string): Promise<string> {
  const client = adminClient();
  const fail = (message: string): never => {
    throw new ProductInputError(`${message} Nothing was saved.`);
  };
  const name = readLocalizedString(formData, "name");
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
  // Every category ticked; a form from before there were several sends the one it has.
  const ticked = [...formData.getAll("categories").map(String), String(formData.get("category") ?? "")].filter(Boolean);
  const priceOre = kronerToOre(formData.get("price"));
  const compareAtPriceOre = kronerToOre(formData.get("compareAtPrice"));
  const trackStock = formData.get("trackStock") !== "off";
  const sizingRaw = String(formData.get("sizing") ?? "measurements");
  // "Both" is stored as sized with tailoring on.
  const tailored = sizingRaw === "both";
  const sizing = sizingRaw === "sizes" || tailored ? "sizes" : sizingRaw === "none" ? "none" : "measurements";
  // The stock number only matters when stock is counted and there are no sizes; a field that wasn't shown isn't sent.
  const stockRaw = formData.get("stock");
  const stock = stockRaw === null || String(stockRaw).trim() === "" ? 0 : Number(stockRaw);
  // Tailored: the owner types what it costs made to measure; stored as what that adds to the price,
  // so a colour with its own price costs the same amount more. A form from before sends the extra.
  const tailoredTyped = formData.get("tailoredPrice");
  const tailoredPriceOre = tailoredTyped === null ? undefined : kronerToOre(tailoredTyped);
  const tailoredExtraOre = !tailored ? 0 : tailoredTyped === null ? (kronerToOre(formData.get("tailoredExtra")) ?? 0) : tailoredPriceOre === undefined ? 0 : tailoredPriceOre - (priceOre ?? 0);
  // Digital (a pattern sent as a file): nothing to weigh and nothing to ship.
  const digital = formData.get("digital") === "on";
  // Packed, in grams, for shipping priced by weight; empty, or 0, is "not set". A digital product has none.
  const weightTyped = digital ? "" : String(formData.get("weight") ?? "").trim();
  const weightGrams = /^0+\s*g?$/i.test(weightTyped) ? null : gramsFrom(weightTyped);

  if (!name.some((v) => v._key === "en")) fail("An English name is needed.");
  if (!slug) fail("A web address is needed.");
  // One of the shop's categories as they are now (Dashboard → Categories).
  const categories = parseCategories(await client.fetch<unknown>(`*[_id == "siteSettings"][0].categories`));
  const chosen = chosenCategories(ticked, categories);
  if (!chosen.length) fail("Tick at least one category.");
  if (priceOre === undefined || priceOre < 0) fail("A price is needed, in kroner, e.g. 890.");
  if (!Number.isInteger(stock) || stock < 0) fail("Stock must be a whole number, 0 or more.");
  if (tailored && tailoredTyped !== null && String(tailoredTyped).trim() && tailoredPriceOre === undefined) fail(`The tailored price "${String(tailoredTyped).trim()}" is not an amount. Write it in kroner, e.g. 2490.`);
  if (tailoredExtraOre < 0) fail(tailoredTyped === null ? "The extra for Tailored can't be negative." : `The tailored price can't be lower than the price (${((priceOre ?? 0) / 100).toLocaleString("nb-NO")} kr). Leave it empty for the same price.`);
  if (weightGrams === undefined) fail(`The weight should be in whole grams, e.g. 450 (not "${weightTyped}").`);
  if (compareAtPriceOre !== undefined && compareAtPriceOre <= priceOre!) fail("The previous price should be higher than the price.");
  const clash = await client.fetch<string | null>(`*[_type == "product" && slug.current == $slug && !(_id in [$id, "drafts." + $id])][0]._id`, { slug, id: id || "-" });
  if (clash) fail(`Another product already uses the web address "${slug}". Choose another.`);

  // The editor writes a product once and keeps its Norwegian boxes out of sight unless asked for.
  // Then a Norwegian text from before is let go when the English it translated changes.
  const quietNorwegian = formData.get("showNorwegian") !== "on";
  type Stored = { _key: string; value?: unknown }[];
  const before = id && quietNorwegian ? await client.fetch<{ description?: Stored; careRows?: { _key: string; text?: Stored }[]; specs?: { _key: string; label?: Stored; value?: Stored }[]; colors?: { _key: string; name?: Stored }[] } | null>(`*[_id == $id][0]{ description, "careRows": careRows[]{ _key, text }, "specs": specs[]{ _key, label, value }, "colors": colors[]{ _key, name } }`, { id }) : null;
  const fresh = <T extends { _key: string; value?: unknown }>(next: T[], stored: Stored | undefined): T[] => (before ? withoutStaleNorwegian(next, stored) : next);

  // The description comes formatted from the editor (lib/rich-text.ts); the plain text is made from
  // it here, so search, summaries and translations always read the same words. A form without the
  // editor (an old page still open) sends the plain text, which is kept as it is.
  const posted = (lang: "en" | "no") => {
    const raw = formData.get(`descriptionRich.${lang}`);
    if (typeof raw !== "string") return null;
    if (raw.length > 400_000) fail("The description is too long to save. Shorten it a little.");
    try {
      return cleanRich(JSON.parse(raw));
    } catch {
      return fail("The description could not be read. Reload the page and try again; copy the text first so it is not lost.");
    }
  };
  const richByLang = { en: posted("en"), no: posted("no") };
  const plainEntries = readLocalizedString(formData, "description", "text").filter((v) => richByLang[v._key as "en" | "no"] === null);
  for (const lang of ["en", "no"] as const) {
    const rich = richByLang[lang];
    const plain = rich ? plainOf(rich) : "";
    if (plain) plainEntries.push({ _key: lang, _type: "internationalizedArrayTextValue", value: plain });
  }
  plainEntries.sort((a, b) => (a._key === "en" ? -1 : b._key === "en" ? 1 : 0));
  const plainDescription = fresh(plainEntries, before?.description);
  // A Norwegian text let go because its English changed takes its formatting with it.
  const richEntries = (["en", "no"] as const).flatMap((lang) => {
    const rich = richByLang[lang];
    return rich?.length && plainDescription.some((d) => d._key === lang) ? [{ _key: lang, _type: "internationalizedArrayProductTextValue", value: rich }] : [];
  });
  const description = { description: plainDescription, descriptionRich: richEntries };

  // The care lines, in the order shown: a symbol each, and the text where it says something else
  // than the symbol's standard words (lib/care.ts). No lines is a choice too: the row is left out.
  let careRows: { _key: string; _type: "careRow"; icon: string; text: ReturnType<typeof readLocalizedString> }[] | null = null;
  if (formData.get("careSet") === "1") {
    careRows = [];
    for (let i = 0; i < Math.min(Number(formData.get("careCount")) || 0, MAX_CARE_ROWS); i++) {
      const icon = cleanCareIcon(formData.get(`careIcon_${i}`));
      const key = String(formData.get(`careKey_${i}`) ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
      const written = fresh(readLocalizedString(formData, `careText_${i}`), before?.careRows?.find((r) => r._key === key)?.text);
      const keep = careTextToKeep(icon, written.find((v) => v._key === "en")?.value, written.find((v) => v._key === "no")?.value);
      if (!keep) continue;
      const text = (["en", "no"] as const).flatMap((lang) => (keep[lang] ? [{ _key: lang, _type: "internationalizedArrayStringValue" as const, value: keep[lang] }] : []));
      careRows.push({ _key: key || `c${Date.now().toString(36)}${i}`, _type: "careRow", icon, text });
    }
  }

  const fields = {
    name,
    slug: { _type: "slug", current: slug },
    // All of them, and the first on its own for anything that only wants the main one.
    categories: chosen,
    category: chosen[0],
    tags: cleanTags(formData.getAll("tags").map(String)),
    ...description,
    priceOre,
    compareAtPriceOre: compareAtPriceOre ?? null,
    stock,
    sizing,
    tailored,
    tailoredExtraOre,
    trackStock,
    weightGrams: weightGrams ?? null,
    digital,
    vintage: formData.get("vintage") === "on",
    vintageLayout: formData.get("vintageLayout") === "plain" ? "plain" : "card",
    visible: formData.get("visible") === "on",
    // The care lines (see below). A form from before the Care card existed (an old page still
    // open) says nothing about them and changes nothing.
    ...(careRows ? { careRows } : {}),
  };

  // Sizes, one per row in the order shown. Several typed in one box ("xs, s, m") become one each, and
  // Tailored typed as a size is left out: it is the tick above. A size twice is kept once.
  const sizes: { _key: string; _type: "size"; label: string; stock: number; priceOre?: number }[] = [];
  for (let i = 0; i < Math.min(Number(formData.get("sizeCount")) || 0, 60); i++) {
    if (formData.get(`sizeRemove_${i}`) === "on") continue;
    const labels = splitSizes(String(formData.get(`sizeLabel_${i}`) ?? "")).filter((l) => !isTailoredWord(l));
    const sizeStockRaw = formData.get(`sizeStock_${i}`);
    const sizeStock = sizeStockRaw === null || String(sizeStockRaw).trim() === "" ? 0 : Number(sizeStockRaw);
    // Its own price, when it costs something else than the product; empty, or the product's price, is none.
    const sizePriceTyped = String(formData.get(`sizePrice_${i}`) ?? "").trim();
    // Kroner with at most two decimals ("450", "1 250", "450,50"); "1.250" is not taken for 1,25 kr.
    const sizePriceOre = sizePriceTyped && /^\d+([.,]\d{1,2})?$/.test(sizePriceTyped.replace(/\s/g, "")) ? kronerToOre(sizePriceTyped) : undefined;
    labels.forEach((label, j) => {
      if (sizePriceTyped && (sizePriceOre === undefined || sizePriceOre <= 0)) fail(`The price for size ${label} should be an amount in kroner, e.g. 450 (not "${sizePriceTyped}"). Leave it empty for the product's price.`);
      if (!SIZE_LABEL.test(label)) fail(`Size "${label}" may only use letters, numbers, space, . / - (up to 20).`);
      if (!Number.isInteger(sizeStock) || sizeStock < 0) fail(`Stock for size ${label} must be a whole number, 0 or more.`);
      if (sizes.some((z) => z.label.toLowerCase() === label.toLowerCase())) return;
      const key = j === 0 ? String(formData.get(`sizeKey_${i}`) ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) : "";
      sizes.push({ _key: key || `z${Date.now().toString(36)}${i}${j}`, _type: "size", label, stock: sizeStock, ...(sizePriceOre !== undefined && sizePriceOre !== priceOre ? { priceOre: sizePriceOre } : {}) });
    });
  }
  if (sizing === "sizes" && sizes.length === 0) fail("Add at least one size, or choose another way of sizing.");

  // Photos: each existing one is a media-editor field (`image_<key>`: kept, replaced, placed, named or removed), then any new uploads.
  const images: ImageValue[] = [];
  for (const key of formData.getAll("imageKey").map(String)) {
    const value = await readImageField(formData, `image_${key}`);
    if (value) images.push({ _key: key, ...value });
  }
  // Photos added in the editor were uploaded when they were chosen (see product-photos.tsx); what
  // arrives here is each one's key and the id of the stored file. The key is the editor's, so that a
  // colour can already point at a photo that was only just added.
  const newKeys = formData.getAll("newImageKey").map(String);
  formData.getAll("newImageRef").map(String).forEach((ref, i) => {
    const key = newKeys[i] ?? "";
    if (!/^image-[a-f0-9]{40}-\d+x\d+-[a-z0-9]+$/.test(ref) || !/^[a-z0-9]{6,32}$/.test(key) || images.some((img) => img._key === key)) return;
    images.push({ _key: key, _type: "localizedImage", asset: { _type: "reference", _ref: ref } });
  });
  for (const file of formData.getAll("newImages")) {
    if (!(file instanceof File) || file.size === 0) continue;
    const assetId = await uploadImage(file);
    images.push({ _key: assetId.slice(-8), _type: "localizedImage", asset: { _type: "reference", _ref: assetId } });
  }

  // Colours and detail rows come as numbered slots (see ProductForm); empty or ticked-off slots are dropped.
  // A colour's photos are the product's own photos, picked by key (colorPhotos_i, main first); the main
  // one is copied into the colour, placement and name included, for the swatch hover on product cards.
  // A colour with none picked keeps a photo of its own from before, if it had one.
  const colourPhotos = (i: number) =>
    String(formData.get(`colorPhotos_${i}`) ?? "")
      .split(",")
      .map((k) => k.trim())
      .filter((k, at, all) => k && all.indexOf(k) === at && images.some((img) => img._key === k));
  const colourImage = async (keys: string[], i: number) => {
    const main = images.find((img) => img._key === keys[0]);
    if (main) {
      const { _key, ...rest } = main;
      void _key;
      return { ...rest, _type: "localizedImage" as const };
    }
    return readImageField(formData, `colorImage_${i}`);
  };
  const colors = [];
  for (let i = 0; i < (Number(formData.get("colorCount")) || 0); i++) {
    if (formData.get(`colorRemove_${i}`) === "on") continue;
    const colourKey = String(formData.get(`colorKey_${i}`) ?? "");
    const name = fresh(readLocalizedString(formData, `colorName_${i}`), before?.colors?.find((c) => c._key === colourKey)?.name);
    const hex = String(formData.get(`colorHex_${i}`) ?? "").trim().toLowerCase();
    if (!name.some((v) => v._key === "en" && v.value)) continue;
    if (!/^#([0-9a-f]{3}){1,2}$/.test(hex)) fail(`The colour "${name.find((v) => v._key === "en")?.value}" needs its colour dot: pick a photo for it, or tap the dot.`);
    const photoKeys = colourPhotos(i);
    // Its own price, when it costs something else than the piece; empty (or 0) is the product's price.
    const typedPrice = String(formData.get(`colorPrice_${i}`) ?? "").trim();
    const ownPriceOre = kronerToOre(typedPrice);
    if (typedPrice && (ownPriceOre === undefined || ownPriceOre < 0 || !Number.isInteger(ownPriceOre))) fail(`The price for the colour "${name.find((v) => v._key === "en")?.value}" should be in kroner, e.g. 2890, or empty to use the product's price.`);
    colors.push({
      _key: colourKey || `c${Date.now().toString(36)}${i}`,
      _type: "color",
      name,
      hex,
      ...(colourPriceOre(ownPriceOre) !== undefined ? { priceOre: colourPriceOre(ownPriceOre) } : {}),
      photoKeys,
      image: await colourImage(photoKeys, i),
    });
  }
  const specs = [];
  for (let i = 0; i < (Number(formData.get("specCount")) || 0); i++) {
    if (formData.get(`specRemove_${i}`) === "on") continue;
    const specKey = String(formData.get(`specKey_${i}`) ?? "");
    const stored = before?.specs?.find((s) => s._key === specKey);
    const label = fresh(readLocalizedString(formData, `specLabel_${i}`), stored?.label);
    if (!label.some((v) => v._key === "en" && v.value)) continue;
    specs.push({
      _key: specKey || `s${Date.now().toString(36)}${i}`,
      _type: "spec",
      label,
      // One line: the shop shows a value on a line of its own.
      value: fresh(readLocalizedString(formData, `specValue_${i}`).map((v) => ({ ...v, value: (v.value ?? "").replace(/\s*[\r\n]+\s*/g, " ") })), stored?.value),
      emphasis: formData.get(`specEmphasis_${i}`) === "on",
      expandable: formData.get(`specExpandable_${i}`) === "on",
      hideOnMobile: formData.get(`specHideOnMobile_${i}`) === "on",
    });
  }

  if (id) {
    await client.patch(id).set({ ...fields, images, colors, specs, sizes }).commit();
    return id;
  }
  const created = await client.create({ _type: "product", ...fields, images, colors, specs, sizes });
  return created._id;
}

export async function deleteProduct(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id || id.startsWith("drafts.")) return;
  const client = adminClient();
  const back = backToProducts(formData);
  const refuse = (message: string): never => redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
  // A product only. The orders it was in keep their own copy of its name, price and photo.
  const product = await client.fetch<{ _type: string; image?: string | null } | null>(`*[_id == $id][0]{ _type, "image": images[0].asset->url }`, { id });
  if (product?._type !== "product") return redirect(back);
  // An order's line points at the product it sold. Orders recorded before 2026-12-01 point at it
  // firmly, and Sanity will not delete a document something points at firmly, so a product that had
  // ever been bought could not be deleted. Those pointers are loosened first (the line keeps its name,
  // price and photo either way); anything other than an order pointing at it is said, not touched.
  // Drafts and versions too (a draft order holds its pointers as firmly as a published one).
  const pointing = await client.fetch<{ _id: string; _type: string; items?: { _key?: string; image?: string | null; product?: { _ref?: string; _weak?: boolean } }[] }[]>(`*[references($id)]{ _id, _type, items[]{ _key, image, product } }`, { id }, { perspective: "raw" });
  // Orders that point at it loosely already (recorded since 2026-12-01) are found the same way:
  // references() matches weak pointers too, so each line of theirs gets the photo below as well.
  const others = pointing.filter((d) => d._type !== "order");
  if (others.length) refuse(`This product is still used by ${others.length === 1 ? `a ${others[0]._type}` : `${others.length} other documents`} (${others.slice(0, 3).map((d) => d._id).join(", ")}). Nothing was deleted.`);
  try {
    let tx = client.transaction();
    for (const order of pointing) {
      const lines = (order.items ?? []).filter((l) => l._key && l.product?._ref === id);
      // Each line: a loose pointer, and the product's photo kept on the line itself, since a pointer
      // to a deleted product shows nothing.
      const set: Record<string, unknown> = {};
      for (const l of lines) {
        if (!l.product?._weak) set[`items[_key=="${l._key}"].product._weak`] = true;
        if (!l.image && product.image) set[`items[_key=="${l._key}"].image`] = product.image;
      }
      if (Object.keys(set).length) tx = tx.patch(order._id, (p) => p.set(set));
    }
    await tx.delete(id).delete(`drafts.${id}`).commit();
  } catch (err) {
    console.error("[deleteProduct]", id, err);
    refuse("The product could not be deleted just now. Nothing was changed; try again in a moment.");
  }
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  redirect(back);
}

/** Show a product in the shop, or hide it, straight from the products list. */
export async function setProductVisible(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const back = backToProducts(formData);
  const show = String(formData.get("_do") ?? "") === "show";
  if (id && !id.startsWith("drafts.") && (await adminClient().fetch<string | null>(`*[_id == $id][0]._type`, { id })) === "product") {
    await adminClient().patch(id).set({ visible: show }).commit();
  }
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  redirect(`${back}${back.includes("?") ? "&" : "?"}saved=1`);
}

/** Where a button on the products list goes back to: the list as it was (its filters), never anywhere else. */
function backToProducts(formData: FormData): string {
  const back = String(formData.get("back") ?? "");
  return /^\/admin\/products(\?[^\s]*)?$/.test(back) ? back : "/admin/products";
}

/**
 * A copy of a product to make a new one from, as in the owner's old shop: everything the same
 * (photos, colours, sizes, texts, prices) except a name ending in "(copy)", a web address of its own,
 * no GIF, and hidden from the shop until it is made visible. The copy opens for editing.
 */
export async function duplicateProduct(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const client = adminClient();
  const source = id && !id.startsWith("drafts.") ? await client.fetch<Record<string, unknown> | null>(`*[_id == $id && _type == "product"][0]`, { id }) : null;
  if (!source) redirect(`${backToProducts(formData)}${backToProducts(formData).includes("?") ? "&" : "?"}error=${encodeURIComponent("That product is no longer there. Nothing was copied.")}`);
  // Everything but what Sanity keeps per document, and the GIF, which is made from the copy's own photos later.
  const fields = Object.fromEntries(Object.entries(source!).filter(([k]) => !["_id", "_rev", "_createdAt", "_updatedAt", "gif"].includes(k)));
  const names = Array.isArray(fields.name) ? (fields.name as { _key?: string; value?: string }[]) : [];
  const name = names.map((n) => (n.value ? { ...n, value: `${n.value} (copy)`.slice(0, 200) } : n));
  // A web address no other product has: the original's with -copy, then -copy-2, -copy-3…
  const base = `${(fields.slug as { current?: string } | undefined)?.current || "product"}`.replace(/-copy(-\d+)?$/, "").slice(0, 80);
  const taken = new Set(await client.fetch<string[]>(`*[_type == "product" && string::startsWith(slug.current, $base)].slug.current`, { base }));
  let slug = `${base}-copy`;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-copy-${n}`;
  const created = await client.create({ ...fields, _type: "product", name, slug: { _type: "slug", current: slug }, visible: false });
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  redirect(`/admin/products/${created._id}?copied=1`);
}

export async function saveSettings(formData: FormData) {
  await requireAdmin();
  const gaMeasurementId = String(formData.get("gaMeasurementId") ?? "").trim().toUpperCase() || null;
  if (gaMeasurementId && !/^G-[A-Z0-9]{4,16}$/.test(gaMeasurementId)) redirect("/admin/settings?error=" + encodeURIComponent("The Google Analytics ID should look like G-AB12CD34EF. Nothing was saved."));
  const gaPropertyId = String(formData.get("gaPropertyId") ?? "").replace(/\s/g, "") || null;
  if (gaPropertyId && !/^\d{6,12}$/.test(gaPropertyId)) redirect("/admin/settings?error=" + encodeURIComponent("The Analytics property ID is digits only, e.g. 561377221. Nothing was saved."));
  const [signUpImage, footerImage] = await Promise.all([readImageField(formData, "signUpImage"), readImageField(formData, "footerImage")]);

  // Emails: the sender must be at the verified domain, or Resend refuses every mail the shop sends.
  const field = (k: string) => String(formData.get(k) ?? "").trim();
  const fail = (msg: string) => redirect("/admin/settings?error=" + encodeURIComponent(msg));
  const fromAddress = field("fromAddress").toLowerCase();
  if (fromAddress && (!isEmail(fromAddress) || !fromAddress.endsWith(`@${siteDomain()}`))) fail(`The sender address has to end with @${siteDomain()}, the domain verified for sending. Nothing was saved.`);
  const replyTo = field("replyTo").toLowerCase();
  if (replyTo && !isEmail(replyTo)) fail("The reply-to address doesn't look like an email address. Nothing was saved.");
  const notifyTo = field("notifyTo").split(/[,\s]+/).map((x) => x.toLowerCase()).filter(Boolean);
  if (notifyTo.some((x) => !isEmail(x))) fail("One of the notification addresses doesn't look like an email address. Nothing was saved.");
  const email = {
    fromName: field("fromName") || null,
    fromAddress: fromAddress || null,
    replyTo: replyTo || null,
    notifyTo: notifyTo.join(", ") || null,
    notifyOn: formData.getAll("notifyOn").map(String).filter((k): k is NotifyScenario => SCENARIO_KEYS.includes(k as NotifyScenario)),
  };

  const measurementFields: Record<string, unknown>[] = [];
  for (let i = 0; i < (Number(formData.get("measureCount")) || 0); i++) {
    if (formData.get(`measureRemove_${i}`) === "on") continue;
    const label = readLocalizedString(formData, `measureLabel_${i}`);
    if (!label.some((v) => v._key === "en" && v.value)) continue;
    measurementFields.push({ _key: String(formData.get(`measureKey_${i}`) ?? "") || `mf${Date.now().toString(36)}${i}`, _type: "measurementField", label, hint: readLocalizedString(formData, `measureHint_${i}`) });
  }
  const num = (name: string, min: number, max: number) => {
    const n = Number(String(formData.get(name) ?? "").replace(",", "."));
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const hex = (name: string) => {
    const v = String(formData.get(name) ?? "").trim().toLowerCase();
    return /^#([0-9a-f]{3}){1,2}$/.test(v) ? v : null;
  };
  const fontChoice = (name: string) => {
    const v = String(formData.get(name) ?? "").trim();
    return FONT_CHOICES.includes(v) ? v : null;
  };
  const logo = await readImageField(formData, "brandLogo", "image");
  const brand = {
    logo,
    headingFont: fontChoice("headingFont"),
    bodyFont: fontChoice("bodyFont"),
    headingSizeDesktop: num("headingSizeDesktop", 16, 160),
    headingSizeMobile: num("headingSizeMobile", 12, 80),
    bannerSize: num("bannerSize", 16, 200),
    paragraphSize: num("paragraphSize", 10, 24),
    backgroundColor: hex("backgroundColor"),
    textColor: hex("textColor"),
    photoBackground: hex("photoBackground"),
    vintageBackground: hex("vintageBackground"),
    vintagePhotoBackground: hex("vintagePhotoBackground"),
    // Nothing stored is the standard: product photos edge to edge in their cards. "framed" puts the space back round them.
    photoFit: formData.get("photoFit") === "framed" ? "framed" : null,
  };
  await adminClient()
    .createIfNotExists({ _id: "siteSettings", _type: "siteSettings" })
    .then(() =>
      adminClient()
        .patch("siteSettings")
        .set({
          siteName: String(formData.get("siteName") ?? "Flöra").trim(),
          gaMeasurementId,
          gaPropertyId,
          announcement: readLocalizedString(formData, "announcement"),
          signUpTitle: readLocalizedString(formData, "signUpTitle"),
          signUpText: readLocalizedString(formData, "signUpText", "text"),
          signUpButton: readLocalizedString(formData, "signUpButton"),
          signUpDoneTitle: readLocalizedString(formData, "signUpDoneTitle"),
          signUpDoneText: readLocalizedString(formData, "signUpDoneText", "text"),
          footerText: readLocalizedString(formData, "footerText", "text"),
          instagram: String(formData.get("instagram") ?? "").trim() || null,
          contactEmail: String(formData.get("contactEmail") ?? "").trim() || null,
          signUpImage,
          footerImage,
          measurementFields,
          sizeGuide: readLocalizedString(formData, "sizeGuide", "text"),
          // Shipping has a page of its own (Dashboard → Shipping, shipping/actions.ts); this form leaves it alone.
          // Field by field, so the icon page's own brand fields (favicon, tabIcon…) are left alone.
          ...Object.fromEntries(Object.entries(brand).map(([k, v]) => [`brand.${k}`, v])),
        })
        .commit(),
    );
  // Who is emailed about what holds people's own addresses, so it has a private document of its
  // own; the copy the public settings document used to carry is taken off it.
  await adminClient().createOrReplace({ _id: EMAIL_SETTINGS_ID, _type: "emailSettings", ...email });
  await adminClient().patch("siteSettings").unset(["email"]).commit();
  forgetComingSoon();
  revalidatePath("/admin/settings");
  redirect("/admin/settings?saved=1");
}

export async function saveFrontPage(formData: FormData) {
  await requireAdmin();
  const video = await readVideoField(formData, "heroVideo");
  const videoFit = readFit(formData, "heroVideo");

  // The values: one slot per existing item plus an empty one; a slot with no English title is dropped.
  const count = Number(formData.get("valueCount") ?? 0) || 0;
  const items = [];
  for (let i = 0; i < count; i++) {
    if (formData.get(`valueRemove_${i}`) === "on") continue;
    const title = readLocalizedString(formData, `valueTitle_${i}`);
    if (!title.some((v) => v._key === "en" && v.value)) continue;
    items.push({
      _key: String(formData.get(`valueKey_${i}`) ?? "") || `v${Date.now().toString(36)}${i}`,
      _type: "value",
      title,
      description: readLocalizedString(formData, `valueText_${i}`, "text"),
      image: await readImageField(formData, `valueImage_${i}`),
    });
  }

  await adminClient().createIfNotExists({ _id: "homePage", _type: "homePage" });
  await adminClient()
    .patch("homePage")
    .set({
      "hero.video": video,
      "hero.videoScale": video ? videoFit.scale : null,
      "hero.videoX": video ? videoFit.x : null,
      "hero.videoY": video ? videoFit.y : null,
      "hero.videoUrl": String(formData.get("videoUrl") ?? "").trim() || null,
      "hero.logoPosition": formData.get("logoPosition") === "center" ? "center" : "left",
      "hero.intro": readLocalizedString(formData, "heroIntro", "text").map((v) => ({ ...v, value: (v.value ?? "").replace(/\r\n?/g, "\n") })),
      productsTitle: readLocalizedString(formData, "productsTitle"),
      // 1 is the standard sliding row; anything the form did not send is the standard too.
      productRows: frontRows(formData.get("productRows")),
      "values.title": readLocalizedString(formData, "valuesTitle"),
      "values.intro": readLocalizedString(formData, "valuesIntro", "text"),
      "values.items": items,
    })
    .commit();
  revalidatePath("/admin/pages/front-page");
  redirect("/admin/pages/front-page?saved=1");
}

export async function saveFaq(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const fields = {
    question: readLocalizedString(formData, "question"),
    answer: readLocalizedBlocks(formData, "answer"),
    order: Number(formData.get("order") ?? 100) || 100,
    image: await readImageField(formData, "image"),
  };
  if (!fields.question.length) throw new Error("A question is required");
  let docId = id;
  if (id) await adminClient().patch(id).set(fields).commit();
  else docId = (await adminClient().create({ _type: "faqItem", ...fields }))._id;
  revalidatePath("/admin/pages/faq");
  redirect(`/admin/pages/faq/${docId}?saved=1`);
}

export async function deleteFaq(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await adminClient().delete(id);
  revalidatePath("/admin/pages/faq");
  redirect("/admin/pages/faq");
}

const POLICY_PAGES = ["terms", "refunds-and-exchange", "privacy", "shipping"] as const;

export async function savePolicy(formData: FormData) {
  await requireAdmin();
  const page = String(formData.get("page") ?? "");
  if (!POLICY_PAGES.includes(page as (typeof POLICY_PAGES)[number])) throw new Error("Unknown page");
  const id = `policy-${page}`;
  await adminClient().createIfNotExists({ _id: id, _type: "policyPage", page });
  await adminClient()
    .patch(id)
    .set({
      page,
      title: readLocalizedString(formData, "title"),
      intro: readLocalizedString(formData, "intro", "text"),
      body: readLocalizedBlocks(formData, "body"),
    })
    .commit();
  revalidatePath(`/admin/pages/policies/${page}`);
  redirect(`/admin/pages/policies/${page}?saved=1`);
}

export async function uploadMedia(formData: FormData) {
  await requireAdmin();
  try {
    for (const file of formData.getAll("files")) {
      if (!(file instanceof File) || file.size === 0) continue;
      if (file.type.startsWith("video/")) await uploadVideo(file);
      else await uploadImage(file);
    }
  } catch (err) {
    redirect(`/admin/media?error=${encodeURIComponent(err instanceof Error ? err.message : "Upload failed")}`);
  }
  revalidatePath("/admin/media");
  redirect("/admin/media?saved=1");
}

export async function deleteMedia(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^(image|file)-/.test(id)) return;
  // Refuse if anything still points at it: Sanity would refuse too, but with a less readable error.
  const used = await adminClient().fetch<number>(`count(*[references($id)])`, { id });
  if (used > 0) redirect(`/admin/media?error=${encodeURIComponent("That file is still in use. Remove it from its page first.")}`);
  await adminClient().delete(id);
  revalidatePath("/admin/media");
  redirect("/admin/media");
}

export async function saveDiscount(formData: FormData) {
  await requireAdmin();
  const parsed = z
    .object({
      id: z.string().optional(),
      code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,30}$/, "Codes use capital letters, numbers and dashes (2–30 characters)"),
      description: z.string().trim().max(200),
      kind: z.enum(["percent", "amount", "shipping"]),
      value: z.string().trim(),
      freeShipping: z.string().optional(),
      active: z.string().optional(),
      startsAt: z.string().optional(),
      endsAt: z.string().optional(),
      minSubtotal: z.string().optional(),
      maxUses: z.string().optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid discount");
  const d = parsed.data;
  const value = d.kind === "percent" ? Math.min(100, Math.max(0, Number(d.value) || 0)) : d.kind === "amount" ? (kronerToOre(d.value) ?? 0) : 0;
  if (d.kind !== "shipping" && value <= 0) throw new Error("Give the discount a value");
  const toDate = (v?: string) => (v ? new Date(v).toISOString() : null);
  const fields = {
    code: d.code,
    description: d.description,
    kind: d.kind,
    value,
    freeShipping: d.freeShipping === "on",
    active: d.active === "on",
    startsAt: toDate(d.startsAt),
    endsAt: toDate(d.endsAt),
    minSubtotalOre: kronerToOre(d.minSubtotal ?? "") ?? null,
    maxUses: d.maxUses ? Math.max(1, Math.round(Number(d.maxUses))) : null,
  };
  const taken = await adminClient().fetch<string | null>(`*[_type == "discount" && code == $code && _id != $id][0]._id`, { code: d.code, id: d.id ?? "" });
  if (taken) throw new Error(`The code ${d.code} already exists`);
  let docId = d.id ?? "";
  if (docId) await adminClient().patch(docId).set(fields).commit();
  else docId = (await adminClient().create({ _id: newPrivateDocId("discount"), _type: "discount", uses: 0, ...fields }))._id;
  revalidatePath("/admin/discounts");
  redirect(`/admin/discounts/${docId}?saved=1`);
}

export async function deleteDiscount(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await adminClient().delete(id);
  revalidatePath("/admin/discounts");
  redirect("/admin/discounts");
}

export async function saveAboutPage(formData: FormData) {
  await requireAdmin();
  const image = await readImageField(formData, "image");
  await adminClient().createIfNotExists({ _id: "aboutPage", _type: "aboutPage" });
  await adminClient()
    .patch("aboutPage")
    .set({ title: readLocalizedString(formData, "title"), intro: readLocalizedString(formData, "intro", "text"), body: readLocalizedBlocks(formData, "body"), image })
    .commit();
  revalidatePath("/admin/pages/about");
  redirect("/admin/pages/about?saved=1");
}

export async function saveVintagePage(formData: FormData) {
  await requireAdmin();
  const image = await readImageField(formData, "image");
  await adminClient().createIfNotExists({ _id: "vintagePage", _type: "vintagePage" });
  await adminClient()
    .patch("vintagePage")
    .set({ title: readLocalizedString(formData, "title"), intro: readLocalizedString(formData, "intro", "text"), emptyText: readLocalizedString(formData, "emptyText", "text"), image })
    .commit();
  revalidatePath("/admin/pages/vintage");
  redirect("/admin/pages/vintage?saved=1");
}

/** Setup page: send every template to the signed-in admin so the key, sender and look can be checked. */
export async function sendTestEmails() {
  const admin = await requireAdmin();
  const notify = await import("@/lib/notify");
  if (!notify.emailConfigured()) redirect(`/admin/setup?error=${encodeURIComponent("RESEND_API_KEY is not set.")}`);
  // Real products, so the sample order looks like one of Ida's.
  const sample = await adminClient().fetch<{ name?: string; priceOre?: number; image?: string }[]>(
    `*[_type == "product" && visible != false] | order(_createdAt asc)[0...2]{ "name": name[_key == "en"][0].value, priceOre, "image": images[0].asset->url }`,
  );
  const [a, b] = [sample[0] ?? {}, sample[1] ?? sample[0] ?? {}];
  try {
    await notify.sendTestEmail(admin.email);
    await notify.sendOrderConfirmation({
      orderNumber: "FL-TEST0001",
      language: "en",
      customer: { name: "Test Customer", email: admin.email, address: "Testveien 1, 0150 Oslo, Norway" },
      lines: [
        { name: a.name ?? "Miss Flow top", quantity: 1, unitPriceOre: a.priceOre ?? 89000, image: a.image, measurements: [{ label: "Bust", value: "88" }, { label: "Waist", value: "70" }, { label: "Hips", value: "94" }, { label: "Height", value: "170" }] },
        { name: b.name ?? "Wrap skirt", quantity: 2, unitPriceOre: b.priceOre ?? 129000, image: b.image, size: "M", measurements: [] },
      ],
      totals: { subtotalOre: 347000, discountOre: 34700, discountCode: "WELCOME10", shippingOre: 0, vatIncludedOre: 62460, totalOre: 312300 },
    });
    await notify.sendShippingNotification({ orderNumber: "FL-TEST0001", email: admin.email, language: "en", trackingNumber: "YT2412345678901234", carrier: DEFAULT_CARRIER });
    await notify.sendNewsletterWelcome(admin.email, "en");
  } catch (err) {
    redirect(`/admin/setup?error=${encodeURIComponent(err instanceof Error ? err.message : "Sending failed")}`);
  }
  redirect(`/admin/setup?sent=${encodeURIComponent(admin.email)}`);
}

/** Setup page: the default lookbook newsletter with the shop's real products, to the signed-in admin. */
export async function sendSampleNewsletter() {
  const admin = await requireAdmin();
  const notify = await import("@/lib/notify");
  if (!notify.emailConfigured()) redirect(`/admin/setup?error=${encodeURIComponent("RESEND_API_KEY is not set.")}`);
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.prosjectflora.com").replace(/\/$/, "");
  const ids = await adminClient().fetch<string[]>(`*[_type == "product" && visible != false && vintage != true] | order(_createdAt asc)[0...4]._id`);
  try {
    const { defaultBlocks } = await import("@/lib/newsletter-blocks");
    const { renderForLang } = await import("@/lib/admin/newsletter");
    const html = await renderForLang(defaultBlocks(base, ids), "en", notify.unsubscribeUrlFor(NOBODY_SUBSCRIBER_ID));
    await notify.sendNewsletter({ email: admin.email, subject: "The first collection – Flöra" }, html);
  } catch (err) {
    redirect(`/admin/setup?error=${encodeURIComponent(err instanceof Error ? err.message : "Sending failed")}`);
  }
  redirect(`/admin/setup?newsletter=${encodeURIComponent(admin.email)}`);
}

/** Product page: build the animated GIF from the product's photos and attach it. Takes a few seconds. */
export async function makeGif(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Save the product first");
  const client = adminClient();
  const photos = await client.fetch<{ main?: string | null; colors?: (string | null)[] | null } | null>(`*[_id == $id][0]{ "main": images[0].asset->url, "colors": colors[].image.asset->url }`, { id });
  const sources = [photos?.main, ...(photos?.colors ?? [])].filter((u): u is string => Boolean(u));
  if (!sources.length) redirect(`/admin/products/${id}?error=${encodeURIComponent("Add at least one photo first.")}`);
  const { makeProductGif } = await import("@/lib/admin/gif");
  try {
    const gif = await makeProductGif(sources);
    const asset = await client.assets.upload("file", gif, { filename: `${id}.gif`, contentType: "image/gif" });
    await client.patch(id).set({ gif: { _type: "file", asset: { _type: "reference", _ref: asset._id } } }).commit();
  } catch (err) {
    console.error("[admin] gif failed", err);
    const { notice } = await import("@/lib/notices");
    await notice({ kind: "warning", source: "products", title: "Could not make a product GIF", detail: err instanceof Error ? err.message : String(err), href: `/admin/products/${id}` });
    redirect(`/admin/products/${id}?error=${encodeURIComponent(err instanceof Error ? err.message : "Could not make the GIF")}`);
  }
  revalidatePath(`/admin/products/${id}`);
  redirect(`/admin/products/${id}?gif=1`);
}

export async function removeGif(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await adminClient().patch(id).unset(["gif"]).commit();
  revalidatePath(`/admin/products/${id}`);
  redirect(`/admin/products/${id}`);
}

/** Sidebar switch: fill the admin with made-up data, or remove it again. */
export async function toggleDemoMode() {
  await requireAdmin();
  const { clearDemo, isDemoOn, seedDemo } = await import("@/lib/admin/demo");
  // Test mode writes and deletes documents; with a read-only token, say so on Setup instead of crashing the page.
  const { canWrite } = await import("@/sanity/lib/write");
  if (!(await canWrite()).ok) redirect("/admin/setup");
  if (await isDemoOn()) await clearDemo();
  else await seedDemo();
  revalidatePath("/admin", "layout");
  redirect("/admin");
}
