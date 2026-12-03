import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { EMAILS, fill, firstName, isChanged, readEmailForm, textOf, textsFromForm } from "./email-texts";
import { orderConfirmationEmail, sampleEmail, shippingEmail } from "./notify";

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

describe("the words of the automatic emails", () => {
  it("says the standard words until something is written, per language", () => {
    expect(textOf({}, "confirm", "heading", "en")).toBe("Thank you");
    expect(textOf({}, "confirm", "heading", "no")).toBe("Takk");
    const texts = { confirm_heading: { en: "Tusen takk, wait, thank you!" } };
    expect(textOf(texts, "confirm", "heading", "en")).toBe("Tusen takk, wait, thank you!");
    expect(textOf(texts, "confirm", "heading", "no")).toBe("Takk");
  });

  it("an empty box means the standard words, except where empty means leave it out", () => {
    expect(textOf({ confirm_heading: { en: "  " } }, "confirm", "heading", "en")).toBe("Thank you");
    expect(textOf({ confirm_outro: { en: "" } }, "confirm", "outro", "en")).toBe("");
  });

  it("puts the order number and first name in, and leaves an unknown word as written", () => {
    expect(fill("Hi {name}, order {order} is in. {nmae}", { order: "FL-1", name: "Kari" })).toBe("Hi Kari, order FL-1 is in. {nmae}");
    expect(fill("Hi {name}, thanks", { name: "" })).toBe("Hi, thanks");
    expect(firstName("  Kari Anne Nordmann ")).toBe("Kari");
    expect(firstName(undefined)).toBe("");
  });

  it("keeps only what differs from the standard words", () => {
    const change = readEmailForm(
      form({ "confirm_heading.en": "Thank you", "confirm_heading.no": "Tusen takk", "confirm_intro.en": "", "confirm_subject.en": "", "confirm_intro.no": "Line one\r\nline two\r\n\r\n\r\n\r\nNext" }),
      "confirm",
    );
    expect(change.set).toEqual({ "confirm_heading.no": "Tusen takk", "confirm_intro.en": "", "confirm_intro.no": "Line one\nline two\n\nNext" });
    expect(change.unset.sort()).toEqual(["confirm_heading.en", "confirm_subject.en"]);
  });

  it("a box the form did not send is left as it was", () => {
    const texts = textsFromForm(form({ "shipped_heading.en": "Off it goes" }), "shipped", { shipped_intro: { no: "Sendt!" }, shipped_heading: { en: "Old", no: "Gammel" } });
    expect(texts.shipped_heading).toEqual({ en: "Off it goes", no: "Gammel" });
    expect(texts.shipped_intro).toEqual({ no: "Sendt!" });
    expect(isChanged(texts, "shipped")).toBe(true);
    expect(isChanged({}, "shipped")).toBe(false);
  });

  it("every email has a text in both languages for every field", () => {
    for (const e of EMAILS) for (const f of e.fields) expect(Boolean(f.en && f.no), `${e.key}.${f.key}`).toBe(true);
  });
});

describe("the emails themselves", () => {
  const order = {
    orderNumber: "FL-TEST0001",
    language: "en" as const,
    customer: { name: "Kari Nordmann", email: "kari@example.com", address: "Storgata 1, 0155 Oslo" },
    lines: [{ name: "Miss Flow top", quantity: 1, unitPriceOre: 129000, size: "M", measurements: [] }],
    totals: { subtotalOre: 129000, discountOre: 0, shippingOre: 12900, vatIncludedOre: 28380, totalOre: 141900 },
  };

  it("say exactly what they said before anything is written", () => {
    const mail = orderConfirmationEmail(order);
    expect(mail.subject).toBe("Order FL-TEST0001 confirmed – Flöra");
    expect(mail.html).toContain(">Thank you</h1>");
    expect(mail.html).toContain("Your order FL-TEST0001 is confirmed. We will let you know as soon as it has been sent.");
    expect(mail.html).toContain("Questions? Reply to this email.");
    expect(mail.html).toContain("Size: M");
    expect(mail.html).toContain("Flöra · <a href=");
    const no = shippingEmail({ orderNumber: "FL-1", language: "no", trackingNumber: "123", trackingUrl: "https://sporing.posten.no/sporing/123" });
    expect(no.subject).toBe("Ordre FL-1 er på vei – Flöra");
    expect(no.html).toContain("Ordre FL-1 er sendt.");
    expect(no.html).toContain("Spor pakken");
  });

  it("say what was written instead, with the name and number in, and paragraphs kept", () => {
    const mail = orderConfirmationEmail(order, {
      confirm_subject: { en: "Thank you {name}\n – {order}" },
      confirm_intro: { en: "Hi {name}!\n\nYour piece is sewn to order.\nIt takes about three weeks." },
      confirm_outro: { en: "" },
      confirm_size: { en: "Your size" },
      all_footer: { en: "" },
    });
    expect(mail.subject).toBe("Thank you Kari – FL-TEST0001");
    expect(mail.html).toContain("Hi Kari!</p>");
    expect(mail.html).toContain("Your piece is sewn to order.<br>It takes about three weeks.</p>");
    expect(mail.html).not.toContain("Questions? Reply to this email.");
    expect(mail.html).toContain("Your size: M");
    expect(mail.html).not.toContain("Flöra · <a href=");
  });

  it("never let what was written become markup", () => {
    const mail = orderConfirmationEmail(order, { confirm_intro: { en: '<script>alert(1)</script> <a href="x">y</a>' }, confirm_heading: { en: "<b>Hi</b>" }, confirm_total: { en: "<i>Total</i>" } });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain('<a href="x">');
    expect(mail.html).toContain("&lt;b&gt;Hi&lt;/b&gt;");
    expect(mail.html).toContain("&lt;i&gt;Total&lt;/i&gt;");
  });

  it("can be shown for every kind in both languages", () => {
    for (const e of EMAILS)
      for (const lang of ["en", "no"] as const) {
        const mail = sampleEmail(e.key, lang, {});
        expect(mail?.html, e.key).toContain("<!doctype html>");
        expect(mail?.subject, e.key).toBeTruthy();
      }
    expect(sampleEmail("nothing", "en")).toBeNull();
    expect(sampleEmail("newsletter", "no", { newsletter_unsubscribe: { no: "Stopp" } })?.html).toContain(">Stopp</a>");
  });
});
