import Image from "next/image";
import { deleteMedia } from "../actions";
import { Button, Card, Heading, Labelled, Muted, Subheading } from "@/components/admin/ui";
import { formatBytes, listMedia, type MediaAsset } from "@/lib/admin/media";
import { videoStill } from "@/lib/admin/video-still";
import { requireAdmin } from "@/lib/admin/session";
import MediaUploader from "@/components/admin/media-uploader";

/**
 * Everything ever uploaded: photos and videos, newest first, with where they're used. Upload here
 * to have a file ready, or upload straight from the field that needs it — both end up in this list.
 * A file is sorted by what it is, not by how it was stored: a GIF is a picture and sits with the
 * photos, and the shop's fonts and anything else get a list of their own, not a video tile.
 */
const FONT = /\.(otf|ttf|woff2?)$/i;
const kindOf = (a: MediaAsset) => (a.mimeType?.startsWith("font/") || FONT.test(a.originalFilename ?? "") ? "Font" : (a.originalFilename?.split(".").pop() ?? "File").toUpperCase());

function Usage({ asset }: { asset: MediaAsset }) {
  return <>{asset.usedBy === 0 ? "not in use" : `used in ${asset.usedBy}`}</>;
}

function DeleteUnused({ asset }: { asset: MediaAsset }) {
  if (asset.usedBy !== 0) return null;
  return (
    <form action={deleteMedia}>
      <input type="hidden" name="id" value={asset._id} />
      <button type="submit" className="text-black/50 underline transition-colors hover:text-black">
        Delete
      </button>
    </form>
  );
}

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const assets = await listMedia();
  const isFile = (a: MediaAsset) => a._type === "sanity.fileAsset";
  const videos = assets.filter((a) => isFile(a) && a.mimeType?.startsWith("video/"));
  // Photos, and pictures stored as files (a GIF keeps its movement that way).
  const images = assets.filter((a) => a._type === "sanity.imageAsset" || (isFile(a) && a.mimeType?.startsWith("image/")));
  const others = assets.filter((a) => isFile(a) && !videos.includes(a) && !images.includes(a));

  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <Heading>Media</Heading>
        <Muted>
          {images.length} photos, {videos.length} videos{others.length > 0 ? `, ${others.length} other files` : ""}. Files in use can&apos;t be deleted; remove them from their page first.
        </Muted>
        {saved && <Muted>Uploaded.</Muted>}
        {error && (
          <p className="m-0 font-gotham text-paragraph text-[#b00020]" role="alert">
            {error}
          </p>
        )}
      </div>

      <Card className="md:max-w-[640px]">
        <Subheading>Upload</Subheading>
        <div className="h-px w-full bg-black/25" />
        <MediaUploader />
      </Card>

      <section className="flex flex-col gap-[12px]">
        <Subheading>Photos</Subheading>
        <div className="h-px w-full bg-black/25" />
        {images.length === 0 ? (
          <Muted>No photos yet.</Muted>
        ) : (
          <ul className="m-0 grid list-none grid-cols-2 gap-[12px] p-0 md:grid-cols-4 lg:grid-cols-6">
            {images.map((a) => (
              <li key={a._id} className="flex flex-col gap-[6px] font-gotham text-[11px] leading-normal text-black">
                <a href={a.url} target="_blank" rel="noreferrer" className="relative flex aspect-[4/5] w-full items-center justify-center bg-[#f7f7f7]">
                  {isFile(a) ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a GIF as it is, so it keeps moving
                    <img src={a.url} alt={a.originalFilename ?? ""} loading="lazy" className="absolute inset-0 h-full w-full object-contain p-[12px]" />
                  ) : (
                    <Image src={a.url} alt={a.originalFilename ?? ""} fill sizes="200px" className="object-contain p-[12px]" />
                  )}
                </a>
                <span className="truncate" title={a.originalFilename}>{a.originalFilename ?? a._id}</span>
                <span className="text-black/50">
                  {isFile(a) ? kindOf(a) : `${a.width}×${a.height}`} · {formatBytes(a.size)} · <Usage asset={a} />
                </span>
                <DeleteUnused asset={a} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-[12px]">
        <Subheading>Videos</Subheading>
        <div className="h-px w-full bg-black/25" />
        {videos.length === 0 ? (
          <Muted>No videos yet.</Muted>
        ) : (
          <ul className="m-0 grid list-none grid-cols-1 gap-[12px] p-0 md:grid-cols-3">
            {videos.map((a) => (
              <li key={a._id} className="flex flex-col gap-[6px] font-gotham text-[11px] leading-normal text-black">
                {/* The address asks for a frame just into the video, which the browser then shows as the tile's picture. */}
                <video src={videoStill(a.url)} controls muted playsInline preload="metadata" className="aspect-video w-full bg-[#f7f7f7] object-contain" />
                <span className="truncate" title={a.originalFilename}>{a.originalFilename ?? a._id}</span>
                <span className="text-black/50">
                  {formatBytes(a.size)} · <Usage asset={a} />
                </span>
                <DeleteUnused asset={a} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {others.length > 0 && (
        <section className="flex flex-col gap-[12px]">
          <Subheading>Fonts and other files</Subheading>
          <div className="h-px w-full bg-black/25" />
          <ul className="m-0 flex list-none flex-col p-0 font-gotham text-paragraph text-black md:max-w-[640px]">
            {others.map((a) => (
              <li key={a._id} className="flex flex-wrap items-baseline justify-between gap-x-[24px] gap-y-[4px] border-b border-black/20 py-[10px]">
                <a href={a.url} target="_blank" rel="noreferrer" className="min-w-0 truncate underline" title={a.originalFilename}>
                  {a.originalFilename ?? a._id}
                </a>
                <span className="flex items-baseline gap-[12px] text-[11px] leading-normal text-black/50">
                  <span>
                    {kindOf(a)} · {formatBytes(a.size)} · <Usage asset={a} />
                  </span>
                  <DeleteUnused asset={a} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
