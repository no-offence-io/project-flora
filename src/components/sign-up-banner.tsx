import SignUpBannerDesktop from "./sign-up-banner-desktop";
import SignUpBannerMobile from "./sign-up-banner-mobile";
import type { SignUpBannerVariant } from "./sign-up-banner-shared";
import { getSiteCopy } from "@/lib/catalog";
import { getT } from "@/lib/i18n-server";

/** Renders the mobile card below the `md` breakpoint and the desktop banner from `md` up. */
export default async function SignUpBanner({
  variant = "default",
  mobileVariant = variant,
  parallax = false,
  className = "",
}: {
  variant?: SignUpBannerVariant;
  /** Variant for the mobile card when it should differ from desktop. */
  mobileVariant?: SignUpBannerVariant;
  /** Let the photo drift as you scroll. */
  parallax?: boolean;
  className?: string;
}) {
  // What Settings holds, in the visitor's language; the built-in wording, in that language too, where nothing has been written.
  const [site, t] = await Promise.all([getSiteCopy(), getT()]);
  const copy = { ...site, signUpTitle: site.signUpTitle || t("signup.title"), signUpText: site.signUpText || t("signup.description"), signUpDoneTitle: site.signUpDoneTitle || t("signup.doneTitle"), signUpDoneText: site.signUpDoneText || t("signup.doneText") };
  return (
    <>
      <div className={`md:hidden ${className}`}>
        <SignUpBannerMobile variant={mobileVariant} parallax={parallax} title={copy.signUpTitle} description={copy.signUpText} buttonLabel={copy.signUpButton} doneTitle={copy.signUpDoneTitle} doneText={copy.signUpDoneText} image={copy.signUpImage} imageFit={copy.signUpImageFit} />
      </div>
      <div className={`hidden md:block ${className}`}>
        <SignUpBannerDesktop variant={variant} parallax={parallax} title={copy.signUpTitle} description={copy.signUpText} buttonLabel={copy.signUpButton} doneTitle={copy.signUpDoneTitle} doneText={copy.signUpDoneText} image={copy.signUpImage} imageFit={copy.signUpImageFit} />
      </div>
    </>
  );
}
