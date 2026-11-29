import Image from "next/image";
import ColourList from "@/components/admin/colour-list";
import ShowWhen from "@/components/admin/show-when";
import CategoryPicker from "@/components/admin/category-picker";
import SafeForm from "@/components/admin/safe-form";
import { NewPhotos, PhotoGrid, ProductPhotos } from "@/components/admin/product-photos";
import { deleteProduct, makeGif, removeGif, saveProduct } from "@/app/admin/(app)/actions";
import { ImageField, productFrames } from "@/components/admin/media-field";
import { Bilingual, Button, Card, Checkbox, Input, Labelled, Muted, QUIET_NORWEGIAN, Select, Subheading } from "@/components/admin/ui";
import RichTextEditor from "@/components/admin/rich-text-editor";
import { cleanRich, matches, richFromPlain } from "@/lib/rich-text";
import SizingChoice from "@/components/admin/sizing-choice";
import { getText, type LocalizedString } from "@/lib/admin/localized";
import { oreToKroner } from "@/lib/admin/sanity";
import { categoriesOf, type Category } from "@/lib/categories";
import TagInput from "@/components/admin/tag-input";

export type ProductDoc = {
  _id: string;
  name?: LocalizedString;
  slug?: { current?: string };
  category?: string;
  categories?: string[];
  tags?: string[];
  description?: LocalizedString;
  descriptionRich?: { _key: string; value?: unknown }[];
  priceOre?: number;
  compareAtPriceOre?: number;
  stock?: number;
  visible?: boolean;
  images?: { _key: string; asset?: { _ref: string }; url?: string; alt?: LocalizedString | null; scale?: number | null; x?: number | null; y?: number | null }[];
  sizing?: string;
  tailored?: boolean;
  tailoredExtraOre?: number;
  trackStock?: boolean;
  weightGrams?: number | null;
  sizes?: { _key: string; label?: string; stock?: number }[];
  gif?: string | null;
  gifSources?: string[];
  vintage?: boolean;
  vintageLayout?: string;
  colors?: { _key: string; name?: LocalizedString; hex?: string; priceOre?: number | null; photoKeys?: string[] | null; image?: { _ref: string; url: string; alt?: LocalizedString | null; scale?: number | null; x?: number | null; y?: number | null } | null }[];
  specs?: { _key: string; label?: LocalizedString; value?: LocalizedString; emphasis?: boolean; expandable?: boolean; hideOnMobile?: boolean }[];
};

/** The admin's view of a product: images, colours and their photos resolved to URLs for the previews. */
export const PRODUCT_ADMIN_PROJECTION = `{
  ...,
  "images": images[]{ _key, asset, alt, scale, x, y, "url": asset->url },
  "sizes": sizes[]{ _key, label, stock },
  "gif": gif.asset->url,
  "gifSources": array::compact([images[0].asset->url] + colors[].image.asset->url),
  "colors": colors[]{ _key, name, hex, priceOre, photoKeys, "image": select(defined(image.asset) => { "_ref": image.asset._ref, "url": image.asset->url, "alt": image.alt, "scale": image.scale, "x": image.x, "y": image.y }) },
  "specs": specs[]{ _key, label, value, emphasis, expandable, hideOnMobile }
}`;


/** The description to start the editor with: its formatted version while that still says what the plain text says, else the plain text as paragraphs. */
function descriptionFor(p: ProductDoc | null, lang: "en" | "no") {
  const plain = getText(p?.description, lang);
  const rich = cleanRich(p?.descriptionRich?.find((d) => d._key === lang)?.value);
  return matches(rich, plain) ? rich : richFromPlain(plain);
}

/**
 * The product editor. Two columns on a computer, so the page stays short: what the product is and
 * how it looks on the left; price, stock, sizes and details on the right. A Save bar stays in view at
 * the bottom. Fields that don't apply to the choices made are hidden, not just explained.
 *
 * A product is written once. Its texts are shown as they are in both languages unless Norwegian
 * versions are asked for ("Write Norwegian versions too"), which brings out a Norwegian box next to
 * each text. Norwegian texts from before are kept while hidden, and let go by the save action when
 * the English they translated is changed (see withoutStaleNorwegian).
 */
