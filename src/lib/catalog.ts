import "server-only";
import { ALL_REGION_KEYS, sameCountry } from "./regions";
import { careRowsOf } from "./care";
import { frontRows, type FrontRows } from "./front-products";
import { countriesOffered } from "./countries";
import { parseTransform, type MediaTransform } from "./media-transform";
import { parseVintageCard, type VintageCardSetting } from "./vintage-card-shared";
import { defineQuery } from "next-sanity";
import { client } from "@/sanity/lib/client";
import { sanityFetch } from "@/sanity/lib/live";
import type { DropdownListItem } from "@/components/dropdown-list";
import type { ScrollyValue } from "@/components/values-scrolly";
import type { ProductSize, Sizing } from "./catalog-types";
import { type Product, toImage, type SiteImage } from "./catalog-types";
import { categoriesOf, cleanTags, parseCategories, type Category } from "./categories";
import { colourPriceOre } from "./colour-prices";
import { cleanBands, gramsOf } from "./shipping-rates";
import { richFor } from "./rich-text";
import { getLanguage, type Lang } from "./language";
import { DEFAULT_RULES, type ShippingRules } from "./pricing";

/*
 * Everything the storefront reads from Sanity, in the visitor's language with English as the
 * fallback. Each query projects straight into the shapes the components already take, so the
 * components didn't change when the content moved out of the code.
 */

/** Every read carries this tag; /api/revalidate drops it when Sanity reports a publish. */
export const CONTENT_TAG = "sanity-content";

/** A translated field: the visitor's language if it has a value, otherwise English. */
const L = (field: string) => `coalesce(${field}[_key == $lang][0].value, ${field}[_key == "en"][0].value)`;
const IMG = (field: string) => `{ "src": ${field}.asset->url, "alt": ${L(`${field}.alt`)}, "scale": ${field}.scale, "x": ${field}.x, "y": ${field}.y }`;

const PRODUCT_FIELDS = `
  "slug": slug.current, category, categories, tags, "name": name[_key == "en"][0].value, priceOre, compareAtPriceOre, stock, sizing, "sizes": sizes[]{ label, stock, priceOre }, tailored, tailoredExtraOre, trackStock, vintage, vintageLayout, "gif": gif.asset->url,
  "description": ${L("description")},
  "descriptionRichLang": descriptionRich[_key == $lang][0].value,
  "descriptionRichEn": descriptionRich[_key == "en"][0].value,
  "colors": colors[]{ hex, priceOre, "id": name[_key == "en"][0].value, "name": ${L("name")}, "image": ${IMG("image")}, photoKeys },
  "images": images[]{ "key": _key, "src": asset->url, "alt": ${L("alt")}, scale, x, y },
  "specs": specs[]{ "label": ${L("label")}, "value": ${L("value")}, emphasis, expandable, hideOnMobile },
  "careRows": careRows[]{ icon, "text": ${L("text")} }
`;

const PRODUCTS_QUERY = defineQuery(`*[_type == "product" && visible != false && vintage != true && defined(slug.current)] | order(_createdAt asc) { ${PRODUCT_FIELDS} }`);
const VINTAGE_QUERY = defineQuery(`*[_type == "product" && visible != false && vintage == true && defined(slug.current)] | order(_createdAt desc) { ${PRODUCT_FIELDS} }`);
const PRODUCT_QUERY = defineQuery(`*[_type == "product" && slug.current == $slug][0] { ${PRODUCT_FIELDS} }`);

