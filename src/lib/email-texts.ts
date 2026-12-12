/*
 * Every word in the emails the shop sends by itself, and what Ida has written in their place
 * (Automatic emails in the dashboard). The words here are the standard ones: a text she has not
 * changed is read from this file, so a new email or a corrected sentence reaches her shop without
 * her having to do anything, and a box she empties goes back to them.
 *
 * What she changes is words only. The parts made from the order (the list of pieces, the sums,
 * the address, the tracking number) and the look are built in notify.ts and cannot be broken from
 * a text box. In a text, {order} stands for the order number and {name} for the customer's first
 * name, in the emails that have one.
 */
export type Lang = "en" | "no";

export type EmailField = {
  key: string;
  label: string;
  /** One line, or paragraphs (a blank line starts a new one). */
  kind: "line" | "text";
  en: string;
  no: string;
  /** May be left empty, and is then left out of the email. Any other empty box means the standard words. */
  optional?: boolean;
  /** The small labels inside the automatic parts; shown apart, under the main texts. */
  small?: boolean;
  hint?: string;
};

export type EmailKind = {
  key: string;
  label: string;
  /** When it is sent, in a sentence. */
  when: string;
  /** What can be written in braces in this email's texts. */
  placeholders: readonly ("order" | "name")[];
  /** What the email builds by itself, named so the editor can say where it sits. */
  automatic?: string;
  fields: readonly EmailField[];
};

const line = (key: string, label: string, en: string, no: string, more: Partial<EmailField> = {}): EmailField => ({ key, label, kind: "line", en, no, ...more });
const text = (key: string, label: string, en: string, no: string, more: Partial<EmailField> = {}): EmailField => ({ key, label, kind: "text", en, no, ...more });
const small = (key: string, label: string, en: string, no: string): EmailField => ({ key, label, kind: "line", en, no, small: true });

const QUESTIONS = ["Questions? Reply to this email.", "Spørsmål? Svar på denne e-posten."] as const;

export const EMAILS: readonly EmailKind[] = [
  {
    key: "confirm",
    label: "Order confirmation",
    when: "Sent to the customer the moment a payment goes through.",
    placeholders: ["order", "name"],
    automatic: "The pieces bought, the sums and the delivery address",
    fields: [
      line("subject", "Subject", "Order {order} confirmed – Flöra", "Ordre {order} bekreftet – Flöra"),
      line("heading", "Heading", "Thank you", "Takk"),
      text("intro", "Text at the top", "Your order {order} is confirmed. We will let you know as soon as it has been sent.", "Ordren din {order} er bekreftet. Vi gir beskjed så snart den er sendt.", { optional: true, hint: "A good place to say how long a piece sewn to order takes." }),
      text("outro", "Text at the bottom", ...QUESTIONS, { optional: true }),
      small("yourOrder", "Above the pieces", "Your order", "Din ordre"),
      small("size", "Size", "Size", "Størrelse"),
      small("colour", "Colour", "Colour", "Farge"),
      small("subtotal", "Subtotal", "Subtotal", "Delsum"),
      small("discount", "Discount", "Discount", "Rabatt"),
      small("shipping", "Shipping", "Shipping", "Frakt"),
      small("free", "When shipping costs nothing", "Free", "Gratis"),
      small("vat", "VAT", "VAT 25% (included)", "Mva. 25 % (inkludert)"),
      small("total", "Total", "Total", "Totalt"),
      small("deliveryTo", "Above the address", "Delivery to", "Leveres til"),
    ],
  },
  {
    key: "shipped",
    label: "Shipping email",
    when: "Sent when you add a tracking number to an order and press send.",
    placeholders: ["order", "name"],
    automatic: "The tracking number, the carrier's name and the button to the carrier's tracking page",
    fields: [
      line("subject", "Subject", "Order {order} is on its way – Flöra", "Ordre {order} er på vei – Flöra"),
      line("heading", "Heading", "Your order is on its way", "Ordren din er på vei"),
      text("intro", "Text at the top", "Order {order} has been sent.", "Ordre {order} er sendt.", { optional: true }),
      text("outro", "Text at the bottom", ...QUESTIONS, { optional: true }),
      small("tracking", "Above the tracking number", "Tracking number", "Sporingsnummer"),
      small("sentWith", "Before the carrier's name", "Sent with", "Sendt med"),
      small("track", "Button", "Track your parcel", "Spor pakken"),
    ],
  },
  {
    key: "newsletterWelcome",
    label: "Welcome to the newsletter",
    when: "Sent when somebody signs up for the newsletter.",
    placeholders: [],
    fields: [
      line("subject", "Subject", "Welcome to Flöra", "Velkommen til Flöra"),
      line("heading", "Heading", "You're on the list", "Du står på listen"),
      text("intro", "Text", "Thank you for signing up. You will be the first to hear about new pieces and when they are available.", "Takk for at du meldte deg på. Du får beskjed først om nye plagg og når de er tilgjengelige.", { optional: true }),
      line("button", "Button", "Visit the shop", "Gå til butikken", { hint: "Leads to the shop." }),
    ],
  },
  {
    key: "accountWelcome",
    label: "Details saved",
    when: "Sent after an order where the customer ticked “Save my details for next time”.",
    placeholders: [],
    fields: [
      line("subject", "Subject", "Your Flöra account", "Flöra-kontoen din"),
      line("heading", "Heading", "Your details are saved", "Opplysningene dine er lagret"),
      text("intro", "Text", "We saved your address and measurements for next time. Sign in to see your orders and change your details.", "Vi har lagret adressen og målene dine til neste gang. Logg inn for å se ordrene dine og endre opplysningene.", { optional: true }),
      line("button", "Button", "Sign in", "Logg inn", { hint: "Signs the customer in." }),
    ],
  },
  {
    key: "signIn",
    label: "Sign-in link",
    when: "Sent when a customer asks to sign in to their account.",
    placeholders: [],
    fields: [
      line("subject", "Subject", "Your sign-in link – Flöra", "Innloggingslenken din – Flöra"),
      line("heading", "Heading", "Sign in", "Logg inn"),
      text(
        "intro",
        "Text",
        "Tap the button to sign in to your Flöra account. The link works once and for 30 minutes. If you didn't ask for it, ignore this email — nothing happens without the click.",
        "Trykk på knappen for å logge inn på Flöra-kontoen din. Lenken virker én gang og i 30 minutter. Ba du ikke om den, kan du se bort fra denne e-posten — ingenting skjer uten at du trykker.",
        { optional: true },
      ),
      line("button", "Button", "Sign in", "Logg inn", { hint: "Signs the customer in." }),
    ],
  },
  {
    key: "newsletter",
    label: "Newsletters, the fixed words",
    when: "The words around what you write in a newsletter: the same in every one.",
    placeholders: [],
    fields: [
      line("button", "A button you gave no words", "Shop the collection", "Se kolleksjonen"),
      line("shop", "Link to the shop, at the bottom", "Shop", "Butikk"),
      line("why", "Why they get it", "You get this because you signed up at", "Du får denne fordi du meldte deg på hos", { hint: "The shop's address follows by itself." }),
      line("unsubscribe", "Link to stop getting them", "Unsubscribe", "Meld deg av"),
    ],
  },
  {
    key: "all",
    label: "The line at the bottom",
    when: "The small line that ends every email except newsletters.",
    placeholders: [],
    fields: [line("footer", "Before the shop's address", "Flöra", "Flöra", { optional: true })],
  },
];

