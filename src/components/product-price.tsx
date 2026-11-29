"use client";

import { useColourChoice } from "./product-colour";
import { useT } from "./i18n-provider";
import { priceFor, priceRange, struckPrice } from "@/lib/colour-prices";
import { formatNok } from "@/lib/money";
import type { Product } from "@/lib/catalog-types";

/*
 * The price on a product page. It follows the colour chosen, since a colour can cost something
 * else than the piece does (lib/colour-prices.ts); until one is chosen, a piece whose colours cost
 * differently shows its lowest price as "from". The previous price is struck through next to it
 * only when it is higher than the price shown. What is charged is worked out on the server by the
 * same rule.
 */
export default function ProductPrice({ product }: { product: Pick<Product, "priceOre" | "compareAtPriceOre" | "colors"> }) {
  const t = useT();
  const chosen = useColourChoice()?.colour ?? null;
  const colours = product.colors.filter((c) => c.id);
  const decided = colours.length <= 1 || colours.some((c) => c.id === chosen);
  const { fromOre, varies } = priceRange(product);
  const shownOre = decided ? priceFor(product, chosen) : fromOre;
  const struck = struckPrice(product.compareAtPriceOre, shownOre);
  return (
    <>
      <span aria-live="polite">{!decided && varies ? t("product.from", { price: formatNok(shownOre) }) : formatNok(shownOre)}</span>
      {struck !== undefined && <s className="text-[#c7c7c7]">{formatNok(struck)}</s>}
    </>
  );
}