type RawImage = { key?: string | null; src?: string | null; alt?: string | null; scale?: number | null; x?: number | null; y?: number | null };
type RawProduct = {
  slug: string; category?: string | null; categories?: (string | null)[] | null; tags?: (string | null)[] | null; name?: string | null; priceOre?: number | null; compareAtPriceOre?: number | null; stock?: number | null;
  descriptionRichLang?: unknown; descriptionRichEn?: unknown;
  sizing?: string | null; sizes?: { label?: string | null; stock?: number | null; priceOre?: number | null }[] | null; tailored?: boolean | null; tailoredExtraOre?: number | null; trackStock?: boolean | null; vintage?: boolean | null; vintageLayout?: string | null; gif?: string | null;
  description?: string | null;
  colors?: { hex?: string | null; priceOre?: number | null; id?: string | null; name?: string | null; image?: RawImage | null; photoKeys?: (string | null)[] | null }[] | null;
  images?: RawImage[] | null;
  specs?: { label?: string | null; value?: string | null; emphasis?: boolean | null; expandable?: boolean | null; hideOnMobile?: boolean | null }[] | null;
  careRows?: unknown;
};

function toProduct(raw: RawProduct): Product {
  const images = (raw.images ?? []).filter((i): i is RawImage & { src: string } => Boolean(i?.src)).map((i) => ({ ...toImage(i, raw.name ?? ""), ...(i.key ? { key: i.key } : {}) }));
  const byKey = new Map(images.filter((i) => i.key).map((i) => [i.key!, i]));
  const fallback = images[0] ?? { src: "", alt: "" };
  return {
    slug: raw.slug,
    categories: categoriesOf(raw),
    category: categoriesOf(raw)[0] ?? "",
    tags: cleanTags(raw.tags),
    name: raw.name ?? "",
    priceOre: raw.priceOre ?? 0,
    compareAtPriceOre: raw.compareAtPriceOre ?? undefined,
    stock: raw.stock ?? 0,
    sizing: raw.sizing === "sizes" || raw.sizing === "none" ? raw.sizing : "measurements",
    sizes: (raw.sizes ?? []).filter((s) => s?.label).map((s) => ({ label: s.label!, stock: s.stock ?? 0, ...(colourPriceOre(s.priceOre) ? { priceOre: colourPriceOre(s.priceOre) } : {}) })),
    tailored: raw.sizing === "sizes" && raw.tailored === true,
    trackStock: raw.trackStock !== false,
    tailoredExtraOre: raw.sizing === "sizes" && raw.tailored === true ? extraOre(raw.tailoredExtraOre) : 0,
    vintage: raw.vintage === true,
    vintageLayout: raw.vintageLayout === "plain" ? "plain" : "card",
    gif: raw.gif ?? undefined,
    description: raw.description ?? "",
    // The formatted text in the visitor's language, or the English one, whichever still says what is shown.
    ...(() => {
      const rich = richFor(raw.description, raw.descriptionRichLang, raw.descriptionRichEn);
      return rich ? { descriptionRich: rich } : {};
    })(),
    colors: (raw.colors ?? [])
      .filter((c) => c?.hex)
      .map((c) => {
        const image = c.image?.src ? toImage(c.image, c.name ?? "") : fallback;
        // The colour's own photos, in the order picked on the dashboard; colours saved before there was a choice have their one photo.
        const photos = (c.photoKeys ?? []).map((k) => (k ? byKey.get(k) : undefined)).filter((i): i is (typeof images)[number] => Boolean(i));
        const own = colourPriceOre(c.priceOre);
        return { hex: c.hex!, id: c.id ?? c.name ?? "", name: c.name ?? "", image: photos[0] ?? image, images: photos.length ? photos : [image], ...(own !== undefined ? { priceOre: own } : {}) };
      }),
    images,
    specs: (raw.specs ?? []).map((s) => ({ label: s.label ?? "", value: s.value ?? undefined, emphasis: !!s.emphasis, expandable: !!s.expandable, hideOnMobile: !!s.hideOnMobile })),
    care: careRowsOf(raw.careRows),
  };
}

export async function getProducts(): Promise<Product[]> {
  const lang = await getLanguage();
  const { data } = await sanityFetch({ query: PRODUCTS_QUERY, params: { lang }, stega: false, tags: [CONTENT_TAG] });
  return (data as RawProduct[]).map(toProduct);
}