export const emailKind = (key: string | undefined | null): EmailKind | null => EMAILS.find((e) => e.key === key) ?? null;

/** What has been written in place of the standard words, by `${email}_${field}`. */
export type EmailTexts = Record<string, { en?: string; no?: string } | undefined>;

export const textId = (email: string, field: string) => `${email}_${field}`;

export const MOST = { line: 200, text: 3000 } as const;

const tidy = (value: unknown, kind: EmailField["kind"]) => {
  const s = String(value ?? "").replace(/\r\n?/g, "\n");
  return (kind === "line" ? s.replace(/\s+/g, " ") : s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n")).trim().slice(0, MOST[kind]);
};

/** The text to use: what was written, or the standard words. An optional text written empty stays empty. */
export function textOf(texts: EmailTexts | null | undefined, email: string, field: string, lang: Lang): string {
  const f = emailKind(email)?.fields.find((x) => x.key === field);
  if (!f) return "";
  const written = texts?.[textId(email, field)]?.[lang];
  if (typeof written !== "string") return f[lang];
  const value = tidy(written, f.kind);
  return value || f.optional ? value : f[lang];
}

/** `t("confirm", "heading")` for one language. */
export const reader = (texts: EmailTexts | null | undefined, lang: Lang) => (email: string, field: string) => textOf(texts, email, field, lang);

/**
 * Puts the order number and the name in. A brace word this email doesn't have is left as written,
 * so a typing slip shows in the preview. A name that is missing takes the space before it along:
 * "Hi {name}," becomes "Hi,".
 */
export function fill(text: string, values: Record<string, string | undefined>): string {
  return text.replace(/( ?)\{(\w+)\}/g, (all, space: string, word: string) => {
    if (!(word in values)) return all;
    const value = (values[word] ?? "").trim();
    return value ? space + value : "";
  });
}

export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";

/**
 * One email's boxes, read from the dashboard's form (`confirm_intro.en`), as what to keep and what
 * to forget. A box holding the standard words is forgotten, not kept: it then follows the standard
 * words if they are ever improved. An empty box is kept only where empty means "leave it out".
 * A box the form did not send is left as it was.
 */
export function readEmailForm(form: FormData, email: string): { set: Record<string, string>; unset: string[] } {
  const kind = emailKind(email);
  const set: Record<string, string> = {};
  const unset: string[] = [];
  for (const f of kind?.fields ?? []) {
    for (const lang of ["en", "no"] as const) {
      const raw = form.get(`${textId(email, f.key)}.${lang}`);
      if (raw === null) continue;
      const value = tidy(raw, f.kind);
      const path = `${textId(email, f.key)}.${lang}`;
      if (value === f[lang] || (!value && !f.optional)) unset.push(path);
      else set[path] = value;
    }
  }
  return { set, unset };
}

/** The same boxes as texts, for showing the email before anything is saved. */
export function textsFromForm(form: FormData, email: string, saved: EmailTexts = {}): EmailTexts {
  const { set, unset } = readEmailForm(form, email);
  const out: EmailTexts = { ...saved };
  const put = (path: string, value: string | undefined) => {
    const [id, lang] = path.split(".") as [string, Lang];
    out[id] = { ...out[id], [lang]: value };
  };
  for (const path of unset) put(path, undefined);
  for (const [path, value] of Object.entries(set)) put(path, value);
  return out;
}

/** Whether anything in this email differs from the standard words. */
export function isChanged(texts: EmailTexts | null | undefined, email: string): boolean {
  const kind = emailKind(email);
  return (kind?.fields ?? []).some((f) => (["en", "no"] as const).some((lang) => textOf(texts, email, f.key, lang) !== f[lang]));
}
