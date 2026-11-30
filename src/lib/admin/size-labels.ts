/*
 * Size names as the owner types them. Several at once ("xxs, xs, s, m, l") become one size each;
 * letter sizes are written in capitals (xs → XS) the way the shop shows them; numbers and anything
 * else stay as typed. "Tailored" is not a size: it is the tick above the sizes, so it is left out.
 * Pure, so it is unit-tested (size-labels.test.ts) and used both in the form and in the save action.
 */

/** What a size name may hold; the checkout matches sizes by it. */
export const SIZE_LABEL = /^[A-Za-z0-9 ./-]{1,20}$/;

/** XXS, XS, S, M, L, XL, XXL, 2XL, 3XL… */
const LETTER_SIZE = /^(\d?x{0,4}[sl]|m)$/i;

export function tidySize(raw: string): string {
  const label = raw.trim().replace(/\s+/g, " ");
  return LETTER_SIZE.test(label) ? label.toUpperCase() : label;
}

/** Whether a name is the Tailored option typed as a size. */
export const isTailoredWord = (label: string) => /^(tailored|tailor[- ]?made|made[- ]to[- ]measure|skreddersydd)$/i.test(label.trim());

/** One or more sizes from what was typed in one box: split on commas, semicolons and line breaks; empty parts dropped. */
export function splitSizes(raw: string): string[] {
  return raw
    .split(/[,;\n]/)
    .map(tidySize)
    .filter(Boolean);
}
