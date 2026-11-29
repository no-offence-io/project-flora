/*
 * A product description with formatting: paragraphs, a small heading, bullet and numbered lists,
 * bold, italic, links and a dividing line. What the owner had in her old shop's editor, minus fonts,
 * sizes and colours, which belong to the brand and not to each description.
 *
 * Stored as Portable Text (Sanity's format for rich text) in `descriptionRich`, next to the plain
 * `description`, which stays the text of record: search, the page's summary for Google, the
 * translation warnings and anything else that wants words read it. The plain text is always made
 * from the formatted one when a product is saved, and the shop shows the formatted version only
 * while the two still say the same thing (`matches`). A description changed anywhere else (in the
 * Studio, or a Norwegian translation added as plain text) is therefore shown as it now reads,
 * never as an older formatted copy.
 *
 * Pure and dependency-free, so the rules are unit-tested; the dashboard's editor (TipTap) speaks its
 * own JSON, converted here in both directions.
 */

export type RichSpan = { _type: "span"; _key: string; text: string; marks: string[] };
export type RichLink = { _type: "link"; _key: string; href: string };
export type RichTextBlock = { _type: "block"; _key: string; style: "normal" | "h3"; listItem?: "bullet" | "number"; level?: number; markDefs: RichLink[]; children: RichSpan[] };
export type RichDivider = { _type: "divider"; _key: string };
export type RichBlock = RichTextBlock | RichDivider;

export const MAX_BLOCKS = 300;
export const MAX_CHARS = 20_000;
const MAX_LEVEL = 3;

