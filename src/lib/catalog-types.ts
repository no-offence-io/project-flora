import type { ProductColor, SlideshowProduct } from "@/components/products-slideshow";
import { parseTransform, type MediaTransform } from "./media-transform";
import { formatNok } from "@/lib/money";
import type { CareRow } from "./care";
import { priceRange, struckPrice } from "./colour-prices";
import type { RichBlock } from "./rich-text";

/*
 * The catalogue's shape as the components consume it. Content lives in Sanity (see ./catalog.ts for
 * the queries); this file has no server dependencies so client components can share the types.
 */

export type ProductSpec = {
  label: string;
  value?: string;
  /** Render the value in black instead of 50% black (the colour / collection row). */
  emphasis?: boolean;
  /** Mobile shows this row as an expandable accordion item. */
  expandable?: boolean;
  /** The Figma mobile layout omits this row. */
  hideOnMobile?: boolean;
};


/** How a product is sized: made to the customer's measurements (the default), a fixed size list, or one size. */
/** A picture the site draws in a box of its own shape, with how it sits there (see media-transform.ts). */
export type SiteImage = { src: string; alt: string } & MediaTransform;
/** A product photo; `key` ties it to the colours that show it. */
export type ProductImage = SiteImage & { key?: string };

/** From a GROQ image projection (`src`, `alt`, `scale`, `x`, `y`) to a SiteImage; `alt` falls back to the given text. */
export function toImage(raw: { src?: string | null; alt?: string | null; scale?: number | null; x?: number | null; y?: number | null }, alt: string): SiteImage {
  return { src: raw.src ?? "", alt: raw.alt ?? alt, ...parseTransform(raw) };
}

export type Sizing = "measurements" | "sizes" | "none";
export type VintageLayout = "card" | "plain";
export type ProductSize = { label: string; stock: number; /** What this size costs when that is not what the product costs (øre). */ priceOre?: number };

export type Product = {
  slug: string;
  /** The ids of the shop categories it is in (lib/categories.ts); their names in each language are in settings. */
  categories: string[];
  /** The first of them: its main category. */
  category: string;
  /** Words a customer might search for that are not in its name. Never shown, only searched. */
  tags: string[];
  name: string;
  sizing: Sizing;
  /** Only meaningful when `sizing` is "sizes"; each size carries its own stock. */
  sizes: ProductSize[];
  /**
   * With `sizing` "sizes": the customer may choose "made to measure" instead of a size. Such a piece
   * is made to order, so it neither needs nor uses a size's stock.
   */
  tailored: boolean;
  /**
   * False for a piece whose stock isn't counted (made to order, or simply not worth counting): it is
   * never sold out, has no limit in the cart, and paid orders count nothing down.
   */
  trackStock: boolean;
  /** Added to the price for a made-to-measure piece, in øre; 0 for none. */
  tailoredExtraOre: number;
  /** One-of-a-kind pieces shown on the Vintage page instead of the shop. */
  vintage: boolean;
  /** A vintage piece's own page: the turning 3D card at the top, or the normal product layout. */
  vintageLayout: VintageLayout;
  /** Animated GIF made in the admin, for newsletters. */
  gif?: string;
  /** Unit price in øre (1/100 NOK), VAT included. Never sent from the client — checkout re-reads it. */
  priceOre: number;
  /** Previous price in øre for sale items. */
  compareAtPriceOre?: number;
  /** Units available; checkout refuses quantities above this and each paid order counts it down. */
  stock: number;
  description: string;
  /** The description with its formatting, when it still says what `description` says (lib/rich-text.ts). */
  descriptionRich?: RichBlock[];
  colors: ProductColor[];
  images: ProductImage[];
  specs: ProductSpec[];
  /** Its care lines as made in the dashboard (lib/care.ts): a symbol each, and a text in the visitor's language where one was written. */
  care: CareRow[];
};

/** Lifestyle photos shown under a product; not editable content, so they stay with the code. `alt` is a dictionary key (i18n.ts). */
export const LIFESTYLE_PHOTOS = [
  { src: "/dropdown/related-product.jpg", alt: "lifestyle.cave" },
  { src: "/product/lifestyle-fabric-wave.jpg", alt: "lifestyle.fabric" },
  { src: "/menu/menu-bg.jpg", alt: "lifestyle.ledge" },
  { src: "/product/lifestyle-lying-tiles.jpg", alt: "lifestyle.tiles" },
  { src: "/product/lifestyle-cave-doorway.jpg", alt: "lifestyle.doorway" },
] as const;

/** Nothing left to sell: all sizes empty, or the single stock number at zero. */
export function isSoldOut(product: Pick<Product, "sizing" | "sizes" | "stock"> & { tailored?: boolean; trackStock?: boolean }): boolean {
  if (product.trackStock === false) return false;
  // Made to measure is made to order: it can always be bought, whatever the standard sizes say.
  if (product.sizing === "sizes") return !product.tailored && product.sizes.every((s) => s.stock <= 0);
  return product.stock <= 0;
}

export function toSlideshowProduct(product: Product): SlideshowProduct {
  // A piece whose colours cost differently is shown at its lowest price, as "from".
  const { fromOre, varies } = priceRange(product);
  const struck = struckPrice(product.compareAtPriceOre, fromOre);
  return {
    id: product.slug,
    soldOut: isSoldOut(product),
    name: product.name,
    price: formatNok(fromOre),
    ...(varies ? { priceFrom: true } : {}),
    compareAtPrice: struck !== undefined ? formatNok(struck) : undefined,
    colors: product.colors,
    image: product.images[0],
    images: product.images,
    href: `/shop/${product.slug}`,
  };
}