export async function getVintageProducts(): Promise<Product[]> {
  const lang = await getLanguage();
  const { data } = await sanityFetch({ query: VINTAGE_QUERY, params: { lang }, stega: false, tags: [CONTENT_TAG] });
  return (data as RawProduct[]).map(toProduct);
}

export async function getProduct(slug: string): Promise<Product | null> {
  const lang = await getLanguage();
  const { data } = await sanityFetch({ query: PRODUCT_QUERY, params: { slug, lang }, stega: false, tags: [CONTENT_TAG] });
  return data ? toProduct(data as RawProduct) : null;
}

/**
 * For pricing a cart: straight from the API, never the CDN, so a stock or price change in the
 * editor is what the next checkout sees. English is fine here; only numbers are used.
 */
export type CheckoutProduct = { name: string; priceOre: number; stock: number; sizing: Sizing; sizes: ProductSize[]; tailored: boolean; tailoredExtraOre: number; trackStock: boolean; colours: string[]; colourPrices: Record<string, number>; /** Packed, in grams; 0 when not set. */ weightGrams: number; /** Nothing to send (a pattern as a file): no weight, no parcel. */ digital: boolean };

/** The made-to-measure extra as stored: whole øre, never negative; anything else counts as none. */
const extraOre = (v: number | null | undefined) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : 0);

const namedColours = (colours: ({ name?: string | null; priceOre?: number | null } | null)[] | null | undefined) => (colours ?? []).filter((c): c is { name: string; priceOre?: number | null } => Boolean(c?.name?.trim()));

/** Each colour's own price by its name. Should two colours share a name, the first decides, as it does when a cart line is matched to a colour. */
function colourPricesOf(colours: { name: string; priceOre?: number | null }[]): Record<string, number> {
  const seen = new Set<string>();
  const out: Record<string, number> = {};
  for (const c of colours) {
    if (seen.has(c.name)) continue;
    seen.add(c.name);
    const own = colourPriceOre(c.priceOre);
    if (own !== undefined) out[c.name] = own;
  }
  return out;
}

export async function getCheckoutProducts(slugs: string[]): Promise<Map<string, CheckoutProduct>> {
  const rows = await client
    .withConfig({ useCdn: false })
    .fetch<{ slug: string; name: string | null; priceOre: number | null; stock: number | null; sizing?: string | null; sizes?: { label?: string | null; stock?: number | null; priceOre?: number | null }[] | null; tailored?: boolean | null; tailoredExtraOre?: number | null; trackStock?: boolean | null; weightGrams?: number | null; digital?: boolean | null; colours?: ({ name?: string | null; priceOre?: number | null } | null)[] | null }[]>(
      `*[_type == "product" && visible != false && slug.current in $slugs]{ "slug": slug.current, "name": name[_key == "en"][0].value, priceOre, stock, sizing, "sizes": sizes[]{ label, stock, priceOre }, tailored, tailoredExtraOre, trackStock, weightGrams, digital, "colours": colors[defined(hex)]{ "name": name[_key == "en"][0].value, priceOre } }`,
      { slugs },
    );
  return new Map(
    rows.map((r) => [
      r.slug,
      {
        name: r.name ?? r.slug,
        priceOre: r.priceOre ?? 0,
        stock: r.stock ?? 0,
        sizing: (r.sizing === "sizes" || r.sizing === "none" ? r.sizing : "measurements") as Sizing,
        sizes: (r.sizes ?? []).filter((s) => s?.label).map((s) => ({ label: s.label!, stock: s.stock ?? 0, ...(colourPriceOre(s.priceOre) ? { priceOre: colourPriceOre(s.priceOre) } : {}) })),
        tailored: r.sizing === "sizes" && r.tailored === true,
        trackStock: r.trackStock !== false,
        tailoredExtraOre: r.sizing === "sizes" && r.tailored === true ? extraOre(r.tailoredExtraOre) : 0,
        colours: namedColours(r.colours).map((c) => c.name),
        colourPrices: colourPricesOf(namedColours(r.colours)),
        weightGrams: r.digital === true ? 0 : gramsOf(r.weightGrams),
        digital: r.digital === true,
      },
    ]),
  );
}

