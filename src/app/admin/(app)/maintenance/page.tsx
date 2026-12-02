import { Bilingual, Card, Heading, Muted, Subheading, TextLink } from "@/components/admin/ui";
import SafeForm from "@/components/admin/safe-form";
import { getText, type LocalizedString } from "@/lib/admin/localized";
import { adminClient } from "@/lib/admin/sanity";
import { requireAdmin } from "@/lib/admin/session";
import { isComingSoon } from "@/lib/gate";
import { translator } from "@/lib/i18n";
import { publishSite, saveMaintenanceText, turnOnMaintenance } from "./actions";

/*
 * Maintenance mode: one button hides the whole shop behind a page with Ida's own words; "Publish
 * the site" takes that page away again. The dashboard and the preview link keep working while it
 * is on. The words are kept for next time when the shop is published.
 */
const SAVED: Record<string, string> = {
  on: "Maintenance mode is on. Visitors see the page below within about a minute.",
  off: "The site is published. Visitors see the shop again within about a minute.",
  text: "Saved.",
};

const PRIMARY = "flex items-center justify-center bg-black p-[12px] font-gotham text-paragraph text-white transition-opacity hover:opacity-80 md:px-[42px]";

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireAdmin();
  const { saved } = await searchParams;
  const [on, s] = await Promise.all([isComingSoon(), adminClient().fetch<{ comingSoonTitle?: LocalizedString; comingSoonText?: LocalizedString } | null>(`*[_id == "siteSettings"][0]{ comingSoonTitle, comingSoonText }`)]);
  const en = translator("en");
  const title = getText(s?.comingSoonTitle, "en") || en("comingSoon.title");
  const text = getText(s?.comingSoonText, "en") || en("comingSoon.text");

  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <Heading>Maintenance mode</Heading>
        <Muted>{saved && SAVED[saved] ? SAVED[saved] : "Hide the whole shop behind one page while you work on it, then publish it again with one button."}</Muted>
      </div>

      <div className="max-w-[860px]">
        <Card>
          <div className="flex items-center gap-[12px] font-gotham text-paragraph text-black">
            <span aria-hidden className={`inline-block h-[10px] w-[10px] shrink-0 rounded-full border border-black ${on ? "bg-black" : "bg-transparent"}`} />
            <span>{on ? "On — visitors see the page below, not the shop" : "Off — the shop is published and open to everyone"}</span>
          </div>
          <Muted>While it is on, you still see the real shop through the dashboard&apos;s preview link, and the dashboard works as always.</Muted>
        </Card>
      </div>

      <SafeForm action={saveMaintenanceText} also={{ on: turnOnMaintenance, off: publishSite }} className="flex max-w-[860px] flex-col gap-[42px]">
        <Card>
          <Subheading>What visitors see</Subheading>
          <div className="h-px w-full bg-black/25" />
          <Bilingual name="comingSoonTitle" label="Title" en={getText(s?.comingSoonTitle, "en")} no={getText(s?.comingSoonTitle, "no")} />
          <Bilingual name="comingSoonText" label="Text" multiline rows={4} en={getText(s?.comingSoonText, "en")} no={getText(s?.comingSoonText, "no")} />
          <Muted className="text-[11px]">Leave a box empty to use the standard words: “{en("comingSoon.title")}” and “{en("comingSoon.text")}”. The shop shows the language it is set to.</Muted>

          {/* A small copy of the page, with the words as they are saved now. */}
          <div aria-label="Preview" className="flex min-h-[260px] flex-col items-center justify-center gap-[18px] border-[0.5px] border-black/25 bg-white px-[24px] py-[42px] text-center">
            <span className="font-americana text-big-header-mobile capitalize text-black">{title}</span>
            <span className="max-w-[420px] whitespace-pre-line font-gotham text-paragraph text-black/70">{text}</span>
          </div>
          <Muted className="text-[11px]">
            The preview shows what is saved. <TextLink href="/coming-soon">Open the page itself</TextLink>
          </Muted>
        </Card>

        <div className="flex flex-col gap-[12px] md:flex-row">
          {on ? (
            <button type="submit" name="_do" value="off" data-confirm="Publish the site? Everyone will see the shop again." className={PRIMARY}>
              Publish the site
            </button>
          ) : (
            <button type="submit" name="_do" value="on" data-confirm="Hide the shop? Visitors will only see this page until you publish the site again." className={PRIMARY}>
              Turn on maintenance mode
            </button>
          )}
          <button type="submit" className="flex items-center justify-center border border-black p-[12px] font-gotham text-paragraph text-black transition-opacity hover:opacity-70 md:px-[42px]">
            Save the words only
          </button>
        </div>
      </SafeForm>
    </>
  );
}
