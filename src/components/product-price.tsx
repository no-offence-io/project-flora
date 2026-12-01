"use client";

import { TAILORED, useColourChoice } from "./product-colour";
import { useT } from "./i18n-provider";
import { rangeFor, struckPrice } from "@/lib/colour-prices";
import { formatNok } from "@/lib/money";
import type { Product } from "@/lib/catalog-types";

/*
 * The price on a product page. It follows the colour and the size chosen, since either can cost
 * something else than the piece does (lib/colour-prices.ts); until they are chosen, a piece whose
 * colours or sizes cost differently shows its lowest price as "from". The previous price is struck through next to it
 * only when it is higher than the price shown. What is charged is worked out on the server by the
 * same rule.
 */
export default function ProductPrice({ product }: { product: Pick<Product, "priceOre" | "compareAtPriceOre" | "colors" | "sizing" | "sizes" | "trackStock" | "tailored" | "tailoredExtraOre"> }) {
  const t = useT();
  const choice = useColourChoice();
  // What it can still cost given what is chosen so far (Tailored: the price made to measure). One
  // price once nothing is left open that changes it; else the lowest, as "from".
  const { fromOre, varies } = rangeFor(product, { colour: choice?.colour ?? null, size: choice?.size === TAILORED ? "tailored" : (choice?.size ?? null) });
  const struck = struckPrice(product.compareAtPriceOre, fromOre);
  return (
    <>
      <span aria-live="polite">{varies ? t("product.from", { price: formatNok(fromOre) }) : formatNok(fromOre)}</span>
      {struck !== undefined && <s className="text-[#c7c7c7]">{formatNok(struck)}</s>}
    </>
  );
}
