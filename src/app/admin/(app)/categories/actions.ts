"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { CONTENT_TAG } from "@/lib/catalog";
import { checkCategories, parseCategories, toStored, type CategoryRow } from "@/lib/categories";

/**
 * Saves the list of categories as the dashboard posted it: names, order, new ones and removals.
 * Every rule is in lib/categories.ts; this reads the form, counts how many products each category
 * has (so one in use cannot be removed by accident) and stores the result on the settings document.
 */
export async function saveCategories(formData: FormData) {
  await requireAdmin();
  const text = (k: string) => String(formData.get(k) ?? "").slice(0, 200);
  const rows: CategoryRow[] = [];
  for (let i = 0; i < Math.min(Number(formData.get("catCount")) || 0, 100); i++) rows.push({ id: text(`catId_${i}`), en: text(`catEn_${i}`), no: text(`catNo_${i}`) });

  const client = adminClient();
  const [stored, used] = await Promise.all([client.fetch<unknown>(`*[_id == "siteSettings"][0].categories`), client.fetch<(string | null)[]>(`*[_type == "product" && !(_id in path("drafts.**"))].category`)]);
  const inUse: Record<string, number> = {};
  for (const id of used) if (id) inUse[id] = (inUse[id] ?? 0) + 1;

  const result = checkCategories(rows, inUse, parseCategories(stored));
  if ("error" in result) redirect(`/admin/categories?error=${encodeURIComponent(result.error)}`);

  await client.createIfNotExists({ _id: "siteSettings", _type: "siteSettings" });
  await client.patch("siteSettings").set({ categories: toStored(result.categories) }).commit({ autoGenerateArrayKeys: false });
  revalidatePath("/admin/categories");
  revalidatePath("/admin/products", "layout");
  // The shop reads its categories through the content tag; expiring it here puts a new or renamed
  // category in the filter on the very next visit, without waiting for the content webhook.
  updateTag(CONTENT_TAG);
  redirect("/admin/categories?saved=1");
}

/**
 * Adds one category, from the product editor ("+ New category"), without leaving the product. The
 * same rules as the full list; the answer is the new list and the new category's id, so the editor
 * can offer it and pick it at once.
 */
export async function addCategory(input: { en: string; no: string }): Promise<{ ok: true; categories: { id: string; en: string; no: string }[]; id: string } | { ok: false; error: string }> {
  await requireAdmin();
  const en = String(input?.en ?? "").slice(0, 200);
  const no = String(input?.no ?? "").slice(0, 200);
  if (!en.trim() && !no.trim()) return { ok: false, error: "Give the category a name in both languages." };
  try {
    const client = adminClient();
    const existing = parseCategories(await client.fetch<unknown>(`*[_id == "siteSettings"][0].categories`));
    // Nothing is being removed, so how many products each category has does not come into it.
    const result = checkCategories([...existing, { id: "", en, no }], {}, existing);
    if ("error" in result) return { ok: false, error: result.error };
    await client.createIfNotExists({ _id: "siteSettings", _type: "siteSettings" });
    await client.patch("siteSettings").set({ categories: toStored(result.categories) }).commit({ autoGenerateArrayKeys: false });
    updateTag(CONTENT_TAG);
    revalidatePath("/admin/categories");
    return { ok: true, categories: result.categories, id: result.categories[result.categories.length - 1].id };
  } catch (err) {
    console.error("[categories] add failed", err);
    return { ok: false, error: "The category could not be added just now. Try again in a moment." };
  }
}
