/*
 * The browser's half of uploading (see /admin/upload for the server's). One function, `uploadFile`:
 * give it what the person picked, get back the stored file's id and address.
 *
 * What it takes care of, so no form or field has to:
 *   - A photo bigger than one request can carry is made smaller first, in the browser: scaled to a
 *     generous size and saved again as JPG, or as PNG/WebP when it has see-through parts. A photo
 *     already small enough is sent exactly as it is.
 *   - What still doesn't fit (a video, mostly) is sent in pieces and joined on the server.
 *   - A request that fails for a passing reason (a train tunnel, a server hiccup) is tried again.
 *   - Whatever goes wrong comes back as a sentence a person can act on, never as a crash.
 *
 * `pendingUploads()` lets a form wait for uploads still on their way before it saves.
 */

export type Uploaded = { id: string; url: string; kind: "image" | "video"; filename: string };
type Progress = (fraction: number) => void;

const ENDPOINT = "/admin/upload";
/** What one request carries comfortably under the hosting's 4.5 MB ceiling. */
const ONE_REQUEST = 3.5 * 1024 * 1024;
const PIECE = 3.5 * 1024 * 1024;
/** What the server keeps (see /admin/upload). */
const MOST_PHOTO = 30 * 1024 * 1024;
const MOST_VIDEO = 120 * 1024 * 1024;
/** Long side of a shrunk photo, largest first. 3200 px is more than any screen the shop is seen on needs. */
const SIDES = [3200, 2600, 2000, 1600, 1280, 1024];

const inFlight = new Set<Promise<unknown>>();
/** Resolves when every upload now on its way has finished, well or badly. */
export const pendingUploads = (): Promise<void> => Promise.allSettled([...inFlight]).then(() => undefined);
export const uploadsInFlight = () => inFlight.size;

export class UploadError extends Error {}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One POST, with progress, tried up to three times when the failure looks like it could pass. */
async function send(body: FormData | string, onProgress?: Progress): Promise<Record<string, unknown>> {
  let last: Error = new UploadError("The upload did not go through.");
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await wait(600 * attempt * attempt);
    try {
      return await new Promise<Record<string, unknown>>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", ENDPOINT);
        if (typeof body === "string") xhr.setRequestHeader("Content-Type", "application/json");
        xhr.responseType = "text";
        xhr.timeout = 120_000;
        if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
        xhr.onload = () => {
          let data: Record<string, unknown> = {};
          try {
            data = JSON.parse(xhr.responseText || "{}");
          } catch {
            /* an error page instead of an answer: handled by the status below */
          }
          if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
          const message = typeof data.error === "string" ? data.error : xhr.status === 413 ? "That file is too large to send in one go." : `The server answered ${xhr.status}.`;
          const err = new UploadError(message);
          // Refusals are final; a busy or failing server may answer the next try.
          (err as UploadError & { final?: boolean }).final = xhr.status < 500 && xhr.status !== 408 && xhr.status !== 429;
          reject(err);
        };
        xhr.onerror = () => reject(new UploadError("No connection. Check the internet and try again."));
        xhr.ontimeout = () => reject(new UploadError("The upload took too long. Check the connection and try again."));
        xhr.send(body);
      });
    } catch (err) {
      last = err instanceof Error ? err : new UploadError(String(err));
      if ((last as UploadError & { final?: boolean }).final) break;
    }
  }
  throw last;
}

/* --- making a photo smaller ------------------------------------------------------------------ */

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };

