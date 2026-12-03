import "server-only";
import { getWriteClient } from "@/sanity/lib/write";
import { EMAIL_TEXTS_ID } from "./doc-ids";
import type { EmailTexts } from "./email-texts";

/*
 * Where the words of the automatic emails are kept once Ida has changed them (see email-texts.ts).
 * Read with the server's token each time an email is made, so a change counts from the next email.
 * Reading never throws: an email with the standard words is better than no email.
 */
export async function getEmailTexts(): Promise<EmailTexts> {
  try {
    const doc = await getWriteClient().getDocument<Record<string, unknown>>(EMAIL_TEXTS_ID);
    const out: EmailTexts = {};
    for (const [id, value] of Object.entries(doc ?? {})) {
      if (id.startsWith("_") || !value || typeof value !== "object") continue;
      const v = value as Record<string, unknown>;
      out[id] = { ...(typeof v.en === "string" ? { en: v.en } : {}), ...(typeof v.no === "string" ? { no: v.no } : {}) };
    }
    return out;
  } catch (err) {
    console.error("[email] the written texts are unreadable, using the standard words", err);
    return {};
  }
}

/** Keeps and forgets single boxes (`confirm_intro.en`), as readEmailForm hands them over. */
export async function saveEmailTexts(change: { set: Record<string, string>; unset: string[] }): Promise<void> {
  if (!Object.keys(change.set).length && !change.unset.length) return;
  const client = getWriteClient();
  await client.createIfNotExists({ _id: EMAIL_TEXTS_ID, _type: "emailTexts" });
  // A box lives inside its text ("confirm_intro" holds "en" and "no"), which has to be there before a box is put in it.
  const parents = Object.fromEntries(Object.keys(change.set).map((path) => [path.split(".")[0], {}]));
  let patch = client.patch(EMAIL_TEXTS_ID);
  if (Object.keys(change.set).length) patch = patch.setIfMissing(parents).set(change.set);
  if (change.unset.length) patch = patch.unset(change.unset);
  await patch.commit();
}
