import "server-only";
import type { SamplePiece } from "@/lib/notify";
import { adminClient } from "./sanity";

/** Two of the shop's own pieces, so the made-up order in an email preview looks like one of Ida's. Never throws. */
export async function samplePieces(): Promise<SamplePiece[]> {
  try {
    return await adminClient().fetch<SamplePiece[]>(`*[_type == "product" && visible != false && digital != true && priceOre > 5000] | order(_createdAt asc)[0...2]{ "name": name[_key == "en"][0].value, priceOre, "image": images[0].asset->url }`);
  } catch {
    return [];
  }
}
