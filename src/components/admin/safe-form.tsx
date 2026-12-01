"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FormWorking } from "@/components/busy";
import { pendingUploads, uploadsInFlight } from "@/lib/admin/upload-client";
import { reasonFor, redirectOf, verdictOf, weightOf } from "@/lib/admin/form-outcome";

type Action = (formData: FormData) => void | Promise<void>;

/** Above this a request would be turned away by the hosting before any of our code saw it. */
const MOST = 3.5 * 1024 * 1024;

/*
 * A dashboard form that cannot lose what was typed.
 *
 * A plain <form action={save}> hands the whole page to the framework: if the save fails for any
 * reason (a dropped connection, a request the hosting turns away, a fault on the server), the page
 * is replaced by an error screen and everything in the form is gone. This form sends the same
 * fields to the same server action itself, and stays on screen whatever comes back:
 *
 *   - it waits for photos still uploading before it saves;
 *   - it refuses, with a sentence, to send more than a request can carry;
 *   - a failure shows as a message at the top of the screen, with the form exactly as it was and
 *     Save ready to be pressed again;
 *   - what the server has to say after a save ("Saved", or what to put right) is shown in the same
 *     place, wherever on a long page the person happens to be.
 *
 * Buttons that do something other than save carry `name="_do"` and a value naming an entry of
 * `also` (delete, make a GIF…). `formNoValidate` on such a button works as it always has, and
 * `data-confirm="…"` makes it ask before doing something that can't be undone.
 */
export default function SafeForm({ action, also = {}, children, className, id }: { action: Action; also?: Record<string, Action>; children: ReactNode; className?: string; id?: string }) {
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState<{ kind: "error" | "ok" | "wait"; text: string } | null>(null);
  const busy = useRef(false);
  const fade = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (fade.current && clearTimeout(fade.current)), []);

  const say = useCallback((next: { kind: "error" | "ok" | "wait"; text: string } | null) => {
    if (fade.current) clearTimeout(fade.current);
    setNote(next);
    if (next?.kind === "ok") fade.current = setTimeout(() => setNote(null), 4000);
  }, []);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const chosen = submitter?.name === "_do" ? also[submitter.value] : undefined;
    const run = chosen ?? action;
    // Something that can't be undone asks first.
    const sure = submitter?.dataset.confirm;
    if (sure && !window.confirm(sure)) return;
    busy.current = true;
    setWorking(true);
    try {
      if (uploadsInFlight() > 0) {
        say({ kind: "wait", text: "Waiting for a photo that is still uploading…" });
        await pendingUploads();
        // Let the fields that just received their file write themselves into the form.
        await new Promise((r) => setTimeout(r, 80));
      }
      say(null);
      // Older Safari takes no second argument here; the button's own name and value are added by hand then.
      let data: FormData;
      try {
        data = new FormData(form, submitter ?? undefined);
      } catch {
        data = new FormData(form);
      }
      if (submitter?.name && !data.has(submitter.name)) data.append(submitter.name, submitter.value);
      if (weightOf(data.values()) > MOST) {
        say({ kind: "error", text: "Not saved: this is more than can be sent in one go. If a photo or file was added with a plain file button, add it through the photo field instead, then save again. Nothing you typed is lost." });
        return;
      }
      await run(data);
      // An action that neither failed nor sent us anywhere has simply done its work.
      if (!chosen) say({ kind: "ok", text: "Saved." });
    } catch (err) {
      const to = redirectOf(err, window.location.href);
      if (to) {
        // The server finished and is taking the page somewhere; what it says rides in the address.
        say(verdictOf(to));
        return;
      }
      // A warning, not an error: it has been handled, and is said on screen.
      console.warn("[form] not saved:", err);
      say({ kind: "error", text: `Not saved. ${reasonFor(err, typeof navigator === "undefined" || navigator.onLine !== false)} Nothing you typed is lost: everything is still here. Press ${submitter?.textContent?.trim() || "Save"} again in a moment.` });
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };

  // Return in a one-line field. Left to the browser, it "presses" the first submit button in the form,
  // which on a product page is Make a GIF, not Save: the GIF was made, the page came back, and what
  // had been typed since the last save was gone. Here Return means Save (the form's own action), and
  // never one of the other buttons. A field that handles Return itself (a size, a tag) has already
  // stopped it by then; typing in another script's input method (composing) is left alone.
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Enter" || event.defaultPrevented || event.nativeEvent.isComposing) return;
    const field = event.target;
    if (!(field instanceof HTMLInputElement) || ["checkbox", "radio", "button", "submit", "reset", "file", "image", "color", "range"].includes(field.type)) return;
    event.preventDefault();
    const save = event.currentTarget.querySelector<HTMLButtonElement>('button[type="submit"]:not([name="_do"]):not([disabled])');
    if (!save) return;
    if (typeof event.currentTarget.requestSubmit === "function") event.currentTarget.requestSubmit(save);
    else save.click();
  };

  return (
    <form id={id} className={className} onSubmit={onSubmit} onKeyDown={onKeyDown} aria-busy={working}>
      <FormWorking.Provider value={working}>{children}</FormWorking.Provider>
      {/* On <body>, not in the form: night mode puts a filter on the dashboard's wrapper, and a filter pins
          "fixed" to that wrapper instead of the screen. Here the message is at the top of the screen wherever
          the page is scrolled to. */}
      {note && typeof document !== "undefined" && createPortal(
        <div role={note.kind === "error" ? "alert" : "status"} data-form-note={note.kind} className={`admin-night-portal fixed top-[max(12px,env(safe-area-inset-top))] left-1/2 z-[80] flex w-[min(560px,calc(100vw-24px))] -translate-x-1/2 items-start gap-[12px] border px-[14px] py-[12px] font-gotham text-paragraph leading-normal shadow-[0_6px_24px_rgba(0,0,0,0.12)] ${note.kind === "error" ? "border-[#b00020] bg-white text-[#b00020]" : "border-black bg-white text-black"}`}>
          <span className="min-w-0 flex-1">{note.text}</span>
          {note.kind !== "wait" && (
            <button type="button" onClick={() => say(null)} aria-label="Close this message" className="shrink-0 px-[4px] text-[16px] leading-none text-black/50 hover:text-black">
              ×
            </button>
          )}
        </div>,
        document.body,
      )}
    </form>
  );
}
