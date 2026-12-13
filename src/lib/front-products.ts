/*
 * How many products the front page shows, chosen in the dashboard (Pages → Front page → Products
 * section). The standard is one row that slides sideways: six products, then a slide that leads to
 * all of them. Ida can instead have two, three or four full rows, four products across on a
 * computer and a tablet; on a phone the same products sit in the sliding row, which is how a
 * phone shows a row of cards everywhere else in the shop.
 *
 * Nothing stored, or anything we do not know, is the standard, so the front page stays as it was
 * until she changes it.
 */
export const FRONT_ROW_CHOICES = [1, 2, 3, 4] as const;
export type FrontRows = (typeof FRONT_ROW_CHOICES)[number];

/** Products across in a full row. */
export const FRONT_ACROSS = 4;
/** Products in the standard sliding row. */
export const FRONT_SLIDING = 6;

/** The rows as stored or as the dashboard posted them; 1 is the sliding row. */
export function frontRows(value: unknown): FrontRows {
  const n = typeof value === "number" ? value : typeof value === "string" && /^\s*\d\s*$/.test(value) ? Number(value) : NaN;
  return (FRONT_ROW_CHOICES as readonly number[]).includes(n) ? (n as FrontRows) : 1;
}

/** How many products that is. */
export const frontCount = (rows: FrontRows): number => (rows === 1 ? FRONT_SLIDING : rows * FRONT_ACROSS);

/** What the dashboard calls each choice. */
export const frontRowsLabel = (rows: FrontRows): string =>
  rows === 1 ? `One sliding row, ${FRONT_SLIDING} products (standard)` : `${["", "", "Two", "Three", "Four"][rows]} rows, ${frontCount(rows)} products`;
