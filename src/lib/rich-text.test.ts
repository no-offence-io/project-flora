import { describe, expect, it } from "vitest";
import { cleanRich, editorFromRich, matches, plainOf, richFor, richFromEditor, richFromPlain, safeHref, type EditorNode, type RichBlock } from "./rich-text";

const span = (text: string, marks: string[] = []) => ({ _type: "span", _key: Math.random().toString(36).slice(2, 8), text, marks });
const block = (children: ReturnType<typeof span>[], extra: Record<string, unknown> = {}) => ({ _type: "block", _key: Math.random().toString(36).slice(2, 8), style: "normal", markDefs: [], children, ...extra });

// A description as Ida writes them in her old shop: a paragraph, bold labels, a divider, a list.
const ida: EditorNode = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Handmade in small batches from " }, { type: "text", text: "100% cowhide", marks: [{ type: "bold" }] }, { type: "text", text: "." }] },
    { type: "horizontalRule" },
    { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Care" }] },
    { type: "paragraph", content: [{ type: "text", text: "WASH:", marks: [{ type: "bold" }] }, { type: "text", text: " Cold, by hand." }, { type: "hardBreak" }, { type: "text", text: "DRY:", marks: [{ type: "bold" }] }, { type: "text", text: " In the shade." }] },
    { type: "bulletList", content: [
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Three inner pockets" }] }] },
      { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Magnetic snap" }] }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "hidden" }] }] }] }] },
    ] },
    { type: "orderedList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Open" }] }] }, { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Fill", marks: [{ type: "italic" }] }] }] }] },
    { type: "paragraph", content: [{ type: "text", text: "See our ", marks: [] }, { type: "text", text: "care guide", marks: [{ type: "link", attrs: { href: "/care" } }] }, { type: "text", text: " or " }, { type: "text", text: "write to us", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] },
  ],
};