type RawRules = {
  shippingOre?: number | null;
  freeShippingFromOre?: number | null;
  shippingRates?: unknown;
  shippingZones?: { name?: string | null; countries?: string[] | null; regions?: string[] | null; shippingOre?: number | null; freeShippingFromOre?: number | null; rates?: unknown }[] | null;
  shipsTo?: string[] | null;
};

export async function getShippingRules(): Promise<ShippingRules> {
  const s = await client.withConfig({ useCdn: false }).fetch<RawRules | null>(`*[_id == "siteSettings"][0]{ shippingOre, freeShippingFromOre, shippingRates, shippingZones, shipsTo }`);
  return {
    shippingOre: s?.shippingOre ?? DEFAULT_RULES.shippingOre,
    freeShippingFromOre: s?.freeShippingFromOre ?? DEFAULT_RULES.freeShippingFromOre,
    rates: cleanBands(s?.shippingRates),
    zones: (s?.shippingZones ?? [])
      // A zone holds countries, single states (lib/regions.ts), or both.
      .filter((z) => z && typeof z.shippingOre === "number" && ((z.countries ?? []).length > 0 || (z.regions ?? []).length > 0))
      .map((z) => ({ name: z.name ?? "", countries: (z.countries ?? []).map((c) => c.trim()).filter(Boolean), regions: (z.regions ?? []).filter((r) => ALL_REGION_KEYS.has(r)), shippingOre: z.shippingOre!, freeShippingFromOre: z.freeShippingFromOre ?? null, rates: cleanBands(z.rates) })),
    shipsTo: (s?.shipsTo ?? []).map((c) => c.trim()).filter(Boolean),
  };
}

/** The countries offered in the checkout: from settings, else the built-in list. */
export const DEFAULT_SHIPS_TO = ["Norway", "Sweden", "Denmark", "Finland", "Germany", "United Kingdom"];
type ShipsToRaw = { shipsTo?: string[] | null; everywhere?: boolean | null; except?: string[] | null; zoneCountries?: (string | null)[] | null } | null;
const offered = (data: unknown) => {
  const d = (data ?? {}) as NonNullable<ShipsToRaw>;
  const clean = (l?: (string | null)[] | null) => (l ?? []).map((c) => (c ?? "").trim()).filter(Boolean);
  return countriesOffered({ everywhere: d.everywhere === true, listed: clean(d.shipsTo), except: clean(d.except), zoneCountries: clean(d.zoneCountries), fallback: DEFAULT_SHIPS_TO });
};
export async function getShipsTo(): Promise<string[]> {
  const { data } = await sanityFetch({ query: SHIPS_TO_QUERY, stega: false, tags: [CONTENT_TAG] });
  return offered(data);
}
const SHIPS_TO_QUERY = defineQuery(`*[_id == "siteSettings"][0]{ shipsTo, "everywhere": shipsEverywhere, "except": shipsExcept, "zoneCountries": shippingZones[].countries[] }`);

/** Whether the checkout offers this country, checked by the payment routes so a country left out can't be bought to by hand. */
export async function shipsToCountry(country: string | null | undefined): Promise<boolean> {
  if (!country) return false;
  // Read fresh, like the shipping prices: a country just taken off the list is refused at once.
  const data = await client.withConfig({ useCdn: false }).fetch<ShipsToRaw>(SHIPS_TO_QUERY);
  return offered(data).some((c) => sameCountry(c, country));
}

