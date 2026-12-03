import { notFound } from "next/navigation";
import EmailPreview from "@/components/admin/email-preview";
import SafeForm from "@/components/admin/safe-form";
import { Card, Heading, Input, Labelled, Muted, Subheading, Textarea, TextLink } from "@/components/admin/ui";
import { samplePieces } from "@/lib/admin/email-sample";
import { requireAdmin } from "@/lib/admin/session";
import { emailKind, isChanged, textId, textOf, type EmailField } from "@/lib/email-texts";
import { getEmailTexts } from "@/lib/email-texts-store";
import { sampleEmail } from "@/lib/notify";
import { previewEmail, resetEmail, saveEmail, sendEmailTest } from "../actions";

/*
 * One automatic email: its words in two languages on the left, the email itself on the right,
 * redrawn as she types. The boxes start out holding the words in use, so changing a sentence is
 * editing it, not writing it again. See lib/email-texts.ts for what an empty box means.
 */
const PRIMARY = "flex items-center justify-center bg-black p-[12px] font-gotham text-paragraph text-white transition-opacity hover:opacity-80 md:px-[42px]";
const OUTLINE = "flex items-center justify-center border border-black p-[12px] font-gotham text-paragraph text-black transition-opacity hover:opacity-70 md:px-[24px]";
const FORM = "email-words";

export default async function EmailPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ saved?: string; sent?: string; nosend?: string }> }) {
  await requireAdmin();
  const kind = emailKind((await params).kind);
  if (!kind) notFound();
  const { saved, sent, nosend } = await searchParams;
  const [texts, pieces] = await Promise.all([getEmailTexts(), samplePieces()]);
  const en = sampleEmail(kind.key, "en", texts, pieces);
  const no = sampleEmail(kind.key, "no", texts, pieces);
  if (!en || !no) notFound();

  const said = nosend
    ? `Saved, but the test could not be sent: ${nosend}`
    : sent
      ? `Saved. A test in English and one in Norwegian are on their way to ${sent}.`
      : saved === "reset"
        ? "This email says the standard words again."
        : saved
          ? "Saved. The next email of this kind says this."
          : kind.when;
  const main = kind.fields.filter((f) => !f.small);
  const small = kind.fields.filter((f) => f.small);
  // What the boxes hold; when it changes (a save, a reset) the form and the preview start afresh.
  const state = JSON.stringify(kind.fields.map((f) => [textOf(texts, kind.key, f.key, "en"), textOf(texts, kind.key, f.key, "no")]));

  const pair = (f: EmailField) => {
    const Control = f.kind === "text" ? Textarea : Input;
    const id = textId(kind.key, f.key);
    const empty = f.optional ? "Empty: left out of the email." : "Empty: the standard words.";
    return (
      <div key={f.key} className="flex min-w-0 flex-col gap-[6px]">
        <span className="font-gotham text-[11px] leading-normal text-black">{f.label}</span>
        <div className="flex flex-col gap-[12px] md:flex-row md:gap-[24px]">
          <Labelled label="English" className="flex-1">
            <Control name={`${id}.en`} defaultValue={textOf(texts, kind.key, f.key, "en")} rows={f.kind === "text" ? 4 : undefined} maxLength={f.kind === "text" ? 3000 : 200} />
          </Labelled>
          <Labelled label="Norsk" className="flex-1">
            <Control name={`${id}.no`} defaultValue={textOf(texts, kind.key, f.key, "no")} rows={f.kind === "text" ? 4 : undefined} maxLength={f.kind === "text" ? 3000 : 200} />
          </Labelled>
        </div>
        <span className="font-gotham text-[11px] leading-normal text-black/50">{[f.hint, empty].filter(Boolean).join(" ")}</span>
      </div>
    );
  };

  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <Muted className="text-[11px]">
          <TextLink href="/admin/emails" className="text-[11px]">Automatic emails</TextLink>
        </Muted>
        <Heading>{kind.label}</Heading>
        <Muted>{said}</Muted>
      </div>

      <div key={state} className="flex min-w-0 flex-col gap-[42px] xl:flex-row xl:items-start">
        <SafeForm id={FORM} action={saveEmail} also={{ test: sendEmailTest, reset: resetEmail }} className="flex min-w-0 flex-1 flex-col gap-[42px] xl:max-w-[760px]">
          <input type="hidden" name="kind" value={kind.key} />
          <Card>
            <Subheading>What it says</Subheading>
            <div className="h-px w-full bg-black/25" />
            {kind.placeholders.length > 0 && (
              <Muted className="text-[11px]">
                Write <strong className="font-normal text-black">{"{order}"}</strong> where the order number should stand, and <strong className="font-normal text-black">{"{name}"}</strong> for the customer&apos;s first name. A blank line starts a new paragraph. English-speaking customers get the English column, Norwegian ones the Norsk.
              </Muted>
            )}
            {kind.placeholders.length === 0 && <Muted className="text-[11px]">A blank line starts a new paragraph. English-speaking customers get the English column, Norwegian ones the Norsk.</Muted>}
            {main.map((f) => (
              <div key={f.key} className="flex flex-col gap-[12px]">
                {pair(f)}
                {kind.automatic && f.key === "intro" && <div className="border border-dashed border-black/30 p-[12px] font-gotham text-[11px] leading-normal text-black/50">Here the email puts in by itself: {kind.automatic.charAt(0).toLowerCase() + kind.automatic.slice(1)}.</div>}
              </div>
            ))}
          </Card>

          {small.length > 0 && (
            <Card>
              <details>
                <summary className="cursor-pointer font-gotham text-paragraph text-black">The small words inside it ({small.length})</summary>
                <div className="mt-[24px] flex flex-col gap-[24px]">
                  <Muted className="text-[11px]">The labels next to what the email fills in by itself.</Muted>
                  {small.map(pair)}
                </div>
              </details>
            </Card>
          )}

          <div className="flex flex-col gap-[12px] md:flex-row md:flex-wrap">
            <button type="submit" className={PRIMARY}>
              Save
            </button>
            <button type="submit" name="_do" value="test" className={OUTLINE}>
              Save and send me a test
            </button>
            {isChanged(texts, kind.key) && (
              <button type="submit" name="_do" value="reset" formNoValidate data-confirm="Go back to the standard words for this email? What you wrote for it is forgotten." className={OUTLINE}>
                Back to the standard words
              </button>
            )}
          </div>
        </SafeForm>

        <EmailPreview formId={FORM} first={{ en, no }} render={previewEmail} />
      </div>
    </>
  );
}
