import { describe, expect, it } from "vitest";
import { reasonFor, redirectOf, verdictOf, weightOf } from "./form-outcome";

const base = "https://www.prosjectflora.com/admin/products/abc";
const redirect = (address: string, type = "replace") => Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${type};${address};307;` });

describe("redirectOf", () => {
  it("reads where the server is sending the page", () => {
    expect(redirectOf(redirect("/admin/products/abc?saved=1"), base)?.href).toBe("https://www.prosjectflora.com/admin/products/abc?saved=1");
    expect(redirectOf(redirect("/admin/products", "push"), base)?.pathname).toBe("/admin/products");
  });

  it("keeps an address that has semicolons in it whole", () => {
    const to = redirectOf(redirect("/admin/settings?error=" + encodeURIComponent("Two things; both wrong")), base);
    expect(to?.searchParams.get("error")).toBe("Two things; both wrong");
    expect(redirectOf(redirect("/admin/x?error=a;b;c"), base)?.search).toBe("?error=a;b;c");
  });

  it("says no for anything that is not a redirect", () => {
    expect(redirectOf(new Error("An unexpected response was received from the server."), base)).toBeNull();
    expect(redirectOf(Object.assign(new Error("boom"), { digest: "2874912" }), base)).toBeNull();
    expect(redirectOf(null, base)).toBeNull();
    expect(redirectOf("NEXT_REDIRECT", base)).toBeNull();
  });
});

describe("verdictOf", () => {
  it("passes on what the server asks to be put right", () => {
    expect(verdictOf(new URL("?error=" + encodeURIComponent("A price is needed, in kroner, e.g. 890."), base))).toEqual({ kind: "error", text: "Not saved: A price is needed, in kroner, e.g. 890." });
  });
  it("says saved when the server says so", () => {
    expect(verdictOf(new URL("?saved=1", base))).toEqual({ kind: "ok", text: "Saved." });
    expect(verdictOf(new URL("?sent=1", base))?.kind).toBe("ok");
  });
  it("says nothing about a plain move to another page", () => {
    expect(verdictOf(new URL("/admin/products", base))).toBeNull();
  });
});

describe("reasonFor", () => {
  it("names the cause in plain words", () => {
    expect(reasonFor(new Error("anything"), false)).toBe("There is no internet connection right now.");
    expect(reasonFor(new TypeError("Failed to fetch"))).toBe("The connection dropped on the way.");
    expect(reasonFor(new TypeError("Load failed"))).toBe("The connection dropped on the way.");
    expect(reasonFor(new Error("An unexpected response was received from the server."))).toBe("The server could not take it in.");
    expect(reasonFor(new Error("Body exceeded 1 MB limit"))).toBe("There was too much to send in one go.");
    expect(reasonFor(new Error("something odd"))).toBe("Something went wrong on the server.");
    expect(reasonFor("a string, not an error")).toBe("Something went wrong on the server.");
  });
});

describe("weightOf", () => {
  it("counts text and files together", () => {
    const data = new FormData();
    data.set("name", "abcd");
    data.set("photo", new Blob([new Uint8Array(1000)]), "p.jpg");
    expect(weightOf(data.values())).toBe(8 + 1000);
    expect(weightOf(new FormData().values())).toBe(0);
  });
});
