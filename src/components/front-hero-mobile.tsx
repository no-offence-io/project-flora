import Image from "next/image";
import type { MediaTransform } from "@/lib/media-transform";
import Link from "next/link";
import CartLink from "./cart-link";
import HeroVideo from "./hero-video";
import { BurgerButton } from "./nav-menu";
import ScrollCue from "./scroll-cue";
import { getLogoSrc } from "@/lib/brand";
import { getT } from "@/lib/i18n-server";

export default async function FrontHeroMobile({
  parallax = true,
  className = "",
  videoSrc = "/hero/front-hero-720.mp4",
  videoFit,
  intro,
}: {
  /** Written in the dashboard (Front page); empty or missing shows the standard words. */
  intro?: string;
  /** Let the background video drift as you scroll. */
  parallax?: boolean;
  videoSrc?: string;
  videoFit?: MediaTransform;
  className?: string;
}) {
  const [logo, t] = await Promise.all([getLogoSrc(), getT()]);
  return (
    <section
      data-keep-colors
      className={`full-bleed relative flex h-svh flex-col items-center justify-between overflow-hidden p-[24px] text-white ${className}`}
    >
      {/* Background video with parallax (photo as poster) under the vertical darkening gradient */}
      {/* Dark under the video, so it fades in from black and the white text is readable before it does */}
      <div aria-hidden className="absolute inset-0 bg-black">
        <HeroVideo src={videoSrc} parallax={parallax} fit={videoFit} />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(180deg, rgba(0,0,0,0.25) 28.521%, rgba(0,0,0,0.41) 59.186%)",
          }}
        />
      </div>

      {/* Mobile navbar: wordmark left, cart and burger right */}
      <header className="relative flex w-full items-start justify-between">
        <Link href="/" aria-label={t("aria.home")}>
          <Image
            src={logo}
            alt="Flöra"
            width={486.544}
            height={109.193}
            preload
            loading="eager"
            className="h-auto w-[138px]"
            style={{ height: "auto" }}
          />
        </Link>

        <div className="flex items-start gap-[24px]">
          <CartLink variant="icon" />

          <BurgerButton />
        </div>
      </header>

      <div className="relative flex w-full flex-col items-center gap-[24px]">
        <p className="w-full whitespace-pre-line font-gotham text-paragraph">{intro || t("hero.intro")}</p>
        <ScrollCue />
      </div>
    </section>
  );
}
