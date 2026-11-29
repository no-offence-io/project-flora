import { saveCategories } from "./actions";
import CategoryList from "@/components/admin/category-list";
import SafeForm from "@/components/admin/safe-form";
import { Button, Heading, Muted, TextLink } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { parseCategories } from "@/lib/categories";

/** The shop's categories: add one, rename one, change their order. A product is put in a category on its own page. */
export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const client = adminClient();
  const [stored, used] = await Promise.all([client.fetch<unknown>(`*[_id == "siteSettings"][0].categories`), client.fetch<(string | null)[]>(`*[_type == "product" && !(_id in path("drafts.**"))].category`)]);
  const categories = parseCategories(stored);
  const counts: Record<string, number> = {};
  for (const id of used) if (id) counts[id] = (counts[id] ?? 0) + 1;

  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <TextLink href="/admin/products">← Products</TextLink>
        <Heading>Categories</Heading>
        <Muted>The groups customers filter the shop by. Give each one a name in both languages; the shop lists them in this order, and leaves out any that has no products yet. Renaming a category renames it on all its products.</Muted>
        {saved && <Muted>Saved.</Muted>}
        {error && (
          <p className="m-0 font-gotham text-paragraph text-[#b00020]" role="alert">
            {error}
          </p>
        )}
      </div>
      {/* Keyed by what is stored, so the list starts afresh from the saved state after each save. */}
      <SafeForm action={saveCategories} className="flex flex-col gap-[24px] md:max-w-[860px]" key={categories.map((c) => `${c.id}:${c.en}:${c.no}`).join("|")}>
        <CategoryList categories={categories} counts={counts} />
        <div className="md:max-w-[320px]">
          <Button>Save</Button>
        </div>
      </SafeForm>
    </>
  );
}
