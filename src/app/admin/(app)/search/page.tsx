import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Heading, Muted, Subheading, Tag } from "@/components/admin/ui";
import { getText, type LocalizedString } from "@/lib/admin/localized";
import { adminClient, kr } from "@/lib/admin/sanity";
import { matches, PLACES, rank, wordsOf } from "@/lib/admin/search";
import { requireAdmin } from "@/lib/admin/session";
import { parseCategories } from "@/lib/categories";
import { isStatus, STATUS_LABEL } from "@/lib/order-status";

/*
 * What the search bar in the sidebar finds, shown here on the right. Everything is read fresh and
 * matched on the server (lib/admin/search.ts): every word typed has to appear, in any field, and
 * accents and Norwegian letters don't matter. Each kind of thing shows its best few; where its own
 * list can search too, a link opens the rest there.
 */

const FEW = 8;

type Row = { key: string; href: string; title: string; detail?: string; right?: string; image?: string | null; tags?: string[] };
type Group = { title: string; rows: Row[]; total: number; more?: string };

type Data = {
  products: { _id: string; name?: LocalizedString; slug?: string; tags?: string[] | null; category?: string; categories?: string[] | null; priceOre?: number; visible?: boolean; image?: string | null; description?: string }[];
  orders: { _id: string; orderNumber?: string; status?: string; totalOre?: number; orderedAt?: string; name?: string; email?: string; phone?: string; address?: string; tracking?: string; note?: string; items?: (string | null)[] | null; demo?: boolean }[];
  accounts: { email?: string; first?: string; last?: string }[];
  discounts: { _id: string; code?: string; description?: string; active?: boolean }[];
  posts: { _id: string; title?: LocalizedString; published?: boolean }[];
  newsletters: { _id: string; title?: string; subject?: string; status?: string }[];
  subscribers: { _id: string; email?: string; unsubscribedAt?: string }[];
  faq: { _id: string; question?: LocalizedString }[];
  categories: unknown;
};

const QUERY = `{
  "products": *[_type == "product" && !(_id in path("drafts.**"))]{ _id, name, "slug": slug.current, tags, category, categories, priceOre, visible, "image": images[0].asset->url },
  "orders": *[_type == "order" && !(_id in path("drafts.**"))] | order(orderedAt desc){ _id, orderNumber, status, totalOre, orderedAt, "name": customer.name, "email": customer.email, "phone": customer.phone, "address": customer.address, "tracking": trackingNumber, "note": internalNote, "items": items[].name, demo },
  "accounts": *[_type == "customer"]{ email, "first": firstName, "last": lastName },
  "discounts": *[_type == "discount"] | order(_createdAt desc){ _id, code, description, active },
  "posts": *[_type == "post" && !(_id in path("drafts.**"))] | order(date desc){ _id, title, published },
  "newsletters": *[_type == "newsletter"] | order(_updatedAt desc){ _id, title, "subject": subjectEn, status },
  "subscribers": *[_type == "subscriber"] | order(signedUpAt desc){ _id, email, unsubscribedAt },
  "faq": *[_type == "faqItem"] | order(order asc){ _id, question },
  "categories": *[_id == "siteSettings"][0].categories
}`;

