/*
 * The dashboard's search: how a typed query matches a thing, and the places in the dashboard
 * itself that can be found by name ("shipping", "logo", "analytics"). Pure, unit-tested
 * (search.test.ts); the search page (admin/(app)/search) gathers the shop's own things and
 * runs them through `matches` and `rank`.
 */

/** Lowercase, no accents, Norwegian letters spelled out, so "Skjort" finds "Skjørt" and "cafe" finds "Café". */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The query's words, folded; every one of them must be found for a thing to match. */
export function wordsOf(query: string): string[] {
  return fold(query).split(" ").filter(Boolean);
}

/** Whether every word of the query appears somewhere in what is known about a thing. */
export function matches(words: string[], ...haystack: (string | null | undefined)[]): boolean {
  if (!words.length) return false;
  const text = fold(haystack.filter(Boolean).join(" "));
  return words.every((w) => text.includes(w));
}

/**
 * Best first: a title that is the query, then one that starts with it, then one with a word that
 * starts with it, then the rest in the order given.
 */
export function rank<T>(items: T[], query: string, titleOf: (item: T) => string): T[] {
  const q = fold(query);
  const score = (title: string) => {
    const t = fold(title);
    if (t === q) return 0;
    if (t.startsWith(q)) return 1;
    if (t.split(" ").some((w) => w.startsWith(q))) return 2;
    return 3;
  };
  return items
    .map((item, i) => ({ item, i, s: score(titleOf(item)) }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.item);
}

export type Place = { label: string; href: string; where: string; words?: string };

/** Places in the dashboard, found by their name or by what is set there. */
export const PLACES: Place[] = [
  { label: "Dashboard", href: "/admin", where: "Sell", words: "home start overview today sales" },
  { label: "Orders", href: "/admin/orders", where: "Sell", words: "sales bestillinger ordre ship send tracking" },
  { label: "New order", href: "/admin/orders/new", where: "Orders", words: "add manual pr gift sale outside" },
  { label: "Reports", href: "/admin/reports", where: "Sell", words: "figures accounts month year sold revenue rapport regnskap" },
  { label: "Customers", href: "/admin/customers", where: "Sell", words: "kunder people buyers" },
  { label: "Visits", href: "/admin/visits", where: "Sell", words: "analytics visitors traffic besøk google" },
  { label: "Payments", href: "/admin/payments", where: "Sell", words: "stripe vipps betalinger refund money" },
  { label: "Products", href: "/admin/products", where: "Sell", words: "produkter items clothes stock lager" },
  { label: "New product", href: "/admin/products/new", where: "Products", words: "add create" },
  { label: "Categories", href: "/admin/categories", where: "Sell", words: "kategorier sub-categories" },
  { label: "Discount codes", href: "/admin/discounts", where: "Sell", words: "rabatt koder coupon sale" },
  { label: "New discount code", href: "/admin/discounts/new", where: "Discount codes", words: "add create rabattkode" },
  { label: "Shipping", href: "/admin/shipping", where: "Sell", words: "frakt porto zones countries land every country except free shipping weight" },
  { label: "Newsletters", href: "/admin/newsletters", where: "Talk", words: "nyhetsbrev email mail send" },
  { label: "New newsletter", href: "/admin/newsletters/new", where: "Newsletters", words: "write add" },
  { label: "Automatic emails", href: "/admin/emails", where: "Talk", words: "order confirmation shipping email mail e-post epost text words subject wording template bekreftelse automated welcome sign-in" },
  { label: "Journal", href: "/admin/journal", where: "Talk", words: "blog posts innlegg" },
  { label: "New journal post", href: "/admin/journal/new", where: "Journal", words: "write add blog" },
  { label: "Subscribers", href: "/admin/subscribers", where: "Talk", words: "abonnenter newsletter sign-ups emails" },
  { label: "Pages", href: "/admin/pages", where: "Site", words: "sider" },
  { label: "Front page", href: "/admin/pages/front-page", where: "Pages", words: "forside home video values products section" },
  { label: "About", href: "/admin/pages/about", where: "Pages", words: "om oss about us" },
  { label: "Vintage page", href: "/admin/pages/vintage", where: "Pages", words: "vintage" },
  { label: "FAQ", href: "/admin/pages/faq", where: "Pages", words: "questions answers spørsmål" },
  { label: "Privacy policy", href: "/admin/pages/policies/privacy", where: "Pages", words: "personvern gdpr" },
  { label: "Refunds and exchange", href: "/admin/pages/policies/refunds-and-exchange", where: "Pages", words: "returns retur bytte angrerett" },
  { label: "Shipping policy", href: "/admin/pages/policies/shipping", where: "Pages", words: "frakt delivery levering" },
  { label: "Terms", href: "/admin/pages/policies/terms", where: "Pages", words: "vilkår conditions salgsbetingelser" },
  { label: "Media", href: "/admin/media", where: "Site", words: "photos videos bilder upload images" },
  { label: "Settings & brand", href: "/admin/settings", where: "Site", words: "innstillinger site name" },
  { label: "Maintenance mode", href: "/admin/maintenance", where: "Site", words: "coming soon kommer snart closed open publish hide shop status vedlikehold launch" },
  { label: "Announcement bar", href: "/admin/settings", where: "Settings", words: "banner top line message" },
  { label: "Google Analytics", href: "/admin/settings", where: "Settings", words: "measurement id property ga" },
  { label: "Logo, fonts and colours", href: "/admin/settings", where: "Settings · Brand", words: "brand logo font colour color heading paragraph background text size" },
  { label: "Sign-up banner", href: "/admin/settings", where: "Settings", words: "newsletter join the family" },
  { label: "Emails", href: "/admin/settings", where: "Settings", words: "sender address replies notifications e-post" },
  { label: "Footer", href: "/admin/settings", where: "Settings", words: "instagram contact email bunn" },
  { label: "Sizing and measurements", href: "/admin/settings", where: "Settings", words: "size guide measure mål størrelse" },
  { label: "Icon", href: "/admin/icon", where: "Site", words: "favicon tab home screen ikon" },
  { label: "Page transitions", href: "/admin/transitions", where: "Site", words: "animation fade loading" },
  { label: "Vintage card", href: "/admin/vintage-card", where: "Site", words: "3d card instagram export" },
  { label: "Notifications", href: "/admin/notifications", where: "System", words: "varsler alerts events warnings" },
  { label: "Setup", href: "/admin/setup", where: "System", words: "stripe vipps resend email keys connections test" },
];
