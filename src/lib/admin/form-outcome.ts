/*
 * What came back from a save, read by the dashboard's SafeForm. Pure, so it is tested on its own:
 * these few lines decide whether a person sees "Saved", a sentence about what to put right, or a
 * plain account of what went wrong, and never an error screen.
 */

/**
 * Next reports a redirect from a server action by rejecting with an error whose digest says where
 * to: `NEXT_REDIRECT;<push|replace>;<address>;<status>;`. The address may itself contain semicolons.
 * Returns the address (against `base`), or null when the error is not a redirect at all.
 */
export function redirectOf(err: unknown, base: string): URL | null {
  const digest = (err as { digest?: unknown } | null)?.digest;
  if (typeof digest !== "string" || !digest.startsWith("NEXT_REDIRECT;")) return null;
  const address = digest.split(";").slice(2, -2).join(";");
  try {
    return new URL(address, base);
  } catch {
    return new URL(base);
  }
}

/** What the server had to say after a save, carried in the address it sent the page to. */
export function verdictOf(to: URL): { kind: "error" | "ok"; text: string } | null {
  const problem = to.searchParams.get("error");
  if (problem) return { kind: "error", text: `Not saved: ${problem}` };
  if (["saved", "sent", "refunded"].some((k) => to.searchParams.has(k))) return { kind: "ok", text: "Saved." };
  return null;
}

/** Why a save did not go through, in words for the person who pressed the button. */
export function reasonFor(err: unknown, online = true): string {
  if (!online) return "There is no internet connection right now.";
  const message = err instanceof Error ? err.message : String(err);
  if (/failed to fetch|networkerror|load failed|network request failed|err_internet|err_network/i.test(message)) return "The connection dropped on the way.";
  if (/body exceeded|too large|413/i.test(message)) return "There was too much to send in one go.";
  if (/unexpected response/i.test(message)) return "The server could not take it in.";
  return "Something went wrong on the server.";
}

/** How much a form would send, counted the way the hosting counts it (text is two bytes a character at worst). */
export function weightOf(data: Iterable<FormDataEntryValue>): number {
  let bytes = 0;
  for (const value of data) bytes += typeof value === "string" ? value.length * 2 : value.size;
  return bytes;
}