/** What a made-to-measure product asks the customer for, and the size guide under it. */
export type SizingSettings = { fields: { label: string; hint: string }[]; sizeGuide: string };
export const DEFAULT_MEASUREMENTS = { en: ["Bust", "Waist", "Hips", "Height"], no: ["Byste", "Midje", "Hofter", "Høyde"] };
const SIZING_QUERY = defineQuery(`*[_id == "siteSettings"][0]{ "fields": measurementFields[]{ "label": ${L("label")}, "hint": ${L("hint")} }, "sizeGuide": ${L("sizeGuide")} }`);

export async function getSizingSettings(): Promise<SizingSettings> {
  const lang = await getLanguage();
  const { data } = await sanityFetch({ query: SIZING_QUERY, params: { lang }, stega: false, tags: [CONTENT_TAG] });
  const d = (data ?? {}) as { fields?: { label?: string | null; hint?: string | null }[] | null; sizeGuide?: string | null };
  const fields = (d.fields ?? []).filter((f) => f?.label).map((f) => ({ label: f.label!, hint: f.hint ?? "" }));
  return { fields: fields.length ? fields : DEFAULT_MEASUREMENTS[lang].map((label) => ({ label, hint: "" })), sizeGuide: d.sizeGuide ?? "" };
}

// ---- pages ------------------------------------------------------------------------------------

const HOME_QUERY = defineQuery(`*[_id == "homePage"][0]{
  "hero": { "videoSrc": coalesce(hero.video.asset->url, hero.videoUrl), "logoPosition": hero.logoPosition, "intro": ${L("hero.intro")}, "videoFit": { "scale": hero.videoScale, "x": hero.videoX, "y": hero.videoY } },
  "productsTitle": ${L("productsTitle")},
  productRows,
  "values": { "title": ${L("values.title")}, "intro": ${L("values.intro")},
    "items": values.items[]{ "title": ${L("title")}, "description": ${L("description")}, "image": ${IMG("image")} } }
}`);

export type HomeHero = { /** An uploaded or linked video; `undefined` means the site's built-in one. */ videoSrc?: string; /** How the uploaded video sits in the hero, from the media editor. */ videoFit?: MediaTransform; logoPosition: "left" | "center"; /** The text at the foot of the hero, written in the dashboard; empty means the standard words. */ intro: string };

export async function getHomePage(): Promise<{ hero: HomeHero; productsTitle: string; /** Rows of products on the front page; 1 is the sliding row. */ productRows: FrontRows; values: { title: string; intro: string; items: ScrollyValue[] } }> {
  const lang = await getLanguage();
  const { data } = await sanityFetch({ query: HOME_QUERY, params: { lang }, stega: false, tags: [CONTENT_TAG] });
  const d = (data ?? {}) as { hero?: { videoSrc?: string | null; logoPosition?: string | null; intro?: string | null; videoFit?: { scale?: number | null; x?: number | null; y?: number | null } | null } | null; productsTitle?: string | null; productRows?: unknown; values?: { title?: string | null; intro?: string | null; items?: { title?: string | null; description?: string | null; image?: RawImage | null }[] | null } | null };
  return {
    hero: { videoSrc: d.hero?.videoSrc ?? undefined, videoFit: d.hero?.videoSrc ? parseTransform(d.hero?.videoFit) : undefined, logoPosition: d.hero?.logoPosition === "center" ? "center" : "left", intro: (d.hero?.intro ?? "").trim() },
    productsTitle: d.productsTitle ?? "All items",
    productRows: frontRows(d.productRows),
    values: {
      title: d.values?.title ?? "Values",
      intro: d.values?.intro ?? "",
      items: (d.values?.items ?? []).filter((v) => v?.image?.src).map((v) => ({ title: v.title ?? "", description: v.description ?? "", image: toImage(v.image!, v.title ?? "") })),
    },
  };
}

type Block = { children?: { text?: string }[] };
const paragraphs = (blocks: Block[] | null | undefined) => (blocks ?? []).map((b) => (b.children ?? []).map((c) => c.text ?? "").join("")).filter(Boolean);

const FAQ_QUERY = defineQuery(`*[_type == "faqItem"] | order(order asc){ "title": ${L("question")}, "answer": ${L("answer")}, "image": ${IMG("image")} }`);

