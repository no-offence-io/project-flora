import { Heading, Muted, Row, Tag } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/session";
import { EMAILS, isChanged, textOf } from "@/lib/email-texts";
import { getEmailTexts } from "@/lib/email-texts-store";

/*
 * Automatic emails: the emails the shop sends by itself (order confirmation, shipping, welcome,
 * sign-in), one row each. Their words are Ida's to change; the parts made from the order are not.
 */
export default async function EmailsIndex() {
  await requireAdmin();
  const texts = await getEmailTexts();
  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <Heading>Automatic emails</Heading>
        <Muted>The emails the shop sends by itself. Open one to change what it says, in English and Norsk, see it as the customer will, and send yourself a test.</Muted>
      </div>
      <div className="flex flex-col gap-[12px] md:max-w-[860px]">
        {EMAILS.map((e) => (
          <Row key={e.key} href={`/admin/emails/${e.key}`} className="flex-wrap">
            <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <span>{e.label}</span>
              <span className="text-[11px] text-black/50">{e.when}</span>
            </span>
            {isChanged(texts, e.key) && <Tag tone="muted">your words</Tag>}
            {e.fields.some((f) => f.key === "subject") && <span className="hidden max-w-[260px] truncate text-[11px] text-black/50 md:block">{textOf(texts, e.key, "subject", "en")}</span>}
          </Row>
        ))}
      </div>
      <Muted className="text-[11px] md:max-w-[860px]">Newsletters you write yourself under Newsletters. Who the emails come from, and which ones you get a copy of, is set under Settings &amp; brand → Emails.</Muted>
    </>
  );
}
