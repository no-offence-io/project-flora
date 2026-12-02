"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin/sanity";
import { readLocalizedString } from "@/lib/admin/localized";
import { requireAdmin } from "@/lib/admin/session";
import { CONTENT_TAG } from "@/lib/catalog";
import { forgetComingSoon } from "@/lib/gate";

/*
 * Maintenance mode: the switch the proxy reads (siteSettings.comingSoon, see lib/gate.ts) and the
 * words on the page visitors see while it is on. Each button saves the words as well, so nothing
 * typed is lost whichever one is pressed.
 */
async function save(formData: FormData, comingSoon: boolean | null, saved: string) {
  await requireAdmin();
  const client = adminClient();
  await client.createIfNotExists({ _id: "siteSettings", _type: "siteSettings" });
  const words = { comingSoonTitle: readLocalizedString(formData, "comingSoonTitle"), comingSoonText: readLocalizedString(formData, "comingSoonText", "text").map((v) => ({ ...v, value: (v.value ?? "").replace(/\r\n?/g, "\n") })) };
  await client
    .patch("siteSettings")
    .set(comingSoon === null ? words : { ...words, comingSoon })
    .commit();
  forgetComingSoon();
  updateTag(CONTENT_TAG);
  revalidatePath("/admin", "layout");
  redirect(`/admin/maintenance?saved=${saved}`);
}

export async function saveMaintenanceText(formData: FormData) {
  await save(formData, null, "text");
}

export async function turnOnMaintenance(formData: FormData) {
  await save(formData, true, "on");
}

export async function publishSite(formData: FormData) {
  await save(formData, false, "off");
}
