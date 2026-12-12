import ProductOptions from "./product-options";
import { CareInstructions } from "./care-icons";
import ProductPrice from "./product-price";
import RichText from "./rich-text";
import { isSoldOut, type Product } from "@/lib/catalog-types";
import type { SizingSettings } from "@/lib/catalog";

/** Title, price, description, specifications, Add To Cart and care instructions from the Figma product page. */
export default function ProductDetails({ product, sizing, soldOutLabel, className = "" }: { product: Product; sizing: SizingSettings; soldOutLabel: string; className?: string }) {
  return (
    <div
      className={`flex flex-col gap-[120px] px-[24px] text-black md:min-w-0 md:flex-1 md:justify-between md:gap-[24px] md:py-[42px] md:pr-[42px] md:pl-[60px] ${className}`}
    >
      <div className="flex flex-col gap-[24px]">
        {/* Desktop: the name is 60px where the column has room, and shrinks with a narrow column (a tablet held upright) so a long word stays inside it. */}
        <div className="@container flex flex-col gap-[8px] md:gap-[24px]">
          <h1 className="m-0 font-americana text-big-header-mobile break-words capitalize md:text-[length:min(60px,13.5cqw)] md:leading-none">{product.name}</h1>
          <p className="flex items-center gap-[12px] font-gotham text-paragraph">
            <ProductPrice product={product} />
            {isSoldOut(product) && <span className="text-black/50">{soldOutLabel}</span>}
          </p>
        </div>
        {product.descriptionRich ? (
          <RichText value={product.descriptionRich} className="w-[312px] max-w-full font-gotham text-paragraph text-black/70" />
        ) : (
          <p className="w-[312px] max-w-full whitespace-pre-line font-gotham text-paragraph text-black/70">{product.description}</p>
        )}
      </div>

      <div className="flex flex-col gap-[42px] md:gap-[24px]">
        <div className="flex flex-col gap-[24px]">
          <ProductOptions product={product} sizing={sizing} specs={product.specs} />
        </div>
        <CareInstructions layout="responsive" care={product.care} className="text-black/50 md:text-black" />
      </div>
    </div>
  );
}
