import Image from "next/image";
import type { MediaTransform } from "@/lib/media-transform";
import Link from "next/link";
import CartLink from "./cart-link";
import HeroVideo from "./hero-video";
import { getT } from "@/lib/i18n-server";
import RolloverText from "./rollover-text";
import ScrollCue from "./scroll-cue";
import { getLogoSrc } from "@/lib/brand";

const NAV_LINKS = [
  { key: "nav.shop", href: "/shop" },
  { key: "nav.values", href: "/values" },
  { key: "nav.about", href: "/about" },
] as const;

/* The hero's menu: small beside the wordmark, the way the shop's owner asked for it, and Cart at the same distance as the other links. */
const NAV_SIZE = "font-americana text-[16px] leading-none capitalize whitespace-nowrap";
const NAV_TEXT = `flex items-center gap-[24px] lg:gap-[42px] ${NAV_SIZE}`;

function Logo({ src }: { src: string }) {
  return (
    <Link href="/" aria-label="Flöra" className="shrink-0">
      <Image
        src={src}
        alt="Flöra"
        width={486.544}
        height={109.193}
        preload
        loading="eager"
        /* Full size once there is room beside the links; smaller, never squeezed, on tablets. */
        className="h-auto w-[172px] lg:w-[240px] xl:w-[486.544px]"
        style={{ height: "auto" }}
      />
    </Link>
  );
}

export type HeroLogoPosition = "left" | "center";

export default async function FrontHeroDesktop({
  parallax = true,
  logoPosition = "left",
  className = "",
  videoSrc = "/hero/front-hero-1080.mp4",
  videoFit,
  intro,
}: {
  /** Written in the dashboard (Front page); empty or missing shows the standard words. */
  intro?: string;
  /** Let the background video drift as you scroll. */
  parallax?: boolean;
  videoSrc?: string;
  videoFit?: MediaTransform;
  /** "left" is the Figma layout with all links right; "center" puts the wordmark between two links each side. */
  logoPosition?: HeroLogoPosition;
  className?: string;
}) {
  const t = await getT();
  const logo = await getLogoSrc();
  return (
    <section
      data-keep-colors
      className={`full-bleed relative flex h-svh flex-col overflow-hidden p-[42px] text-white ${className}`}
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

      <div className="relative mx-auto flex w-full max-w-[1500px] flex-1 flex-col items-start justify-between">
        {logoPosition === "center" ? (
          /* Wordmark centred with two links each side: Shop, Values | FLÖRA | About, Cart */
          <header className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-[42px]">
            <nav aria-label={t("aria.primary")} className={`${NAV_TEXT} justify-end`}>
              {NAV_LINKS.slice(0, 2).map((link) => (
                <Link key={t(link.key)} href={link.href}>
                  <RolloverText text={t(link.key)} capitalize />
                </Link>
              ))}
            </nav>
            <Logo src={logo} />
            <div className={`${NAV_TEXT} justify-start`}>
              {NAV_LINKS.slice(2).map((link) => (
                <Link key={t(link.key)} href={link.href}>
                  <RolloverText text={t(link.key)} capitalize />
                </Link>
              ))}
              <CartLink />
            </div>
          </header>
        ) : (
          /* Figma layout: wordmark left, links and cart right */
          <header className="flex w-full items-start justify-between">
            <Logo src={logo} />
            {/* The same type on the row itself: Cart sits in a box of its own (for its popup) and would otherwise stand a hair higher than the links. */}
            <div className={`flex items-center gap-[24px] lg:gap-[42px] ${NAV_SIZE}`}>
              <nav aria-label={t("aria.primary")} className={NAV_TEXT}>
                {NAV_LINKS.map((link) => (
                  <Link key={t(link.key)} href={link.href}>
                    <RolloverText text={t(link.key)} capitalize />
                  </Link>
                ))}
              </nav>
              <CartLink className={NAV_SIZE} />
            </div>
          </header>
        )}

        {/* Equal side columns keep the cue on the page's centre; the intro narrows before it could touch it. */}
        <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-[24px]">
          <p className="max-w-[521px] whitespace-pre-line font-gotham text-paragraph">{intro || t("hero.intro")}</p>
          <ScrollCue />
        </div>
      </div>
    </section>
  );
}