export default function ProductForm({ product, categories }: { product: ProductDoc | null; /** The shop's categories as they are now. */ categories: Category[] }) {
  const p = product;
  const offered = categories;
  const photos = (p?.images ?? []).filter((img) => img.asset?._ref && img.url);
  const sizeSlots = [...(p?.sizes ?? []), null, null];
  const sizing = p?.sizing === "sizes" ? (p.tailored ? "both" : "sizes") : p?.sizing === "none" ? "none" : "measurements";
  const sized = sizing === "sizes" || sizing === "both";
  const counted = p?.trackStock !== false;
  const specSlots = [...(p?.specs ?? []), null];
  const hasNorwegian = Boolean(getText(p?.description, "no")) || (p?.specs ?? []).some((row) => getText(row.label, "no") || getText(row.value, "no"));

  return (
    <SafeForm action={saveProduct} also={{ gif: makeGif, removeGif, delete: deleteProduct }} className="group/product flex flex-col gap-[24px]">
      <ProductPhotos saved={photos.map((img) => ({ key: img._key, ref: img.asset!._ref, url: img.url! }))}>
      {p && <input type="hidden" name="id" value={p._id} />}

      <div className="grid items-start gap-[24px] lg:grid-cols-2 lg:gap-[24px]">
        {/* What it is, and how it looks */}
        <div className="flex min-w-0 flex-col gap-[24px]">
          <Card>
            <Subheading>Name & description</Subheading>
            <div className="h-px w-full bg-black/25" />
            <div className="flex flex-col gap-[24px]">
              <Labelled label="Name" hint="Product names are always in English — the same on the Norwegian site.">
                <Input name="name.en" defaultValue={getText(p?.name, "en")} required />
              </Labelled>
              <div className="grid gap-[24px] md:grid-cols-2">
                <Labelled label="Web address" hint="Lowercase letters, numbers and dashes. Changing it breaks old links.">
                  <Input name="slug" defaultValue={p?.slug?.current ?? ""} required pattern="[a-z0-9\-]+" title="Lowercase letters, numbers and dashes, e.g. wrap-skirt" />
                </Labelled>
                <CategoryPicker categories={offered} values={categoriesOf(p)} />
              </div>
              {/* Not a <label>: tapping the text would otherwise press the first button in the toolbar. */}
              <div className="flex min-w-0 flex-col gap-[6px]">
                <span className="font-gotham text-[11px] leading-normal text-black">Description</span>
                <RichTextEditor name="descriptionRich.en" label="Description" initial={descriptionFor(p, "en")} />
                <span className="font-gotham text-[11px] leading-normal text-black/50">Select words and tap B for bold, or start a list or a heading. Text pasted from your old shop keeps its bold and lists.</span>
              </div>
              <div className={QUIET_NORWEGIAN}>
                <div className="flex min-w-0 flex-col gap-[6px]">
                  <span className="font-gotham text-[11px] leading-normal text-black">Description, Norsk</span>
                  <RichTextEditor name="descriptionRich.no" label="Description, Norsk" initial={descriptionFor(p, "no")} />
                  <span className="font-gotham text-[11px] leading-normal text-black/50">Leave empty to show the English.</span>
                </div>
              </div>
              <label className="flex cursor-pointer items-start gap-[10px] font-gotham text-paragraph text-black">
                <input type="checkbox" name="showNorwegian" className="show-norwegian mt-[1px] h-[18px] w-[18px] shrink-0 accent-black" />
                <span className="flex min-w-0 flex-col">
                  Write Norwegian versions too
                  <span className="text-[11px] leading-normal text-black/50">
                    Not needed. Without them, the Norwegian shop shows these texts as you wrote them.
                    {hasNorwegian && " This product has Norwegian texts from before: each one is removed when you change the text it translates, so the Norwegian shop never shows an outdated one."}
                  </span>
                </span>
              </label>
              <TagInput values={p?.tags ?? []} />
              <Checkbox name="vintage" label="Vintage piece — shown on the Vintage page instead of the shop" defaultChecked={p?.vintage === true} />
              <ShowWhen field="vintage" values={["on"]} initial={p?.vintage === true}>
                <Labelled label="Vintage page layout" hint="The 3D card is the turning card at the top of the page (set up under Vintage card); the normal layout is the page every other product has.">
                  <Select name="vintageLayout" defaultValue={p?.vintageLayout === "plain" ? "plain" : "card"}>
                    <option value="card">3D card at the top</option>
                    <option value="plain">Normal product page, no 3D card</option>
                  </Select>
                </Labelled>
              </ShowWhen>
            </div>
          </Card>

          <Card>
            <Subheading>Photos</Subheading>
            <div className="h-px w-full bg-black/25" />
            {/* A gallery of small tiles, so twenty photos are still one screen. Tap one for its Edit view (place it, swap it, name it, remove it); the arrows change the order, and the first is the thumbnail. */}
            {photos.length ? (
              <PhotoGrid
                items={photos.map((img, i) => ({
                  key: img._key,
                  node: (
                    <>
                      <input type="hidden" name="imageKey" value={img._key} />
                      <ImageField compact name={`image_${img._key}`} label={`photo ${i + 1}`} current={{ _ref: img.asset!._ref, url: img.url!, alt: img.alt, scale: img.scale, x: img.x, y: img.y }} frames={productFrames(p?.vintage === true)} />
                    </>
                  ),
                }))}
              />
            ) : (
              <Muted>No photos yet.</Muted>
            )}
            <NewPhotos />
          </Card>

          <Card>
            <Subheading>Colours</Subheading>
            <div className="h-px w-full bg-black/25" />
            <Muted>Only for a piece that comes in more than one colour. For each colour, tap the photos that show it, or add a new photo right there; the colour dot and the name fill in by themselves. A colour can have its own price. Customers then choose a colour on the product page, and the order says which.</Muted>
            <ColourList photos={photos.map((img) => ({ key: img._key, ref: img.asset!._ref, url: img.url! }))} saved={p?.colors ?? []} />
          </Card>
        </div>

        {/* What it costs, how many, how it is sized, and the details */}
        <div className="flex min-w-0 flex-col gap-[24px]">
          <Card>
            <Subheading>Price & stock</Subheading>
            <div className="h-px w-full bg-black/25" />
            <div className="flex flex-col gap-[24px]">
              <div className="grid gap-[24px] md:grid-cols-2">
                <Labelled label="Price (kr, VAT included)">
                  <Input name="price" inputMode="decimal" defaultValue={oreToKroner(p?.priceOre)} required pattern="\d+([.,]\d{1,2})?" title="A price in kroner, e.g. 890" />
                </Labelled>
                <Labelled label="Previous price (kr), if on sale" hint="Leave empty unless on sale. Shown struck through.">
                  <Input name="compareAtPrice" inputMode="decimal" defaultValue={oreToKroner(p?.compareAtPriceOre)} pattern="\d+([.,]\d{1,2})?" title="A price in kroner, higher than the price" />
                </Labelled>
              </div>
              <Labelled label="Stock">
                <Select name="trackStock" defaultValue={counted ? "on" : "off"}>
                  <option value="on">Count stock — sold out at zero</option>
                  <option value="off">Don&apos;t count stock — always available</option>
                </Select>
              </Labelled>
              <ShowWhen field="trackStock" values={["on"]} initial={counted} disable>
                <ShowWhen field="sizing" values={["measurements", "none"]} initial={!sized} disable>
                  <Labelled label="In stock" hint="Counts down by itself with every paid order.">
                    <Input name="stock" type="number" min={0} step={1} defaultValue={p?.stock ?? 0} required />
                  </Labelled>
                </ShowWhen>
                <ShowWhen field="sizing" values={["sizes", "both"]} initial={sized}>
                  <Muted className="text-[11px]">Each size has its own stock, under Sizing.</Muted>
                </ShowWhen>
              </ShowWhen>
              <Labelled label="Weight (grams), packed" hint="For shipping prices by weight (Dashboard → Shipping). Weigh it in its packaging; a good guess is fine.">
                <Input name="weight" inputMode="numeric" defaultValue={p?.weightGrams ? String(p.weightGrams) : ""} placeholder="e.g. 450" pattern="[\d\s]*[gG]?\s*" title="Whole grams, e.g. 450" className="md:max-w-[220px]" />
              </Labelled>
              <Checkbox name="visible" label="Show in the shop" defaultChecked={p ? p.visible !== false : true} />
            </div>
          </Card>

          <Card>
            <Subheading>Sizing</Subheading>
            <div className="h-px w-full bg-black/25" />
            <div className="flex flex-col gap-[24px]">
              <SizingChoice initial={sizing} />
              <ShowWhen field="sizing" values={["both"]} initial={sizing === "both"} disable>
                <Labelled label="Extra for Tailored (kr)" hint="Added to the price when the customer chooses Tailored. Leave at 0 for the same price.">
                  <Input name="tailoredExtra" inputMode="decimal" defaultValue={oreToKroner(p?.tailoredExtraOre) || "0"} pattern="\d+([.,]\d{1,2})?" title="An amount in kroner, e.g. 300, or 0" />
                </Labelled>
              </ShowWhen>
              <ShowWhen field="sizing" values={["sizes", "both"]} initial={sized}>
                <div className="flex flex-col gap-[12px]">
                  <Muted className="text-[11px]">Sizes. Empty rows are ignored.</Muted>
                  <input type="hidden" name="sizeCount" value={sizeSlots.length} />
                  {sizeSlots.map((sz, i) => (
                    <div key={sz?._key ?? `new-${i}`} className="flex min-w-0 flex-wrap items-end gap-[12px]">
                      <input type="hidden" name={`sizeKey_${i}`} value={sz?._key ?? ""} />
                      <Labelled label="Size" className="min-w-[120px] flex-1">
                        <Input name={`sizeLabel_${i}`} defaultValue={sz?.label ?? ""} placeholder="e.g. S, M, 38" pattern="[A-Za-z0-9 .\/\-]{1,20}" title="Letters, numbers, space, . / - (up to 20)" />
                      </Labelled>
                      <ShowWhen field="trackStock" values={["on"]} initial={counted}>
                        <Labelled label="In stock" className="w-[110px]">
                          <Input name={`sizeStock_${i}`} type="number" min={0} step={1} defaultValue={sz?.stock ?? 0} />
                        </Labelled>
                      </ShowWhen>
                      {sz && (
                        <label className="flex h-[44px] items-center gap-[6px] whitespace-nowrap text-[11px] text-black/50">
                          <input type="checkbox" name={`sizeRemove_${i}`} className="accent-black" /> Remove
                        </label>
                      )}
                    </div>
                  ))}
                </div>
              </ShowWhen>
            </div>
          </Card>

          <Card>
            <Subheading>Details list</Subheading>
            <div className="h-px w-full bg-black/25" />
            <Muted>The rows under the price on the product page (material, fit, care…).</Muted>
            <input type="hidden" name="specCount" value={specSlots.length} />
            {specSlots.map((row, i) => (
              <div key={row?._key ?? "new"} className="flex flex-col gap-[18px] border-t border-black/25 pt-[18px]">
                <Muted>{row ? `Row ${i + 1}` : "Add a row"}</Muted>
                <input type="hidden" name={`specKey_${i}`} value={row?._key ?? ""} />
                <Bilingual quietNorwegian name={`specLabel_${i}`} label="Label" en={getText(row?.label, "en")} no={getText(row?.label, "no")} />
                <Bilingual quietNorwegian name={`specValue_${i}`} label="Value" en={getText(row?.value, "en")} no={getText(row?.value, "no")} />
                <div className="flex flex-col gap-[12px] md:flex-row md:flex-wrap md:gap-x-[24px]">
                  <Checkbox name={`specEmphasis_${i}`} label="Highlight" defaultChecked={row?.emphasis ?? false} />
                  <Checkbox name={`specExpandable_${i}`} label="Collapsible on mobile" defaultChecked={row?.expandable ?? false} />
                  <Checkbox name={`specHideOnMobile_${i}`} label="Hide on mobile" defaultChecked={row?.hideOnMobile ?? false} />
                </div>
                {row && <Checkbox name={`specRemove_${i}`} label="Remove this row" />}
              </div>
            ))}
          </Card>

          <Card>
            <Subheading>Animated GIF</Subheading>
            <div className="h-px w-full bg-black/25" />
            <Muted>For newsletters: the main photo and the colour photos cross-fade (with one photo, a slow zoom). Save the product first if you just added photos.</Muted>
            {p?.gif ? (
              <div className="flex flex-col gap-[12px]">
                {/* A GIF must bypass the optimiser, which would freeze it to its first frame. */}
                <Image src={p.gif} alt="" width={240} height={300} unoptimized className="h-auto w-[240px] border-[0.25px] border-black/25" />
                <div className="flex gap-[12px]">
                  <button type="submit" name="_do" value="gif" formNoValidate className="font-gotham text-paragraph text-black underline transition-opacity hover:opacity-70">
                    Make it again
                  </button>
                  <button type="submit" name="_do" value="removeGif" formNoValidate className="font-gotham text-paragraph text-black/50 underline transition-colors hover:text-black">
                    Remove
                  </button>
                </div>
              </div>
            ) : p ? (
              <button type="submit" name="_do" value="gif" formNoValidate disabled={(p.gifSources ?? []).length === 0} className="flex w-full items-center justify-center bg-black p-[12px] font-gotham text-paragraph text-white disabled:cursor-not-allowed disabled:opacity-50 md:max-w-[320px]">
                Make a GIF from {(p.gifSources ?? []).length} photo{(p.gifSources ?? []).length === 1 ? "" : "s"}
              </button>
            ) : (
              <Muted>Create the product first.</Muted>
            )}
          </Card>

          {p && (
            <button type="submit" name="_do" value="delete" data-confirm={`Delete ${getText(p.name, "en") || "this product"}? It disappears from the shop at once and cannot be brought back.`} formNoValidate className="self-start font-gotham text-paragraph text-black/50 underline transition-colors hover:text-black">
              Delete this product
            </button>
          )}
        </div>
      </div>

      {/* Save stays in view while scrolling; clear of the round + button in the corner. */}
      <div className="sticky bottom-0 z-[40] -mx-[24px] flex items-center gap-[18px] border-t border-black/25 bg-white px-[24px] py-[12px] pr-[96px] md:-mx-[42px] md:px-[42px] md:pr-[112px]">
        <div className="w-[200px] shrink-0">
          <Button>{p ? "Save" : "Create product"}</Button>
        </div>
        <span className="hidden font-gotham text-[11px] leading-normal text-black/50 md:inline">Nothing changes in the shop until you save.</span>
      </div>
      </ProductPhotos>
    </SafeForm>
  );
}
