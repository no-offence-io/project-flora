import ProductForm from "@/components/admin/product-form";
import { Heading, TextLink } from "@/components/admin/ui";
import { adminClient } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { parseCategories } from "@/lib/categories";

export default async function NewProductPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireAdmin();
  const { error } = await searchParams;
  const categories = parseCategories(await adminClient().fetch<unknown>(`*[_id == "siteSettings"][0].categories`));
  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <TextLink href="/admin/products">← Products</TextLink>
        <Heading>New product</Heading>
        {error && (
          <p className="m-0 font-gotham text-paragraph text-[#b00020]" role="alert">
            {error}
          </p>
        )}
      </div>
      <ProductForm product={null} categories={categories} />
    </>
  );
}