/** A link the shop may show: the web, email, or a page of the shop itself. "www.x.no" gets its https. Anything else (javascript:, data:…) is no link. */
export function safeHref(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let href = raw.trim();
  if (!href || href.length > 2000 || /\s/.test(href)) return null;
  if (/^www\./i.test(href)) href = `https://${href}`;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  if (/^mailto:[^@\s]+@[^@\s]+$/i.test(href)) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Text without invisible control characters; line breaks and tabs stay. */
const withoutControl = (s: string) => Array.from(s).filter((ch) => { const c = ch.charCodeAt(0); return c === 9 || c === 10 || (c >= 32 && c !== 127); }).join("");

/** The formatted text as stored or as posted, made safe: only what the shop can show, and within bounds. */
export function cleanRich(raw: unknown): RichBlock[] {
  if (!Array.isArray(raw)) return [];
  const used = new Set<string>();
  const key = (wanted: unknown, fallback: string) => {
    let k = typeof wanted === "string" && /^[A-Za-z0-9_-]{1,24}$/.test(wanted) ? wanted : fallback;
    for (let n = 2; used.has(k); n++) k = `${fallback}${n}`;
    used.add(k);
    return k;
  };
  const out: RichBlock[] = [];
  let chars = 0;
  for (const [i, item] of (raw as Record<string, unknown>[]).slice(0, MAX_BLOCKS * 2).entries()) {
    if (!item || typeof item !== "object") continue;
    if (item._type === "divider") {
      // A line at the very top, or right under another, divides nothing.
      if (out.length && out[out.length - 1]._type !== "divider") out.push({ _type: "divider", _key: key(item._key, `d${i}`) });
      continue;
    }
    if (item._type !== "block" || !Array.isArray(item.children)) continue;
    const links = new Map<string, string>();
    for (const def of Array.isArray(item.markDefs) ? (item.markDefs as Record<string, unknown>[]) : []) {
      const href = def?._type === "link" ? safeHref(def.href) : null;
      if (href && typeof def._key === "string") links.set(def._key, href);
    }
    const markDefs: RichLink[] = [];
    const linkKey = new Map<string, string>();
    const children: RichSpan[] = [];
    for (const [j, span] of (item.children as Record<string, unknown>[]).entries()) {
      if (span?._type !== "span" || typeof span.text !== "string") continue;
      const text = withoutControl(span.text.replace(/\r\n?/g, "\n")).slice(0, Math.max(0, MAX_CHARS - chars));
      if (!text) continue;
      chars += text.length;
      const marks: string[] = [];
      for (const m of Array.isArray(span.marks) ? span.marks : []) {
        if ((m === "strong" || m === "em") && !marks.includes(m)) marks.push(m);
        else if (typeof m === "string" && links.has(m)) {
          if (!linkKey.has(m)) {
            const k = key(m, `l${i}x${j}`);
            linkKey.set(m, k);
            markDefs.push({ _type: "link", _key: k, href: links.get(m)! });
          }
          if (!marks.includes(linkKey.get(m)!)) marks.push(linkKey.get(m)!);
        }
      }
      children.push({ _type: "span", _key: key(span._key, `s${i}x${j}`), text, marks });
    }
    const listItem = item.listItem === "bullet" || item.listItem === "number" ? item.listItem : undefined;
    // An empty paragraph is a gap the shop's own spacing already gives; an empty list item or heading is nothing.
    if (!children.some((c) => c.text.trim())) continue;
    const level = listItem ? Math.min(MAX_LEVEL, Math.max(1, Number.isInteger(item.level) ? (item.level as number) : 1)) : undefined;
    out.push({ _type: "block", _key: key(item._key, `b${i}`), style: item.style === "h3" && !listItem ? "h3" : "normal", ...(listItem ? { listItem, level } : {}), markDefs, children });
    if (out.length >= MAX_BLOCKS || chars >= MAX_CHARS) break;
  }
  while (out.length && out[out.length - 1]._type === "divider") out.pop();
  return out;
}

const blockText = (b: RichTextBlock) => b.children.map((c) => c.text).join("").trim();

/**
 * The words, as plain text: paragraphs and headings apart, list items on their own lines (with "•"
 * or their number), a divider as a paragraph break. What search, summaries and translations read.
 */
export function plainOf(blocks: RichBlock[]): string {
  const parts: string[] = [];
  // The count at each level of the list being read, and which kind of list each level is.
  let numbers: number[] = [];
  let kinds: string[] = [];
  let previousWasList = false;
  for (const b of blocks) {
    if (b._type === "divider") {
      previousWasList = false;
      numbers = [];
      kinds = [];
      continue;
    }
    const text = blockText(b);
    if (!text) continue;
    if (b.listItem) {
      const level = b.level ?? 1;
      numbers = numbers.slice(0, level);
      kinds = kinds.slice(0, level);
      while (numbers.length < level) numbers.push(0);
      // A list of another kind right after one starts its count again.
      if (kinds[level - 1] !== b.listItem) numbers[level - 1] = 0;
      kinds[level - 1] = b.listItem;
      numbers[level - 1] += 1;
      const line = `${"  ".repeat(level - 1)}${b.listItem === "number" ? `${numbers[level - 1]}.` : "•"} ${text}`;
      if (previousWasList) parts[parts.length - 1] += `\n${line}`;
      else parts.push(line);
      previousWasList = true;
    } else {
      parts.push(text);
      previousWasList = false;
      numbers = [];
      kinds = [];
    }
  }
  return parts.join("\n\n");
}

/** Formatted text from plain: a paragraph per blank-line-separated part, single line breaks kept. For a description written before there was formatting. */
export function richFromPlain(text: string): RichBlock[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => ({ _type: "block" as const, _key: `p${i}`, style: "normal" as const, markDefs: [], children: [{ _type: "span" as const, _key: `p${i}s`, text: p, marks: [] }] }));
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** Whether the formatted text still says what the plain text says, so it may be shown in its place. */
export const matches = (blocks: RichBlock[] | null | undefined, plain: string | null | undefined): boolean => Boolean(blocks?.length) && squash(plainOf(blocks!)) === squash(plain ?? "");

/** The formatted text to show for a plain text: the first of the candidates that still says the same thing, or none. */
export function richFor(plain: string | null | undefined, ...candidates: unknown[]): RichBlock[] | undefined {
  for (const c of candidates) {
    const blocks = cleanRich(c);
    if (matches(blocks, plain)) return blocks;
  }
  return undefined;
}

/* ---------------- the editor's JSON (TipTap / ProseMirror), both ways ---------------- */

export type EditorMark = { type: string; attrs?: Record<string, unknown> };
export type EditorNode = { type: string; attrs?: Record<string, unknown>; content?: EditorNode[]; text?: string; marks?: EditorMark[] };

/** The editor's document as formatted text. Anything it holds that the shop has no place for becomes a plain paragraph. */
export function richFromEditor(doc: EditorNode | null | undefined): RichBlock[] {
  const out: Record<string, unknown>[] = [];
  let n = 0;
  const inline = (nodes: EditorNode[] | undefined, extra: Partial<RichTextBlock>) => {
    const markDefs: RichLink[] = [];
    const children: RichSpan[] = [];
    const push = (text: string, marks: string[]) => {
      const last = children[children.length - 1];
      if (last && last.marks.join() === marks.join()) last.text += text;
      else children.push({ _type: "span", _key: `s${n++}`, text, marks });
    };
    for (const node of nodes ?? []) {
      if (node.type === "hardBreak") push("\n", children[children.length - 1]?.marks ?? []);
      else if (node.type === "text" && typeof node.text === "string") {
        const marks: string[] = [];
        for (const m of node.marks ?? []) {
          if (m.type === "bold") marks.push("strong");
          else if (m.type === "italic") marks.push("em");
          else if (m.type === "link") {
            const href = safeHref(m.attrs?.href);
            if (!href) continue;
            let def = markDefs.find((d) => d.href === href);
            if (!def) markDefs.push((def = { _type: "link", _key: `l${n++}`, href }));
            marks.push(def._key);
          }
        }
        push(node.text, marks);
      } else if (node.content) {
        // Something inline the shop has no place for: its words, without it.
        for (const inner of node.content) if (inner.type === "text" && inner.text) push(inner.text, []);
      }
    }
    out.push({ _type: "block", _key: `b${n++}`, style: "normal", markDefs, children, ...extra });
  };
  const blocks = (nodes: EditorNode[] | undefined, list?: { kind: "bullet" | "number"; level: number }) => {
    for (const node of nodes ?? []) {
      if (node.type === "paragraph") inline(node.content, list ? { listItem: list.kind, level: list.level } : {});
      else if (node.type === "heading") inline(node.content, list ? { listItem: list.kind, level: list.level } : { style: "h3" });
      else if (node.type === "horizontalRule") out.push({ _type: "divider", _key: `d${n++}` });
      else if (node.type === "bulletList" || node.type === "orderedList") {
        const kind = node.type === "bulletList" ? "bullet" : "number";
        for (const item of node.content ?? []) blocks(item.content, { kind, level: Math.min(MAX_LEVEL, (list?.level ?? 0) + 1) });
      } else if (node.type === "text" || node.type === "hardBreak") inline([node], {});
      else blocks(node.content, list);
    }
  };
  blocks(doc?.content);
  return cleanRich(out);
}

/** Formatted text as the editor's document. Lists are rebuilt from their levels. */
export function editorFromRich(rich: RichBlock[]): EditorNode {
  const content: EditorNode[] = [];
  const inline = (b: RichTextBlock): EditorNode[] => {
    const nodes: EditorNode[] = [];
    for (const span of b.children) {
      const marks: EditorMark[] = [];
      for (const m of span.marks) {
        if (m === "strong") marks.push({ type: "bold" });
        else if (m === "em") marks.push({ type: "italic" });
        else {
          const def = b.markDefs.find((d) => d._key === m);
          if (def) marks.push({ type: "link", attrs: { href: def.href } });
        }
      }
      span.text.split("\n").forEach((part, i) => {
        if (i > 0) nodes.push({ type: "hardBreak" });
        if (part) nodes.push({ type: "text", text: part, ...(marks.length ? { marks } : {}) });
      });
    }
    return nodes;
  };
  const paragraph = (b: RichTextBlock): EditorNode => ({ type: "paragraph", ...(b.children.length ? { content: inline(b) } : {}) });
  // Open lists, outermost first; each is the list node and the kind it is.
  let stack: { node: EditorNode; kind: "bullet" | "number" }[] = [];
  for (const b of rich) {
    if (b._type !== "block" || !b.listItem) {
      stack = [];
      if (b._type === "divider") content.push({ type: "horizontalRule" });
      else if (b.style === "h3") content.push({ type: "heading", attrs: { level: 3 }, content: inline(b) });
      else content.push(paragraph(b));
      continue;
    }
    const level = Math.min(b.level ?? 1, stack.length + 1);
    stack = stack.slice(0, level);
    // A list of the other kind at the same level starts a new list.
    if (stack.length === level && stack[level - 1].kind !== b.listItem) stack = stack.slice(0, level - 1);
    if (stack.length < level) {
      const node: EditorNode = { type: b.listItem === "number" ? "orderedList" : "bulletList", content: [] };
      if (stack.length === 0) content.push(node);
      else {
        const parentItem = stack[stack.length - 1].node.content!.at(-1)!;
        parentItem.content!.push(node);
      }
      stack.push({ node, kind: b.listItem });
    }
    stack[level - 1].node.content!.push({ type: "listItem", content: [paragraph(b)] });
  }
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}