const statusOf = (s: string | undefined) => {
  const status = s ?? "paid";
  return isStatus(status) ? STATUS_LABEL[status] : null;
};

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" }) : "");

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const q = String((await searchParams).q ?? "").trim().slice(0, 80);
  const words = wordsOf(q);

  if (!words.length) {
    return (
      <div className="flex flex-col gap-[12px]">
        <Heading>Search</Heading>
        <Muted>Type in the search bar to find orders, customers, products, codes, posts, subscribers and places in the dashboard. Every word you type has to match; capital letters and accents don&apos;t matter.</Muted>
      </div>
    );
  }

  const d = await adminClient().fetch<Data>(QUERY);
  const categories = parseCategories(d.categories);
  const categoriesOf = (ids: (string | undefined | null)[]) => categories.filter((c) => ids.includes(c.id));
  const group = (title: string, rows: Row[], more?: string): Group => ({ title, rows: rank(rows, q, (r) => r.title).slice(0, FEW), total: rows.length, more });
  const listSearch = (path: string) => `${path}?q=${encodeURIComponent(q)}`;

  const places = PLACES.filter((p) => matches(words, p.label, p.where, p.words)).map<Row>((p) => ({ key: `${p.href}-${p.label}`, href: p.href, title: p.label, detail: p.where }));

  const products = d.products
    .filter((p) => matches(words, getText(p.name, "en"), getText(p.name, "no"), p.slug, (p.tags ?? []).join(" "), ...categoriesOf([p.category, ...(p.categories ?? [])]).flatMap((c) => [c.en, c.no])))
    .map<Row>((p) => ({ key: p._id, href: `/admin/products/${p._id}`, title: getText(p.name, "en") || getText(p.name, "no") || "Untitled", detail: categoriesOf([p.category, ...(p.categories ?? [])]).map((c) => c.en).join(", "), right: kr(p.priceOre), image: p.image ?? null, tags: p.visible === false ? ["hidden"] : [] }));

  const orders = d.orders
    .filter((o) => matches(words, o.orderNumber, o.name, o.email, o.phone, o.address, o.tracking, o.note, (o.items ?? []).join(" ")))
    .map<Row>((o) => ({
      key: o._id,
      href: `/admin/orders/${o._id}`,
      title: [o.orderNumber, o.name].filter(Boolean).join(" · ") || "Order",
      detail: [day(o.orderedAt), (o.items ?? []).filter(Boolean).join(", ")].filter(Boolean).join(" · "),
      right: kr(o.totalOre),
      tags: [statusOf(o.status), ...(o.demo ? ["test"] : [])].filter((t): t is string => Boolean(t)),
    }));

  // A customer is anyone who has bought (by the email on the order) or has an account.
  const people = new Map<string, { name: string; orders: number }>();
  for (const o of d.orders) {
    const email = (o.email ?? "").trim().toLowerCase();
    if (!email) continue;
    const known = people.get(email);
    people.set(email, { name: known?.name || o.name || "", orders: (known?.orders ?? 0) + 1 });
  }
  for (const a of d.accounts) {
    const email = (a.email ?? "").trim().toLowerCase();
    if (!email) continue;
    const known = people.get(email);
    people.set(email, { name: known?.name || [a.first, a.last].filter(Boolean).join(" "), orders: known?.orders ?? 0 });
  }
  const customers = [...people.entries()]
    .filter(([email, p]) => matches(words, email, p.name))
    .map<Row>(([email, p]) => ({ key: email, href: `/admin/customers/${encodeURIComponent(email)}`, title: p.name || email, detail: p.name ? email : undefined, right: p.orders === 1 ? "1 order" : `${p.orders} orders` }));

  const discounts = d.discounts
    .filter((x) => matches(words, x.code, x.description))
    .map<Row>((x) => ({ key: x._id, href: `/admin/discounts/${x._id}`, title: x.code ?? "Code", detail: x.description, tags: x.active === false ? ["off"] : [] }));

  const categoryRows = categories
    .filter((c) => matches(words, c.en, c.no, c.id))
    .map<Row>((c) => ({ key: c.id, href: "/admin/categories", title: c.en, detail: c.no !== c.en ? c.no : undefined }));

  const posts = d.posts
    .filter((p) => matches(words, getText(p.title, "en"), getText(p.title, "no")))
    .map<Row>((p) => ({ key: p._id, href: `/admin/journal/${p._id}`, title: getText(p.title, "en") || getText(p.title, "no") || "Untitled", tags: p.published === false ? ["draft"] : [] }));

  const newsletters = d.newsletters
    .filter((n) => matches(words, n.title, n.subject))
    .map<Row>((n) => ({ key: n._id, href: `/admin/newsletters/${n._id}`, title: n.subject || n.title || "Newsletter", tags: n.status ? [n.status] : [] }));

  const subscribers = d.subscribers
    .filter((s) => matches(words, s.email))
    .map<Row>((s) => ({ key: s._id, href: `/admin/subscribers?q=${encodeURIComponent(s.email ?? "")}`, title: s.email ?? "", tags: s.unsubscribedAt ? ["unsubscribed"] : [] }));

  const faq = d.faq
    .filter((f) => matches(words, getText(f.question, "en"), getText(f.question, "no")))
    .map<Row>((f) => ({ key: f._id, href: `/admin/pages/faq/${f._id}`, title: getText(f.question, "en") || getText(f.question, "no") || "Question" }));

  const groups = [
    group("In the dashboard", places),
    group("Orders", orders, listSearch("/admin/orders")),
    group("Customers", customers, listSearch("/admin/customers")),
    group("Products", products, listSearch("/admin/products")),
    group("Categories", categoryRows),
    group("Discount codes", discounts),
    group("Journal", posts),
    group("Newsletters", newsletters),
    group("Subscribers", subscribers, listSearch("/admin/subscribers")),
    group("FAQ", faq),
  ].filter((g) => g.total > 0);
  const found = groups.reduce((n, g) => n + g.total, 0);

  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <Heading>Search</Heading>
        <Muted>
          {found === 0 ? <>Nothing matches “{q}”. Try fewer words, or another spelling.</> : <>{found === 1 ? "1 match" : `${found} matches`} for “{q}”.</>}
        </Muted>
      </div>
      {groups.map((g) => (
        <section key={g.title} className="flex flex-col gap-[12px]" aria-label={g.title}>
          <Subheading>
            {g.title} <span className="text-black/50">{g.total}</span>
          </Subheading>
          <div className="flex flex-col gap-[6px]">
            {g.rows.map((r) => (
              <ResultRow key={r.key} row={r} />
            ))}
          </div>
          {g.total > g.rows.length && (
            <p className="m-0 font-gotham text-[11px] text-black/50">
              {g.more ? (
                <Link href={g.more} className="underline underline-offset-4 hover:text-black">
                  See all {g.total} in {g.title}
                </Link>
              ) : (
                <>The best {g.rows.length} of {g.total}. Type more to narrow it.</>
              )}
            </p>
          )}
        </section>
      ))}
    </>
  );
}

function ResultRow({ row }: { row: Row }): ReactNode {
  return (
    <Link href={row.href} className="flex min-w-0 items-center gap-[12px] border-[0.25px] border-black/25 p-[12px] font-gotham text-paragraph text-black transition-colors hover:bg-[#fafbfc]">
      {row.image !== undefined && <span className="relative h-[44px] w-[34px] shrink-0 bg-[#f7f7f7]">{row.image && <Image src={row.image} alt="" fill sizes="34px" className="object-cover" />}</span>}
      <span className="min-w-0 flex-1 truncate">
        {row.title} {row.detail && <span className="text-black/50">{row.detail}</span>}
      </span>
      {row.tags?.map((t) => (
        <Tag key={t} tone="muted">
          {t}
        </Tag>
      ))}
      {row.right && <span className="shrink-0 text-black/50">{row.right}</span>}
    </Link>
  );
}
