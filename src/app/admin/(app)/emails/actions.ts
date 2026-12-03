"use server";

import { redirect } from "next/navigation";
import { samplePieces } from "@/lib/admin/email-sample";
import { requireAdmin } from "@/lib/admin/session";
import { emailKind, readEmailForm, textId, textsFromForm, type EmailKind } from "@/lib/email-texts";
import { getEmailTexts, saveEmailTexts } from "@/lib/email-texts-store";
import type { Made } from "@/lib/notify";

/*
 * Automatic emails: the words of the emails the shop sends by itself. Every button keeps what is
 * in the boxes first, so nothing typed is lost whichever one is pressed.
 */
function kindOf(formData: FormData): EmailKind {
  const kind = emailKind(String(formData.get("kind") ?? ""));
  if (!kind) throw new Error("Unknown email");
  return kind;
}

export async function saveEmail(formData: FormData) {
  await requireAdmin();
  const kind = kindOf(formData);
  await saveEmailTexts(readEmailForm(formData, kind.key));
  redirect(`/admin/emails/${kind.key}?saved=1`);
}

/** Keeps the words, then sends the email as a customer would get it, in both languages, to whoever pressed. */
export async function sendEmailTest(formData: FormData) {
  const admin = await requireAdmin();
  const kind = kindOf(formData);
  await saveEmailTexts(readEmailForm(formData, kind.key));
  const notify = await import("@/lib/notify");
  const back = (why: string) => redirect(`/admin/emails/${kind.key}?saved=1&nosend=${encodeURIComponent(why)}`);
  if (!notify.emailConfigured()) back("email isn't connected yet (see Setup).");
  try {
    const [texts, sample] = await Promise.all([getEmailTexts(), samplePieces()]);
    for (const lang of ["en", "no"] as const) {
      const mail = notify.sampleEmail(kind.key, lang, texts, sample);
      if (mail) await notify.sendMail({ to: [admin.email], ...mail });
    }
  } catch (err) {
    console.error("[admin] email test failed", err);
    back(err instanceof Error ? err.message.slice(0, 200) : "sending failed.");
  }
  redirect(`/admin/emails/${kind.key}?sent=${encodeURIComponent(admin.email)}`);
}

/** Forgets everything written for this email: it says the standard words again. */
export async function resetEmail(formData: FormData) {
  await requireAdmin();
  const kind = kindOf(formData);
  await saveEmailTexts({ set: {}, unset: kind.fields.map((f) => textId(kind.key, f.key)) });
  redirect(`/admin/emails/${kind.key}?saved=reset`);
}

/** The email as it would be with what is in the boxes right now; nothing is kept. */
export async function previewEmail(formData: FormData): Promise<{ en: Made; no: Made } | null> {
  await requireAdmin();
  const kind = emailKind(String(formData.get("kind") ?? ""));
  if (!kind) return null;
  const { sampleEmail } = await import("@/lib/notify");
  const [saved, sample] = await Promise.all([getEmailTexts(), samplePieces()]);
  const texts = textsFromForm(formData, kind.key, saved);
  const en = sampleEmail(kind.key, "en", texts, sample);
  const no = sampleEmail(kind.key, "no", texts, sample);
  return en && no ? { en, no } : null;
}
