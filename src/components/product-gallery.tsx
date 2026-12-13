"use client";

import Image from "next/image";
import { useScroller } from "./use-scroller";
import { useColourChoice } from "./product-colour";
import type { ProductColor } from "./products-slideshow";
import { mediaStyle, type MediaTransform } from "@/lib/media-transform";

/**
 * Product image well from the Figma product page, with the black "current image" line beneath.
 * Swipe or scroll horizontally between images; the line shows which one is in view.
 *
 * Like the product cards, the photo covers the well edge to edge unless Settings & brand brings
 * the frame back (--card-pad-x/-y and --card-fit, set in lib/brand); the fallbacks are the first
 * design's space round the photo. The well's own size is the page's to give.
 */
export default function ProductGallery({
  images: all,
  colours = [],
  className = "",
}: {
  images: ({ src: string; alt: string } & MediaTransform)[];
  /** The product's colours; once one is chosen on the page, the gallery shows its photos. */
  colours?: ProductColor[];
  className?: string;
}) {
  const choice = useColourChoice();
  const chosen = choice?.colour ? colours.find((c) => c.id === choice.colour) : undefined;
  // Only photos that exist: a product (or colour) saved without one shows an empty well, not an error.
  const images = (chosen?.images?.length ? chosen.images : all).filter((i) => Boolean(i?.src));
  // A new set of photos starts again from the first.
  return <Gallery key={chosen?.id ?? "all"} images={images} className={className} />;
}

function Gallery({ images, className }: { images: ({ src: string; alt: string } & MediaTransform)[]; className: string }) {
  const { ref, index } = useScroller(0);

  return (
    <div className={`relative h-full w-full ${className}`}>
      <div
        ref={ref}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((image, i) => (
          <div
            key={`${image.src}-${i}`}
            className="flex h-full w-full shrink-0 snap-start items-center justify-center overflow-hidden bg-[var(--photo-bg,#f7f7f7)] px-[var(--card-pad-x,24px)] py-[var(--card-pad-y,24px)] md:py-[var(--card-pad-y,120px)]"
          >
            <div className="relative h-full w-full shrink-0" style={mediaStyle(image)}>
              <Image
                src={image.src}
                alt={image.alt}
                fill
                sizes="(min-width: 768px) 720px, 100vw"
                preload={i === 0}
                className="[object-fit:var(--card-fit,contain)]"
              />
            </div>
          </div>
        ))}
      </div>

      {/* Current image line */}
      <div aria-hidden className="absolute bottom-0 left-0 h-[4px] w-full md:h-[6px]">
        <div
          className="h-full bg-black transition-transform"
          style={{ width: `${100 / images.length}%`, transform: `translateX(${index * 100}%)` }}
        />
      </div>
    </div>
  );
}
