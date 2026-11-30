import { notFound } from "next/navigation";
import ProductForm, { PRODUCT_ADMIN_PROJECTION, type ProductDoc } from "@/components/admin/product-form";
import { Heading, Muted, TextLink } from "@/components/admin/ui";
import { getText } from "@/lib/admin/localized";
import { adminClient } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { parseCategories } from "@/lib/categories";

export default async function ProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; gif?: string; error?: string; copied?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { saved, gif, error, copied } = await searchParams;
  const product = await adminClient().fetch<ProductDoc | null>(
    `*[_type == "product" && _id == $id][0]${PRODUCT_ADMIN_PROJECTION}`,
    { id },
  );
  if (!product) notFound();
  const categories = parseCategories(await adminClient().fetch<unknown>(`*[_id == "siteSettings"][0].categories`));
  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <TextLink href="/admin/products">← Products</TextLink>
        <Heading>{getText(product.name, "en") || "Product"}</Heading>
        {saved && <Muted>Saved.</Muted>}
        {gif && <Muted>GIF made.</Muted>}
        {copied && <Muted>This is a copy. It is hidden from the shop until you tick Show in the shop and save. Change the name and anything else first.</Muted>}
        {error && (
          <p className="m-0 font-gotham text-paragraph text-[#b00020]" role="alert">
            {error}
          </p>
        )}
      </div>
      <ProductForm product={product} categories={categories} />
    </>
  );
}