export async function getFaq(): Promise<DropdownListItem[]> {
  const lang = await getLanguage();
  const { data } = await sanityFetch({ query: FAQ_QUERY, params: { lang }, stega: false, tags: [CONTENT_TAG] });
  return ((data ?? []) as { title?: string | null; answer?: Block[] | null; image?: RawImage | null }[]).map((f) => ({
    title: f.title ?? "",
    content: paragraphs(f.answer),
    ...(f.image?.src ? { image: toImage(f.image, "") } : {}),
  }));
}

const POLICY_QUERY = defineQuery(`*[_type == "policyPage" && page == $page][0]{ "title": ${L("title")}, "intro": ${L("intro")}, "body": ${L("body")} }`);

export type PolicyContent = { title: string; intro: string; items: DropdownListItem[] };

/**
 * Policy text is paragraphs in the editor. A paragraph written as "Heading — text" becomes a
 * collapsible section with that heading, which is how the page has always been laid out.
 */
export async function getPolicy(page: string): Promise<PolicyContent | null> {
  const lang = await getLanguage();
  const { data } = await sanityFetch({ query: POLICY_QUERY, params: { page, lang }, stega: false, tags: [CONTENT_TAG] });
  if (!data) return null;
  const d = data as { title?: string | null; intro?: string | null; body?: Block[] | null };
  const items = paragraphs(d.body).map((p, i) => {
    const m = p.match(/^(.{1,80}?)\s+[—–-]\s+([\s\S]+)$/);
    return m ? { title: m[1], content: m[2] } : { title: `${i + 1}`, content: p };
  });
  return { title: d.title ?? "", intro: d.intro ?? "", items };
}

/** The shop's categories, in the owner's order (Dashboard → Categories). */
export async function getCategories(): Promise<Category[]> {
  const { data } = await sanityFetch({ query: `*[_id == "siteSettings"][0].categories`, stega: false, tags: [CONTENT_TAG] });
  return parseCategories(data);
}

const SETTINGS_QUERY = defineQuery(`*[_id == "siteSettings"][0]{ siteName, "announcement": ${L("announcement")}, "signUpTitle": ${L("signUpTitle")}, "signUpText": ${L("signUpText")}, "signUpButton": ${L("signUpButton")}, "signUpDoneTitle": ${L("signUpDoneTitle")}, "signUpDoneText": ${L("signUpDoneText")}, "footerText": ${L("footerText")}, instagram, contactEmail, "signUpImage": signUpImage.asset->url, "footerImage": footerImage.asset->url, "signUpImageFit": signUpImage{ scale, x, y }, "footerImageFit": footerImage{ scale, x, y } }`);

export type SiteCopy = {
  siteName: string; announcement: string; signUpTitle: string; signUpText: string; signUpButton: string; /** What the banner says after a sign-up; empty means the standard words. */ signUpDoneTitle: string; signUpDoneText: string; footerText: string; instagram: string; contactEmail: string;
  /** Uploaded background photos; `undefined` means the built-in one. */
  signUpImage?: string; footerImage?: string;
  /** How the uploaded photos sit in their banners, from the media editor. */
  signUpImageFit?: MediaTransform; footerImageFit?: MediaTransform;
};

/** The maintenance (coming-soon) page's words from Dashboard → Maintenance mode, in the shop's language; empty means the standard words. */
export async function getComingSoonCopy(): Promise<{ title: string; text: string }> {
  const lang: Lang = await getLanguage();
  const { data } = await sanityFetch({ query: `*[_id == "siteSettings"][0]{ "title": ${L("comingSoonTitle")}, "text": ${L("comingSoonText")} }`, params: { lang }, stega: false, tags: [CONTENT_TAG] });
  const d = (data ?? {}) as { title?: string | null; text?: string | null };
  return { title: d.title?.trim() ?? "", text: d.text?.trim() ?? "" };
}

