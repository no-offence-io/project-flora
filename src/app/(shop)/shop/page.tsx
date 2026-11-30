import type { Metadata } from "next";
import Navbar from "@/components/navbar";
import ShopCatalog from "@/components/shop-catalog";
import SignUpBanner from "@/components/sign-up-banner";
import VintageSection from "@/components/vintage-section";
import { getCategories, getHomePage, getProducts, getVintagePage, getVintageProducts } from "@/lib/catalog";
import { categoryLabel, inShownOrder } from "@/lib/categories";
import { getLanguage } from "@/lib/language";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("meta.shop") };
}

export default async function ShopPage() {
  const [products, home, vintage, vintagePage, categories, lang] = await Promise.all([getProducts(), getHomePage(), getVintageProducts(), getVintagePage(), getCategories(), getLanguage()]);
  // Each category by the name this visitor reads, with both names for the search to find it by.
  const shown = inShownOrder(categories, lang === "no" ? "no" : "en").map((c) => ({ id: c.id, en: c.en, no: c.no, label: categoryLabel(c, lang), words: `${c.en} ${c.no}`, ...(c.parent ? { parent: c.parent } : {}) }));
  return (
    <div className="flex flex-col gap-[60px] pb-[60px] md:gap-[120px] md:pb-[120px]">
      <div className="flex flex-col gap-[60px] md:gap-0">
        <Navbar tone="dark" />
        <ShopCatalog products={products} title={home.productsTitle} categories={shown} />
      </div>
      <VintageSection products={vintage} page={vintagePage} />
      <SignUpBanner variant="smaller" mobileVariant="clothing" />
    </div>
  );
}
