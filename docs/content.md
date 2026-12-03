# Content, the dashboard and the gate

How the shop's content is stored and edited, and the parts around it.

- [The content model](#the-content-model)
- [How the storefront reads it](#how-the-storefront-reads-it)
- [Languages](#languages)
- [The dashboard](#the-dashboard)
- [Email and newsletters](#email-and-newsletters)
- [Brand](#brand)
- [The coming-soon gate](#the-coming-soon-gate)
- [Scripts](#scripts)

## The content model

Everything lives in one Sanity dataset. The schema is in `studio/schemaTypes/`.

| Kind | Documents |
| --- | --- |
| Catalogue | `product` |
| Pages | `homePage`, `aboutPage`, `vintagePage`, `policyPage`, `faqItem`, `post` (the journal) |
| Settings | `siteSettings`: shipping, sizing, brand, shop status, analytics. `emailSettings` (private): who emails come from and who is told about orders and errors. `emailTexts` (private): the words of the automatic emails where the owner has changed them |
| Trade | `order`, `customer`, `discount`, `vippsPayment` |
| Audience | `subscriber`, `newsletter` |
| Housekeeping | `notification`, `rateLimit` |

- **Private documents have a dot in their id.** Sanity hands a document to an anonymous reader only
  when its id has no dot, so orders, customers, subscribers, discount codes, Vipps payments,
  newsletters and notifications get ids like `order.<payment>` from `src/lib/doc-ids.ts`. They need
  the server's token whatever the dataset's visibility is. Create them through the shop or the
  dashboard, not by hand in the Studio, which would give them a public id.
- **Orders are written by the payment code only** (`src/lib/record-order.ts`), never by hand. The
  money fields are read-only everywhere; fulfilment status, tracking and notes can be edited.
- **`SANITY_TOKEN` is server-only.** `src/sanity/lib/write.ts` is guarded by `server-only`, and the
  browser is never given a token.
- **Types** are generated from the schema: `cd studio && npm run typegen` rewrites
  `src/sanity/sanity.types.ts`.

## How the storefront reads it

`src/lib/catalog.ts` holds every storefront query, projected straight into the shapes the components
take (`src/lib/catalog-types.ts`). Pages read through `sanityFetch`; checkout pricing
(`src/lib/orders.ts`) reads products and shipping rules from the API directly, so an edit is what
the next checkout charges.

Edits reach the site without anyone having it open. Every storefront read is tagged
`sanity-content`; a Sanity webhook posts to `/api/revalidate` with the `x-revalidate-secret` header
on any publish, which drops the tag. `REVALIDATE_SECRET` must match on the host and in the webhook.

## Languages

Every text field is stored as `[{_key: "en"}, {_key: "no"}]`. Queries take `$lang` and fall back to
English per field:

```groq
coalesce(field[_key == $lang][0].value, field[_key == "en"][0].value)
```

A half-translated site therefore shows English where Norwegian is missing rather than a gap.

One language at a time, all the way through. Everything a visitor reads follows the language chosen:
the pages and products from Sanity, the interface from the dictionary, and what the checkout says
back when it refuses something (`src/lib/cart-lines.ts`, `src/lib/discounts.ts` take the
translator). The one exception is by design: product names are English in both languages. The
dashboard warns under Notifications when a visible product has text in English only
(`src/lib/admin/translations.ts`), since that is how a Norwegian page ends up half in English.

The language switch sets a cookie through a server action, so it works without JavaScript. The
interface texts (navigation, cart, checkout) come from one dictionary, `src/lib/i18n.ts`:
server components call `await getT()`, client components call `useT()`. Add a string by adding a key
to both languages; TypeScript refuses unknown keys. The dashboard stays in English.

## The dashboard

`/admin` is the owner's side of the shop, in the site's own design. Sign-in is Google through
Auth.js, and only the addresses in `ADMIN_EMAILS` get in. Every page, every server action and every
route handler checks the session itself, and re-checks the allowlist on each request, so removing an
address locks that person out at once.

- **Periods and filters are addresses.** Every page that counts or lists something (the dashboard
  home, Reports, Visits, Orders, Customers, Payments, Subscribers) has the same picker
  (`src/components/admin/range-picker.tsx`): a period, and the page's own choices under it, such as
  which sales (this shop, the other sales in the Stripe account, added by hand) or which status. All
  of it is plain links and GET forms, so a view can be bookmarked or shared, and choosing one thing
  keeps the others. Long lists open with twenty rows and a "Show more" that adds twenty in place
  (`show-more.tsx`).
- **A save cannot crash, and cannot be too big.** Files never travel with a form. A photo or video is
  uploaded on its own the moment it is chosen (`/admin/upload`, `src/lib/admin/upload-client.ts`):
  a photo too big for one request is made lighter in the browser first (JPG, or PNG/WebP when it has
  see-through parts), and what still does not fit, a video mostly, goes up in pieces and is joined on
  the server. The form only carries the id it got back. Forms that save are `SafeForm`s
  (`src/components/admin/safe-form.tsx`): they send the same fields to the same server action, wait
  for uploads still on their way, and stay on screen whatever comes back, with a sentence at the top
  of the screen and everything typed still in place. `src/app/admin/error.tsx` is the last resort.
  A product's new photos can be used by its colours at once, and added from inside a colour.
- **Media** lists every photo and video with a preview, its size and where it is used. Files can be
  uploaded there or straight from the field that needs them, and deleted only once nothing
  references them. `src/lib/admin/media.ts` turns form fields into Sanity asset references.
- **Categories are the owner's.** They are kept on the settings document (`src/lib/categories.ts`):
  each has an id that never changes and a name in each language, and a product stores the ids, so a
  rename reaches every product at once. A product can be in several. A category can sit under a main
  one, one level deep ("Bags" under "+"); a product in it is found under the main one too, in the
  shop's filter, its search and the dashboard's product list. The Categories page adds, renames,
  groups and removes them (one with products in it cannot be removed); the product editor can add one
  on the spot. Everywhere they are listed A to Z, the ones under a main category A to Z beneath it,
  and a name of signs ("+") after the rest; the Norwegian shop sorts by the Norwegian names. The shop
  leaves out any that has no products.
  A product's search words (`tags`) are never shown; the shop's search looks through them.
- **The product editor stays short.** Photos are a gallery of small tiles (tap one for its Edit view,
  arrows to reorder, the first is the thumbnail), and each colour folds to one line until opened.
  A product is written once: the Norwegian boxes stay hidden unless "Write Norwegian versions too"
  is ticked, and a Norwegian text from before is dropped when the English it translated is changed
  (`withoutStaleNorwegian`), so the Norwegian shop never shows an outdated one.
- **Descriptions have formatting.** The editor (TipTap, `rich-text-editor.tsx`) offers bold,
  italic, a small heading, bullet and numbered lists, links and a dividing line, and nothing that
  would let a description step outside the brand's type. Text pasted from elsewhere keeps those and
  loses the rest. It is stored as Portable Text in `descriptionRich`, and the plain `description` is
  made from it on every save (`src/lib/rich-text.ts`, pure and unit-tested): search, the summary for
  Google and the translation warnings read the plain text. The shop shows the formatted version only
  while it says what the plain text says, so a description changed in the Studio, or a Norwegian
  translation added as plain text, is shown as it now reads. Links are limited to the web, email and
  the shop's own pages. How a piece is sold is two boxes to tick, standard sizes and tailored.
  A colour can have its own price, and a product its packed weight for shipping. Tailored is set
  as the price made to measure (kept as what it adds, so a colour with its own price costs the same
  amount more). Sizes are a list: several typed at once ("XS, S, M") become a row each, and letter
  sizes are written in capitals. The details list adds, moves and removes rows. After every save the
  form starts afresh from what was saved, so a row just added is never saved twice. Each photo has an
  X to remove it without opening it. On the products list each row has Show or Hide, Duplicate (a
  hidden copy with its own web address, opened for editing) and Delete (asks first). A product that
  has been bought can be deleted: order lines point at their product loosely (`_weak`), and Delete
  loosens the firm pointers of orders recorded before 2026-12-01 in the same step; the order keeps
  its own name, price and photo for the line. A size can have its own price; a product can be marked
  digital (no weight, no shipping). Details values grow to show all of a long text.
- **Shipping** has its own page: zones of countries or single US states, each with one price or
  rows by weight, and everywhere else. It saves only the shipping fields, so it can never touch the shop's open switch.
  The checkout offers every country (`shipsEverywhere`, minus `shipsExcept`) or only a list (`shipsTo`);
  country names are matched however they are written ("UK", "United Kingdom", "Norge": `src/lib/countries.ts`),
  and the payment routes refuse a country the checkout does not offer.
  It lists the products that have no weight yet, and so does Notifications.
- **Products** can be sized three ways (`sizing` on the product): by the customer's measurements in
  centimetres, by a fixed list of sizes with stock per size, or not at all. Colours are sets of the
  product's own photos.
- **Policy pages** are plain paragraphs in the editor; a paragraph written as "Heading — text"
  becomes a collapsible section on the page.
- **Payments** shows the Stripe balance and the latest payments, refunds in full with confirmation,
  and can import the sales made in the same Stripe account before this shop existed
  (`src/lib/admin/stripe-import.ts`). Imported sales become completed orders marked "from Stripe", kept up to date by the sweep:
  no email, no stock, one per charge so importing twice adds nothing, and removable again.
- **Setup** lists every outside service as connected or to-do, with the exact steps.
- **Notifications** (`src/lib/notices.ts`) combines live health checks with events the site writes
  itself (webhooks, emails, sends), and emails the owner about errors.

A Sanity Studio (`studio/`) sits beside the dashboard for direct access to the documents.

## Email and newsletters

Email goes through Resend's HTTP API (`src/lib/notify.ts`, no SDK): order confirmation, shipping
notification with a tracking link, sign-in links, the newsletter welcome, and a test set from the
Setup page. Templates are bilingual and follow the customer's language at the time of ordering.
Without `RESEND_API_KEY` nothing is sent, and the dashboard says so where it matters.

What these emails say is the owner's to write, under Automatic emails in the dashboard: subject,
heading, the texts before and after the automatic part, button words and every small label, in both
languages, next to a preview made by the code that sends the real one, with a test to her own
address. The standard words live in `src/lib/email-texts.ts`; only what differs from them is stored
(`emailTexts`, a private document), so a box left alone follows the standard words and an emptied
one returns to them. `{order}` and `{name}` are filled in where an email has them. Everything
written is escaped: the order table, the sums, the tracking button and the look cannot be changed
from a text box.

Newsletters are built from blocks (`src/lib/newsletter-blocks.ts`) in a drag-and-drop editor with a
live preview. The server renders them (unit-tested) and sends to every subscriber in their language,
each with a personal unsubscribe link. Product GIFs (`src/lib/admin/gif.ts`) are made from a
product's photos for use in a newsletter.

Sign-ups are `subscriber` documents with ids derived from the address, so signing up twice is a
no-op; a honeypot field drops bots.

## Brand

Settings, then Brand, can replace the logo, choose heading and body typefaces, and set type sizes
and colours. `src/lib/brand.ts` turns that into CSS variables on `<html>`; only what is set is
overridden, so an empty brand changes nothing.

The two built-in typefaces are licensed and are not in the repository. `scripts/fonts.mjs` puts them
in place before `dev` and `build`: the shop's own builds fetch them with the server token, and any
other build gets open-licensed stand-ins. A production build refuses to fall back to stand-ins.

## The coming-soon gate

`src/proxy.ts` holds the whole site behind a "coming soon" page while the shop is closed. (Next.js 16
renamed `middleware.ts` to `proxy.ts`.)

- The switch is in the dashboard under Maintenance mode (always shown at the foot of the sidebar):
  "Turn on maintenance mode" hides the shop, "Publish the site" opens it again. The same page sets
  the title and text the page shows (`comingSoonTitle`, `comingSoonText`; empty means the standard
  words). Until the switch has been used, the `COMING_SOON` environment variable decides.
- To see the real site while it is closed, open any address with `?preview=<PREVIEW_TOKEN>`. The
  token is swapped for a cookie and dropped from the address bar, so a preview link can be shared
  without the token ending up in someone's history or a screenshot.
- Every address keeps its own URL and simply renders the placeholder (a rewrite, not a redirect), so
  the site's structure isn't advertised. `robots.txt` disallows everything while the gate is on.
- Never gated: the payment webhooks, sign-in, `/admin`, revalidation, and `/.well-known/`, which
  Apple fetches to verify the domain for Apple Pay.

## Scripts

| Script | What it does |
| --- | --- |
| `scripts/fonts.mjs` | Puts the typefaces in place. Runs before `dev` and `build`. |
| `scripts/migrate-content.mjs` | The record of the original content import into Sanity. Re-runnable: it upserts by slug or fixed id. |
| `scripts/translate-no.mjs` | Writes the Norwegian translation next to the English, replacing only the `no` entries. |
| `scripts/vipps-webhook.mjs` | Registers, lists and removes Vipps webhooks. |
| `scripts/private-ids.mjs` | Moves private documents from the old public ids to private ones. Dry run by default. |