export async function getSiteCopy(): Promise<SiteCopy> {
  const lang: Lang = await getLanguage();
  const { data } = await sanityFetch({ query: SETTINGS_QUERY, params: { lang }, stega: false, tags: [CONTENT_TAG] });
  const d = (data ?? {}) as Partial<Record<Exclude<keyof SiteCopy, "signUpImageFit" | "footerImageFit">, string | null>> & { signUpImageFit?: RawImage | null; footerImageFit?: RawImage | null };
  return {
    siteName: d.siteName ?? "Flöra",
    announcement: d.announcement ?? "",
    signUpTitle: d.signUpTitle ?? "Join the family",
    signUpText: d.signUpText ?? "",
    signUpButton: d.signUpButton ?? "Sign up",
    signUpDoneTitle: d.signUpDoneTitle?.trim() ?? "",
    signUpDoneText: d.signUpDoneText?.trim() ?? "",
    footerText: d.footerText ?? "",
    instagram: d.instagram ?? "https://www.instagram.com/prosject.flora",
    contactEmail: d.contactEmail ?? "",
    signUpImage: d.signUpImage ?? undefined,
    footerImage: d.footerImage ?? undefined,
    signUpImageFit: d.signUpImage ? parseTransform(d.signUpImageFit) : undefined,
    footerImageFit: d.footerImage ? parseTransform(d.footerImageFit) : undefined,
  };
}

// ---- about & vintage --------------------------------------------------------------------------

const ABOUT_QUERY = defineQuery(`*[_id == "aboutPage"][0]{ "title": ${L("title")}, "intro": ${L("intro")}, "body": ${L("body")}, "image": ${IMG("image")} }`);
export type AboutContent = { title: string; intro: string; paragraphs: string[]; image?: SiteImage };

export async function getAboutPage(): Promise<AboutContent | null> {
  const lang = await getLanguage();
  const { data } = await sanityFetch({ query: ABOUT_QUERY, params: { lang }, stega: false, tags: [CONTENT_TAG] });
  const d = data as { title?: string | null; intro?: string | null; body?: Block[] | null; image?: RawImage | null } | null;
  if (!d) return null;
  return { title: d.title ?? "About", intro: d.intro ?? "", paragraphs: paragraphs(d.body), ...(d.image?.src ? { image: toImage(d.image, "") } : {}) };
}

const VINTAGE_CARD_QUERY = defineQuery(`*[_id == "siteSettings"][0].vintageCard`);
/** How the vintage product page shows the piece (see vintage-card-shared.ts); set on the dashboard. */
export async function getVintageCard(): Promise<VintageCardSetting> {
  const { data } = await sanityFetch({ query: VINTAGE_CARD_QUERY, stega: false, tags: [CONTENT_TAG] });
  return parseVintageCard((data ?? null) as { variant?: unknown; sheetBack?: unknown; depth?: unknown } | null);
}

const VINTAGE_PAGE_QUERY = defineQuery(`*[_id == "vintagePage"][0]{ "title": ${L("title")}, "intro": ${L("intro")}, "emptyText": ${L("emptyText")}, "image": ${IMG("image")} }`);
export type VintageContent = { title: string; intro: string; emptyText: string; image?: SiteImage };

export async function getVintagePage(): Promise<VintageContent> {
  const lang = await getLanguage();
  const { data } = await sanityFetch({ query: VINTAGE_PAGE_QUERY, params: { lang }, stega: false, tags: [CONTENT_TAG] });
  const d = (data ?? {}) as { title?: string | null; intro?: string | null; emptyText?: string | null; image?: RawImage | null };
  return {
    title: d.title ?? "Vintage",
    intro: d.intro ?? "",
    emptyText: d.emptyText ?? (lang === "no" ? "Ingen vintageplagg til salgs akkurat nå." : "No vintage pieces for sale right now."),
    ...(d.image?.src ? { image: toImage(d.image, "") } : {}),
  };
}