describe("richFromEditor", () => {
  const rich = richFromEditor(ida);
  const blocks = rich.filter((b) => b._type === "block") as Extract<RichBlock, { _type: "block" }>[];

  it("keeps paragraphs, the heading, the divider and the lists, in order", () => {
    expect(rich.map((b) => (b._type === "divider" ? "—" : `${b.style}${b.listItem ? `/${b.listItem}${b.level}` : ""}`))).toEqual(["normal", "—", "h3", "normal", "normal/bullet1", "normal/bullet1", "normal/bullet2", "normal/number1", "normal/number1", "normal"]);
  });

  it("keeps bold and italic, and line breaks inside a paragraph", () => {
    expect(blocks[0].children.map((c) => [c.text, c.marks.join()])).toEqual([["Handmade in small batches from ", ""], ["100% cowhide", "strong"], [".", ""]]);
    expect(blocks[2].children.map((c) => c.text).join("")).toBe("WASH: Cold, by hand.\nDRY: In the shade.");
    expect(blocks[7].children[0].marks).toEqual(["em"]);
  });

  it("keeps a safe link and drops a dangerous one, keeping its words", () => {
    const last = blocks.at(-1)!;
    expect(last.markDefs).toEqual([{ _type: "link", _key: expect.any(String), href: "/care" }]);
    expect(last.children.map((c) => c.text).join("")).toBe("See our care guide or write to us");
    expect(JSON.stringify(last)).not.toContain("javascript");
  });

  it("comes back the same through the editor", () => {
    expect(plainOf(richFromEditor(editorFromRich(rich)))).toBe(plainOf(rich));
    expect(richFromEditor(editorFromRich(rich)).map((b) => (b._type === "block" ? [b.style, b.listItem ?? "", b.level ?? 0, b.children.map((c) => `${c.text}|${c.marks.length}`).join()] : "—"))).toEqual(rich.map((b) => (b._type === "block" ? [b.style, b.listItem ?? "", b.level ?? 0, b.children.map((c) => `${c.text}|${c.marks.length}`).join()] : "—")));
  });

  it("is nothing for an empty editor", () => {
    expect(richFromEditor({ type: "doc", content: [{ type: "paragraph" }] })).toEqual([]);
    expect(richFromEditor(null)).toEqual([]);
  });

  it("turns anything the shop has no place for into plain words", () => {
    const odd = richFromEditor({ type: "doc", content: [{ type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Quoted", marks: [{ type: "underline" }, { type: "textStyle", attrs: { color: "red" } }] }] }] }] });
    expect(odd).toEqual([{ _type: "block", _key: expect.any(String), style: "normal", markDefs: [], children: [{ _type: "span", _key: expect.any(String), text: "Quoted", marks: [] }] }]);
  });
});

describe("plainOf", () => {
  it("reads as the description always did, lists on their own lines", () => {
    expect(plainOf(richFromEditor(ida))).toBe(
      "Handmade in small batches from 100% cowhide.\n\nCare\n\nWASH: Cold, by hand.\nDRY: In the shade.\n\n• Three inner pockets\n• Magnetic snap\n  • hidden\n1. Open\n2. Fill\n\nSee our care guide or write to us",
    );
  });
});

describe("cleanRich", () => {
  it("drops what the shop cannot show, and keeps what it can", () => {
    const dirty = [
      { _type: "image", asset: {} },
      block([span("Kept", ["strong", "underline", "em", "strong"])], { style: "h1" }),
      { _type: "divider", _key: "d" },
      { _type: "divider", _key: "d2" },
      block([span("   ")]),
      block([span("Item")], { listItem: "checkbox", level: 9 }),
      block([span("Deep")], { listItem: "bullet", level: 9 }),
      { _type: "divider" },
    ];
    const clean = cleanRich(dirty);
    expect(clean.map((b) => (b._type === "divider" ? "—" : `${b.style}:${b.listItem ?? ""}${b.level ?? ""}:${b.children[0].marks.join("+")}`))).toEqual(["normal::strong+em", "—", "normal::", "normal:bullet3:"]);
  });

  it("refuses links that are not to the web, email or the shop", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "vbscript:x", "file:///etc", "ftp://x", " "]) expect(safeHref(bad)).toBeNull();
    expect(safeHref("www.prosjectflora.com")).toBe("https://www.prosjectflora.com/");
    expect(safeHref("https://instagram.com/flora")).toBe("https://instagram.com/flora");
    expect(safeHref("/shop")).toBe("/shop");
    expect(safeHref("mailto:hei@flora.no")).toBe("mailto:hei@flora.no");
  });

  it("drops a link mark whose link is unsafe, and invisible control characters", () => {
    const b = cleanRich([{ ...block([span("x\u0007y", ["l1"])]), markDefs: [{ _type: "link", _key: "l1", href: "javascript:x" }] }])[0] as Extract<RichBlock, { _type: "block" }>;
    expect(b.markDefs).toEqual([]);
    expect(b.children[0]).toMatchObject({ text: "xy", marks: [] });
  });

  it("gives every block and span its own key", () => {
    const clean = cleanRich([block([span("a"), span("b")], { _key: "same" }), block([span("c")], { _key: "same" })]);
    const keys = clean.flatMap((b) => (b._type === "block" ? [b._key, ...b.children.map((c) => c._key)] : [b._key]));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keeps the text within bounds", () => {
    const huge = Array.from({ length: 500 }, (_, i) => block([span(`Paragraph ${i} `.repeat(20))]));
    const clean = cleanRich(huge);
    expect(plainOf(clean).length).toBeLessThanOrEqual(20_000 + 2 * clean.length);
    expect(clean.length).toBeLessThanOrEqual(300);
  });

  it("is nothing for anything that is not a list", () => {
    expect(cleanRich("text")).toEqual([]);
    expect(cleanRich(null)).toEqual([]);
  });
});

describe("matching the plain text", () => {
  const rich = richFromEditor(ida);
  const plain = plainOf(rich);

  it("shows the formatted text while it says what the plain text says", () => {
    expect(matches(rich, plain)).toBe(true);
    expect(matches(rich, `  ${plain.replace(/\n/g, "\n ")} `)).toBe(true);
    expect(richFor(plain, undefined, rich)).toBeDefined();
  });

  it("shows the plain text once it says something else (changed in the Studio, or translated)", () => {
    expect(matches(rich, plain.replace("cowhide", "goat leather"))).toBe(false);
    expect(richFor("Håndlaget i små serier.", rich)).toBeUndefined();
    expect(matches([], "")).toBe(false);
  });

  it("makes old plain descriptions into paragraphs that match them", () => {
    const old = "Handmade in Vietnam.\n\nWASH: cold\nDRY: shade";
    const made = richFromPlain(old);
    expect(made).toHaveLength(2);
    expect(matches(made, old)).toBe(true);
    expect(plainOf(richFromEditor(editorFromRich(made)))).toBe(old);
  });
});
