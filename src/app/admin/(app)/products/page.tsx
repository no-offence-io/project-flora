import Image from "next/image";
import Link from "next/link";
import { Heading, Muted, Tag, TextLink } from "@/components/admin/ui";
import ProductRowActions from "@/components/admin/product-row-actions";
import { getText, type LocalizedString } from "@/lib/admin/localized";
import { adminClient, kr } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { categoriesOf, foundUnder, labelFor, parseCategories } from "@/lib/categories";
import ShowMore, { PAGE, parseShow } from "@/components/admin/show-more";

type Row_ = { _id: string; name?: LocalizedString; category?: string; categories?: string[] | null; tags?: string[] | null; priceOre?: number; compareAtPriceOre?: number; stock?: number; trackStock?: boolean; visible?: boolean; vintage?: boolean; image?: string };

/** Every product, to edit. Narrowed by category, by what the shop shows, or by a word in its name or search words. */
export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ cat?: string; show?: string; q?: string; rows?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const [everything, stored] = await Promise.all([
    adminClient().fetch<Row_[]>(`*[_type == "product" && !(_id in path("drafts.**"))] | order(name[_key == "en"][0].value asc){_id, name, category, categories, tags, priceOre, compareAtPriceOre, stock, trackStock, visible, vintage, "image": images[0].asset->url}`),
    adminClient().fetch<unknown>(`*[_id == "siteSettings"][0].categories`),
  ]);
  const categories = parseCategories(stored);
  // A product counts under its categories and the main categories those sit under, as in the shop.
  const foundIn = new Map(everything.map((p) => [p._id, foundUnder(categoriesOf(p), categories)]));
  const counts = Object.fromEntries(categories.map((c) => [c.id, everything.filter((p) => foundIn.get(p._id)!.includes(c.id)).length]));
  const cat = categories.some((c) => c.id === params.cat) ? params.cat! : "all";
  const KINDS = [{ value: "all", label: "Everything" }, { value: "shop", label: "In the shop" }, { value: "vintage", label: "Vintage" }, { value: "hidden", label: "Hidden" }, { value: "out", label: "Sold out" }] as const;
  const kind = KINDS.find((k) => k.value === params.show)?.value ?? "all";
  const soldOut = (p: Row_) => p.trackStock !== false && (p.stock ?? 0) <= 0;
  const ofKind = (p: Row_, k: string) => (k === "shop" ? p.visible !== false && !p.vintage : k === "vintage" ? Boolean(p.vintage) : k === "hidden" ? p.visible === false : k === "out" ? soldOut(p) : true);
  const q = (params.q ?? "").trim().toLowerCase().slice(0, 80);
  const matching = everything.filter((p) => (cat === "all" || foundIn.get(p._id)!.includes(cat)) && ofKind(p, kind) && (!q || `${getText(p.name, "en")} ${(p.tags ?? []).join(" ")}`.toLowerCase().includes(q)));
  const rows = parseShow(params.rows);
  const products = matching.slice(0, rows);
  const pairs = (over: Record<string, string | undefined> = {}): [string, string][] => Object.entries({ cat: cat === "all" ? undefined : cat, show: kind === "all" ? undefined : kind, q: q || undefined, ...over }).filter((e): e is [string, string] => Boolean(e[1]));
  const href = (over: Record<string, string | undefined>) => { const s = new URLSearchParams(pairs(over)).toString(); return s ? `/admin/products?${s}` : "/admin/products"; };
  const chip = (on: boolean) => `border px-[10px] py-[6px] text-[11px] leading-normal transition-colors ${on ? "border-black bg-black text-white" : "border-black/20 text-black hover:border-black"}`;
  const caption = "text-[11px] leading-normal tracking-[0.2em] uppercase text-black/50";
  const narrowed = cat !== "all" || kind !== "all" || Boolean(q);
  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <div className="flex flex-col gap-[12px]">
          <Heading>Products</Heading>
          <Muted>
            {everything.length} products. Tap one to edit it, or copy one to start a new product from. <TextLink href="/admin/categories">Categories</TextLink>
          </Muted>
        </div>
      </div>

      <div className="flex flex-col gap-[14px] border-[0.5px] border-black/25 p-[12px] font-gotham text-paragraph text-black md:p-[18px]">
        <div className="flex flex-col gap-[8px]">
          <span className={caption}>Category</span>
          <nav aria-label="Category" className="flex flex-wrap gap-[6px]">
            <Link href={href({ cat: undefined })} scroll={false} aria-current={cat === "all" ? "true" : undefined} className={chip(cat === "all")}>
              All <span className={cat === "all" ? "text-white/60" : "text-black/50"}>{everything.length}</span>
            </Link>
            {categories.map((c) => (
              <Link key={c.id} href={href({ cat: c.id })} scroll={false} aria-current={cat === c.id ? "true" : undefined} className={chip(cat === c.id)}>
                {c.parent ? `${labelFor(categories, c.parent)} › ${c.en}` : c.en} <span className={cat === c.id ? "text-white/60" : "text-black/50"}>{counts[c.id] ?? 0}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-[8px] border-t border-black/10 pt-[14px]">
          <span className={caption}>Which products</span>
          <nav aria-label="Which products" className="flex flex-wrap gap-[6px]">
            {KINDS.map((k) => (
              <Link key={k.value} href={href({ show: k.value === "all" ? undefined : k.value })} scroll={false} aria-current={kind === k.value ? "true" : undefined} className={chip(kind === k.value)}>
                {k.label} <span className={kind === k.value ? "text-white/60" : "text-black/50"}>{everything.filter((p) => ofKind(p, k.value)).length}</span>
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <div className="flex flex-col gap-[12px] md:flex-row md:items-center md:justify-between">
        <form className="flex flex-1 gap-[12px]" role="search">
          {pairs({ q: undefined }).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <input type="search" name="q" defaultValue={q} placeholder="Search name or search words" aria-label="Search products" className="min-w-0 flex-1 border border-black/20 bg-transparent p-[12px] font-gotham text-paragraph text-black outline-none placeholder:text-black/50 focus:border-black/60 md:max-w-[420px]" />
          <button className="border border-black px-[18px] font-gotham text-paragraph text-black hover:bg-black hover:text-white transition-colors">Search</button>
        </form>
        <p className="m-0 font-gotham text-paragraph text-black" role="status">
          {matching.length} {matching.length === 1 ? "product" : "products"}
          {narrowed && (
            <>
              {" "}
              <Link href="/admin/products" className="text-[11px] text-black/50 underline underline-offset-4 hover:text-black">clear</Link>
            </>
          )}
        </p>
      </div>
      {products.length === 0 ? (
        <Muted>{narrowed ? "No products match. Try another category, or clear the filters." : "No products yet."}</Muted>
      ) : (
        <div className="flex flex-col gap-[12px]">
          {products.map((p) => (
            // The row opens the product; Duplicate and Delete sit beside it, not inside the link.
            <div key={p._id} className="flex flex-col border-[0.25px] border-black/25 font-gotham text-paragraph text-black lg:flex-row lg:items-center">
              <Link href={`/admin/products/${p._id}`} className="flex min-w-0 flex-1 items-center gap-[12px] p-[12px] transition-colors hover:bg-[#fafbfc]">
                <span className="relative h-[56px] w-[44px] shrink-0 bg-[#f7f7f7]">{p.image && <Image src={p.image} alt="" fill sizes="44px" className="object-cover" />}</span>
                <span className="min-w-0 flex-1 truncate">
                  {getText(p.name, "en") || "Untitled"} <span className="text-black/50">{categoriesOf(p).map((id) => labelFor(categories, id)).join(", ")}</span>
                </span>
                {p.visible === false && <Tag tone="muted">hidden</Tag>}
                {p.vintage && <Tag>vintage</Tag>}
                {p.compareAtPriceOre ? <Tag>sale</Tag> : null}
                <span className="hidden text-[11px] text-black/50 md:inline">{p.trackStock === false ? "not counted" : soldOut(p) ? "sold out" : `${p.stock ?? 0} in stock`}</span>
                <span className="w-[90px] text-right">{kr(p.priceOre)}</span>
                <span className="hidden shrink-0 bg-black px-[10px] py-[5px] text-[11px] leading-normal text-white md:inline">Edit</span>
              </Link>
              <div className="flex justify-end border-t border-black/10 px-[12px] py-[8px] lg:border-t-0 lg:py-0 lg:pr-[12px] lg:pl-0">
                <ProductRowActions id={p._id} name={getText(p.name, "en") || "this product"} back={href({ rows: rows > PAGE ? String(rows) : undefined })} visible={p.visible !== false} />
              </div>
            </div>
          ))}
        </div>
      )}
      <ShowMore path="/admin/products" params={pairs()} shown={products.length} total={matching.length} noun={["product", "products"]} param="rows" />
    </>
  );
}
