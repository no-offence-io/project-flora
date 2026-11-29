"use client";

import { useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { editorFromRich, richFromEditor, safeHref, type EditorNode, type RichBlock } from "@/lib/rich-text";

/*
 * A text box with formatting, like the one in the owner's old shop: bold, italic, a small heading,
 * bullet and numbered lists, links and a dividing line, with undo and redo for an iPad without a
 * keyboard. No fonts, sizes or colours: those belong to the brand, and the shop draws every
 * description the same way. Text pasted from elsewhere (her old shop, Word, a website) keeps its
 * bold, lists and links and loses the rest.
 *
 * The box grows with the text. It posts one hidden field, `name`, holding the formatted text as JSON
 * (lib/rich-text.ts), which the save action checks again and turns into the plain text as well.
 */

const Bold = () => <span className="font-semibold">B</span>;
const Italic = () => <span className="font-americana italic">I</span>;

export default function RichTextEditor({ name, initial, label, placeholder = "" }: { name: string; initial: RichBlock[]; /** For screen readers; the visible label is the field's. */ label: string; placeholder?: string }) {
  const [value, setValue] = useState(() => JSON.stringify(initial));
  const [linking, setLinking] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  const editor = useEditor({
    // Rendered on the server first; the editor itself starts in the browser, so nothing mismatches.
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        code: false,
        codeBlock: false,
        blockquote: false,
        strike: false,
        underline: false,
        // Headings pasted at any level become the one heading the shop has.
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        link: { openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: "https", validate: (href) => safeHref(href) !== null },
      }),
    ],
    content: editorFromRich(initial),
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        class: "rich-editor min-h-[220px] px-[14px] py-[12px] font-gotham text-paragraph text-black outline-none",
      },
    },
    onUpdate: ({ editor }) => setValue(JSON.stringify(richFromEditor(editor.getJSON() as EditorNode))),
  });

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            bold: e.isActive("bold"),
            italic: e.isActive("italic"),
            heading: e.isActive("heading"),
            bullet: e.isActive("bulletList"),
            number: e.isActive("orderedList"),
            link: e.isActive("link"),
            href: (e.getAttributes("link").href as string | undefined) ?? "",
            empty: e.state.selection.empty,
            canUndo: e.can().undo(),
            canRedo: e.can().redo(),
          }
        : null,
  });

  const run = (fn: (e: Editor) => void) => () => {
    if (!editor) return;
    fn(editor);
  };
  const openLink = () => {
    if (!editor || !state) return;
    setLinkError(null);
    if (!state.link && state.empty) {
      setLinking("");
      setLinkError("First select the words that should be a link, then tap Link.");
      return;
    }
    setLinking(state.href);
  };
  const applyLink = () => {
    if (!editor || linking === null) return;
    const href = safeHref(linking);
    if (!href) return setLinkError("That doesn't look like a web address. Try e.g. https://instagram.com/… or /shop");
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setLinking(null);
    setLinkError(null);
  };
  const removeLink = () => {
    editor?.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinking(null);
    setLinkError(null);
  };

  const tool = (on: boolean) => `flex h-[40px] min-w-[40px] items-center justify-center px-[10px] text-[13px] leading-none transition-colors disabled:opacity-30 ${on ? "bg-black text-white" : "text-black hover:bg-black/5"}`;
  // Tapping a tool must not take the cursor out of the text first.
  const keep = (e: React.MouseEvent) => e.preventDefault();
  const tools: { label: string; title: string; on?: boolean; disabled?: boolean; onClick: () => void; content: React.ReactNode }[] = [
    { label: "Bold", title: "Bold", on: state?.bold, onClick: run((e) => e.chain().focus().toggleBold().run()), content: <Bold /> },
    { label: "Italic", title: "Italic", on: state?.italic, onClick: run((e) => e.chain().focus().toggleItalic().run()), content: <Italic /> },
    { label: "Heading", title: "A small heading", on: state?.heading, onClick: run((e) => e.chain().focus().toggleHeading({ level: 3 }).run()), content: "Heading" },
    { label: "Bullet list", title: "Bullet list", on: state?.bullet, onClick: run((e) => e.chain().focus().toggleBulletList().run()), content: "• List" },
    { label: "Numbered list", title: "Numbered list", on: state?.number, onClick: run((e) => e.chain().focus().toggleOrderedList().run()), content: "1. List" },
    { label: "Link", title: "Make the selected words a link", on: state?.link || linking !== null, onClick: openLink, content: "Link" },
    { label: "Dividing line", title: "A dividing line", onClick: run((e) => e.chain().focus().setHorizontalRule().run()), content: "—" },
    { label: "Undo", title: "Undo", disabled: !state?.canUndo, onClick: run((e) => e.chain().focus().undo().run()), content: "↶" },
    { label: "Redo", title: "Redo", disabled: !state?.canRedo, onClick: run((e) => e.chain().focus().redo().run()), content: "↷" },
  ];

  return (
    <div className="flex min-w-0 flex-col border border-black/20 focus-within:border-black/60">
      <input type="hidden" name={name} value={value} />
      <div role="toolbar" aria-label={`Formatting for ${label}`} className="sticky top-0 z-[5] flex flex-wrap items-center gap-[2px] border-b border-black/10 bg-white p-[4px]">
        {tools.map((t) => (
          <button key={t.label} type="button" aria-label={t.label} title={t.title} aria-pressed={t.on === undefined ? undefined : Boolean(t.on)} disabled={!editor || t.disabled} onMouseDown={keep} onClick={t.onClick} className={tool(Boolean(t.on))}>
            {t.content}
          </button>
        ))}
      </div>
      {linking !== null && (
        <div className="flex flex-col gap-[8px] border-b border-black/10 p-[8px] font-gotham text-paragraph">
          {!(linkError && !state?.link && state?.empty) && (
            <div className="flex flex-wrap items-center gap-[8px]">
              <input
                value={linking}
                onChange={(e) => setLinking(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyLink();
                  }
                  if (e.key === "Escape") setLinking(null);
                }}
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                placeholder="https://… or /shop"
                aria-label="Link address"
                autoFocus
                className="h-[40px] min-w-0 flex-1 border border-black/20 bg-transparent px-[10px] text-black outline-none focus:border-black/60"
              />
              <button type="button" onClick={applyLink} className="h-[40px] bg-black px-[14px] text-white">
                {state?.link ? "Change link" : "Add link"}
              </button>
              {state?.link && (
                <button type="button" onClick={removeLink} className="h-[40px] px-[6px] text-[11px] text-black/60 underline">
                  Remove link
                </button>
              )}
            </div>
          )}
          <div className="flex items-center justify-between gap-[8px] text-[11px] leading-normal">
            <span className={linkError ? "text-[#b00020]" : "text-black/50"} role={linkError ? "alert" : undefined}>
              {linkError ?? "Opens in a new tab when it goes to another site."}
            </span>
            <button type="button" onClick={() => { setLinking(null); setLinkError(null); }} className="text-black/50 underline">
              Close
            </button>
          </div>
        </div>
      )}
      {editor ? (
        <EditorContent editor={editor} data-placeholder={placeholder} />
      ) : (
        // Before the editor has started: the same text, so the box does not jump.
        <div aria-hidden className="rich-editor min-h-[220px] px-[14px] py-[12px] font-gotham text-paragraph text-black/50">
          {initial.length ? "Loading the text…" : placeholder}
        </div>
      )}
    </div>
  );
}
