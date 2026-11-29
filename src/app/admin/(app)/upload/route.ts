import { NextResponse } from "next/server";
import { auth, isAdminEmail } from "@/auth";
import { adminClient } from "@/lib/admin/sanity";
import { UPLOAD_PART_LABEL as PART_LABEL } from "@/lib/admin/media";

/*
 * Where the dashboard's photos and videos go, one file per request, the moment they are picked.
 *
 * A form used to carry its files with it when it was saved. The hosting accepts 4.5 MB per request
 * and one phone photo is often more than that, so a save with a photo in it could be refused before
 * it reached this code, and the browser showed a dead error page. Files no longer travel with
 * forms at all: each is sent here on its own and the form only keeps the id it gets back.
 *
 * A file small enough goes in one request. A bigger one (a video, a picture that can't be made
 * smaller) is cut into pieces by the browser; each piece is kept as a small file of its own, and a
 * last request joins them in order into the real file and throws the pieces away. Pieces left
 * behind by an upload that was abandoned are cleared by the sweep.
 *
 *   POST multipart  file, name, type                      → { id, url, kind }
 *   POST multipart  file, part                            → { part }            (one piece)
 *   POST json       { parts: [...], name, type }          → { id, url, kind }   (join the pieces)
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** One request's worth, with room for the form wrapping around it. */
const PIECE = 4 * 1024 * 1024;
const MAX_IMAGE = 30 * 1024 * 1024;
const MAX_VIDEO = 120 * 1024 * 1024;

const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

function kindOf(type: string): "image" | "video" | null {
  if (/^video\/(mp4|webm|quicktime)$/.test(type)) return "video";
  if (type.startsWith("image/")) return "image";
  return null;
}

async function store(kind: "image" | "video", bytes: Buffer, name: string, type: string) {
  if (bytes.length > (kind === "image" ? MAX_IMAGE : MAX_VIDEO)) throw new Error(`${name} is too large (${kind === "image" ? "photos up to 30 MB" : "videos up to 120 MB"}).`);
  const asset = await adminClient().assets.upload(kind === "image" ? "image" : "file", bytes, { filename: name, contentType: type });
  return { id: asset._id, url: asset.url, kind, filename: name };
}

const plain = (err: unknown) => {
  const message = err instanceof Error ? err.message.split("\n")[0] : String(err);
  // Sanity's own wording for a file it can't read as a picture.
  if (/invalid image|unsupported|could not be processed|bad request/i.test(message)) return "That file could not be read as a picture. Try saving it as JPG or PNG first.";
  return message.slice(0, 300);
};

export async function POST(req: Request) {
  const session = await auth();
  if (!isAdminEmail(session?.user?.email)) return refuse("Your sign-in has run out. Open the dashboard in a new tab, sign in, then try again here: nothing on this page is lost.", 401);

  try {
    // The last step of a file sent in pieces.
    if (req.headers.get("content-type")?.includes("application/json")) {
      const body = (await req.json()) as { parts?: unknown; name?: unknown; type?: unknown };
      const parts = Array.isArray(body.parts) ? body.parts.map(String).filter((id) => /^file-[a-f0-9]{40}-[a-z0-9]+$/.test(id)) : [];
      const name = String(body.name ?? "upload").slice(0, 200);
      const type = String(body.type ?? "");
      const kind = kindOf(type);
      if (!parts.length || !kind) return refuse("Nothing to put together.");
      if (parts.length > MAX_VIDEO / PIECE + 1) return refuse(`${name} is too large.`);
      const client = adminClient();
      // Read by id, not searched for: a search does not see a file for a second or so after it is stored.
      const found = await client.getDocuments<{ _id: string; url: string; label?: string }>([...new Set(parts)]);
      const byId = new Map(found.filter((f): f is NonNullable<typeof f> => f?.label === PART_LABEL).map((f) => [f._id, f.url]));
      if (parts.some((id) => !byId.has(id))) return refuse("A piece of the file went missing on the way. Please choose the file again.", 409);
      let keep: string | null = null;
      try {
        const pieces: Buffer[] = [];
        for (const id of parts) {
          // A piece stored a moment ago may take a beat to be served; ask again before giving up.
          let res: Response | null = null;
          for (let attempt = 0; attempt < 4 && !res?.ok; attempt++) {
            if (attempt) await new Promise((r) => setTimeout(r, 400 * attempt));
            res = await fetch(byId.get(id)!, { cache: "no-store" }).catch(() => null);
          }
          if (!res?.ok) return refuse("A piece of the file could not be read back. Please choose the file again.", 502);
          pieces.push(Buffer.from(await res.arrayBuffer()));
        }
        const stored = await store(kind, Buffer.concat(pieces), name, type);
        keep = stored.id;
        return NextResponse.json(stored, { headers: { "Cache-Control": "no-store" } });
      } finally {
        // The pieces have done their job, whether or not the whole was accepted.
        await Promise.all([...byId.keys()].filter((id) => id !== keep).map((id) => client.delete(id).catch(() => {})));
      }
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return refuse("No file arrived.");
    if (file.size > PIECE) return refuse("That is more than fits in one go.", 413);
    const bytes = Buffer.from(await file.arrayBuffer());

    if (form.has("part")) {
      const asset = await adminClient().assets.upload("file", bytes, { filename: `upload-part-${String(form.get("part")).replace(/\D/g, "").slice(0, 4)}.bin`, contentType: "application/octet-stream", label: PART_LABEL });
      return NextResponse.json({ part: asset._id }, { headers: { "Cache-Control": "no-store" } });
    }

    const name = String(form.get("name") ?? file.name ?? "upload").slice(0, 200);
    const type = String(form.get("type") ?? file.type ?? "");
    const kind = kindOf(type);
    if (!kind) return refuse(`${name} is not a photo or a video this shop can show (JPG, PNG, WebP, GIF, SVG, MP4 or WebM).`);
    return NextResponse.json(await store(kind, bytes, name, type), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[upload]", err);
    return refuse(plain(err), 500);
  }
}
