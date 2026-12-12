"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { CONTENT_TAG } from "@/lib/catalog";
import { checkCategories, countByCategory, parseCategories, toStored, withoutCategories, type Category, type CategoryRow } from "@/lib/categories";

/**
 * Saves the list of categories as the dashboard posted it: names, order, new ones and removals.
 * Every rule is in lib/categories.ts; this reads the form, counts how many products each category
 * has (so one in use cannot be removed by accident) and stores the result on the settings document.
 *
 * A category with products in it goes only when the form names it (`catDrop`, set once Ida has
 * said yes to "take it off its products"). It is then taken off those products in the same save
 * as the list itself, so the shop never shows a product in a category that is no longer there.
 * The products stay in the shop, in their other categories.
 */
export async function saveCategories(formData: FormData) {
  await requireAdmin();
  const text = (k: string) => String(formData.get(k) ?? "").slice(0, 200);
  const rows: CategoryRow[] = [];
  for (let i = 0; i < Math.min(Number(formData.get("catCount")) || 0, 100); i++) rows.push({ key: text(`catKey_${i}`), parentKey: text(`catParent_${i}`), id: text(`catId_${i}`), en: text(`catEn_${i}`), no: text(`catNo_${i}`) });

  const client = adminClient();
  const [stored, used] = await Promise.all([client.fetch<unknown>(`*[_id == "siteSettings"][0].categories`), client.fetch<{ _id: string; category?: string | null; categories?: string[] | null }[]>(`*[_type == "product" && !(_id in path("drafts.**"))]{ _id, category, categories }`)]);
  const inUse = countByCategory(used);

  const result = checkCategories(rows, inUse, parseCategories(stored), formData.getAll("catDrop").map(String));
  if ("error" in result) redirect(`/admin/categories?error=${encodeURIComponent(result.error)}`);

  await client.createIfNotExists({ _id: "siteSettings", _type: "siteSettings" });
  // The list and the products it is taken off, in one go: all of it is saved or none of it.
  let tx = client.transaction().patch("siteSettings", (p) => p.set({ categories: toStored(result.categories) }));
  let changed = 0;
  for (const product of used) {
    const next = withoutCategories(product, result.removed);
    if (!next) continue;
    changed++;
    tx = tx.patch(product._id, (p) => (next.category ? p.set({ categories: next.categories, category: next.category }) : p.set({ categories: next.categories }).unset(["category"])));
  }
  await tx.commit({ autoGenerateArrayKeys: false });
  revalidatePath("/admin/categories");
  revalidatePath("/admin/products", "layout");
  // The shop reads its categories through the content tag; expiring it here puts a new or renamed
  // category in the filter on the very next visit, without waiting for the content webhook.
  updateTag(CONTENT_TAG);
  redirect(`/admin/categories?saved=${changed > 0 ? changed : 1}${changed > 0 ? "&off=1" : ""}`);
}

/**
 * Adds one category, from the product editor ("+ New category"), without leaving the product, at
 * the top level or under a main category (`parent`, its id). The same rules as the full list; the answer is the new list and the new category's id, so the editor
 * can offer it and pick it at once.
 */
export async function addCategory(input: { en: string; no: string; parent?: string }): Promise<{ ok: true; categories: Category[]; id: string } | { ok: false; error: string }> {
  await requireAdmin();
  const en = String(input?.en ?? "").slice(0, 200);
  const no = String(input?.no ?? "").slice(0, 200);
  if (!en.trim() && !no.trim()) return { ok: false, error: "Give the category a name in both languages." };
  try {
    const client = adminClient();
    const existing = parseCategories(await client.fetch<unknown>(`*[_id == "siteSettings"][0].categories`));
    // Nothing is being removed, so how many products each category has does not come into it.
    const parent = existing.find((c) => c.id === String(input?.parent ?? "") && !c.parent)?.id ?? "";
    const rows = [...existing.map((c) => ({ key: c.id, parentKey: c.parent ?? "", id: c.id, en: c.en, no: c.no })), { key: "\u0000new", parentKey: parent, id: "", en, no }];
    const result = checkCategories(rows, {}, existing);
    if ("error" in result) return { ok: false, error: result.error };
    const added = result.categories.find((c) => !existing.some((e) => e.id === c.id));
    if (!added) return { ok: false, error: "The category could not be added just now. Try again in a moment." };
    await client.createIfNotExists({ _id: "siteSettings", _type: "siteSettings" });
    await client.patch("siteSettings").set({ categories: toStored(result.categories) }).commit({ autoGenerateArrayKeys: false });
    updateTag(CONTENT_TAG);
    revalidatePath("/admin/categories");
    return { ok: true, categories: result.categories, id: added.id };
  } catch (err) {
    console.error("[categories] add failed", err);
    return { ok: false, error: "The category could not be added just now. Try again in a moment." };
  }
}
