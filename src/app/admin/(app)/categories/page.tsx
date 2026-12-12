import { saveCategories } from "./actions";
import CategoryList from "@/components/admin/category-list";
import SafeForm from "@/components/admin/safe-form";
import { Button, Heading, Muted, TextLink } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { countByCategory, parseCategories } from "@/lib/categories";

/** The shop's categories: add one, rename one, group them. They are listed in alphabetical order. A product is put in one or more categories on its own page. */
export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ saved?: string; off?: string; error?: string }> }) {
  await requireAdmin();
  const { saved, off, error } = await searchParams;
  const client = adminClient();
  const [stored, used] = await Promise.all([client.fetch<unknown>(`*[_id == "siteSettings"][0].categories`), client.fetch<{ category?: string | null; categories?: string[] | null }[]>(`*[_type == "product" && !(_id in path("drafts.**"))]{ category, categories }`)]);
  const categories = parseCategories(stored);
  const counts = countByCategory(used);

  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <TextLink href="/admin/products">← Products</TextLink>
        <Heading>Categories</Heading>
        <Muted>The groups customers filter the shop by. Give each one a name in both languages; the shop lists them in alphabetical order, and leaves out any that has no products yet. Renaming a category renames it on all its products. Removing one that has products takes it off them; the products stay in the shop.</Muted>
        <Muted>A category can sit under another one, like Bags and Jewellery under +: choose it under &quot;Under&quot;, or use &quot;+ Add one under&quot;. Choosing + in the shop then shows everything under it too.</Muted>
        {saved && <Muted>{off ? `Saved. The category was taken off ${Number(saved) === 1 ? "one product" : `${Number(saved) || "its"} products`}; ${Number(saved) === 1 ? "it stays" : "they stay"} in the shop.` : "Saved."}</Muted>}
        {error && (
          <p className="m-0 font-gotham text-paragraph text-[#b00020]" role="alert">
            {error}
          </p>
        )}
      </div>
      {/* Keyed by what is stored, so the list starts afresh from the saved state after each save. */}
      <SafeForm action={saveCategories} className="flex flex-col gap-[24px] md:max-w-[860px]" key={categories.map((c) => `${c.id}:${c.en}:${c.no}:${c.parent ?? ""}`).join("|")}>
        <CategoryList categories={categories} counts={counts} />
        <div className="md:max-w-[320px]">
          <Button>Save</Button>
        </div>
      </SafeForm>
    </>
  );
}