async function decode(file: File): Promise<Decoded | null> {
  try {
    // Turned the right way up as the camera recorded it.
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    /* older Safari, or a format createImageBitmap doesn't know: try an <img> */
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

function draw(d: Decoded, side: number): HTMLCanvasElement {
  const scale = Math.min(1, side / Math.max(d.width, d.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(d.width * scale));
  canvas.height = Math.max(1, Math.round(d.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(d.source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Does any of it show through? A cut-out product photo must keep that. */
function seeThrough(d: Decoded): boolean {
  const canvas = draw(d, 96);
  try {
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  } catch {
    return true; // can't tell: keep it safe
  }
  return false;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
const renamed = (name: string, ext: string) => `${name.replace(/\.[^.]+$/, "") || "photo"}.${ext}`;

/**
 * A photo as it should be sent. Small enough already: untouched. Otherwise the largest version
 * that fits in one request. Returns the original when the browser can't read it; it then goes in
 * pieces like a video and the server says what it thinks of it.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || /svg|gif/.test(file.type)) return file;
  if (file.size <= ONE_REQUEST) return file;
  const d = await decode(file);
  if (!d) return file;
  try {
    const clear = /png|webp/.test(file.type) && seeThrough(d);
    for (const side of SIDES) {
      const canvas = draw(d, side);
      if (!clear) {
        for (const quality of [0.9, 0.82]) {
          const blob = await toBlob(canvas, "image/jpeg", quality);
          if (blob && blob.size <= ONE_REQUEST) return new File([blob], renamed(file.name, "jpg"), { type: "image/jpeg" });
        }
        continue;
      }
      // See-through: WebP keeps it at a fraction of PNG's size where the browser can write WebP (Chrome,
      // Firefox); PNG otherwise (Safari, which answers a request for WebP with a PNG).
      const webp = await toBlob(canvas, "image/webp", 0.9);
      if (webp && webp.type === "image/webp" && webp.size <= ONE_REQUEST) return new File([webp], renamed(file.name, "webp"), { type: "image/webp" });
      const png = await toBlob(canvas, "image/png");
      if (png && png.size <= ONE_REQUEST) return new File([png], renamed(file.name, "png"), { type: "image/png" });
    }
    return file;
  } finally {
    d.close();
  }
}

/* --- sending --------------------------------------------------------------------------------- */

async function sendWhole(file: File, onProgress?: Progress): Promise<Uploaded> {
  const body = new FormData();
  body.set("file", file, file.name);
  body.set("name", file.name);
  body.set("type", file.type);
  return (await send(body, onProgress)) as unknown as Uploaded;
}

async function sendInPieces(file: File, onProgress?: Progress): Promise<Uploaded> {
  const count = Math.ceil(file.size / PIECE);
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const body = new FormData();
    body.set("file", file.slice(i * PIECE, (i + 1) * PIECE), `part-${i}`);
    body.set("part", String(i));
    const answer = await send(body, (f) => onProgress?.((i + f) / (count + 1)));
    if (typeof answer.part !== "string") throw new UploadError("A piece of the file was not accepted. Please try again.");
    parts.push(answer.part);
  }
  const joined = await send(JSON.stringify({ parts, name: file.name, type: file.type }));
  onProgress?.(1);
  return joined as unknown as Uploaded;
}

/** Stores one photo or video and says where it ended up. Rejects with an UploadError whose message can be shown as it is. */
export function uploadFile(file: File, onProgress?: Progress): Promise<Uploaded> {
  const work = (async () => {
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) throw new UploadError(`${file.name} is not a photo or a video.`);
    const ready = await shrinkPhoto(file);
    // Said here, before minutes are spent sending something the server will not keep.
    const most = ready.type.startsWith("image/") ? MOST_PHOTO : MOST_VIDEO;
    if (ready.size > most) throw new UploadError(ready.type.startsWith("image/") ? `It is ${Math.round(ready.size / 1048576)} MB and could not be made lighter here. Save it as a JPG, or at a smaller size, and add it again.` : `It is ${Math.round(ready.size / 1048576)} MB; videos can be up to ${MOST_VIDEO / 1048576} MB. A shorter or more compressed one will do.`);
    const stored = ready.size <= ONE_REQUEST ? await sendWhole(ready, onProgress) : await sendInPieces(ready, onProgress);
    if (!stored?.id || !stored.url) throw new UploadError("The file was sent but no address came back. Please try again.");
    return stored;
  })();
  inFlight.add(work);
  const done = () => inFlight.delete(work);
  work.then(done, done);
  return work;
}
