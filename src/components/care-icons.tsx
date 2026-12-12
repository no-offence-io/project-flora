import { getT } from "@/lib/i18n-server";
import type { Key } from "@/lib/i18n";
import { isStandardCare, NO_SYMBOL, type CareIconId, type CareRow } from "@/lib/care";

/** Care-instruction glyphs from Figma, drawn with `currentColor` so they work on light and dark backgrounds. */

/** The four glyphs from Figma (filled outlines), the ones added for the care lines Ida can choose (drawn as lines of the same weight), and a dot for a line without a symbol. */
export type CareIconName = CareIconId;

type Filled = { viewBox: string; width: number; height: number; d: string; evenOdd: boolean };
/** Drawn with strokes: each entry of `lines` is one path. */
type Drawn = { viewBox: string; width: number; height: number; lines: string[]; dot?: boolean };

const TUB = "M1 3.2 L4.2 14 H22.8 L26 3.2";
const WATER = "M2 6.4 C4.8 4.9 7.4 7.9 10.4 6.4 S16 4.9 19 6.4 S23.2 7.2 25 6.3";

const DRAWN: Record<Exclude<CareIconName, "wash30" | "iron" | "noBleach" | "noTumble">, Drawn> = {
  // A tub with a hand in the water.
  handWash: { viewBox: "0 0 27 15", width: 27, height: 15, lines: [TUB, WATER, "M10.6 8.6 V3.4 M13 8.6 V1.4 M15.4 8.6 V2.6 M17.6 5.2 L16.6 8.6 M10.6 8.6 Q13.6 11.8 16.6 8.6"] },
  // A tub, crossed out.
  noWash: { viewBox: "0 0 27 15", width: 27, height: 15, lines: [TUB, WATER, "M3 0.8 L24 14.2 M24 0.8 L3 14.2"] },
  // A square with a line hung across its top: dry on a line.
  lineDry: { viewBox: "0 0 16 15", width: 16, height: 15, lines: ["M1.5 0.8 H14.5 V14.2 H1.5 Z", "M1.5 3.4 Q8 8.4 14.5 3.4"] },
  // An iron, crossed out.
  noIron: { viewBox: "0 0 20 15", width: 20, height: 15, lines: ["M1 12.8 H19 V8.2 C19 6.2 17.4 4.6 15.4 4.6 H6.6", "M1 12.8 C1 9.8 3.4 7.8 6.4 7.8 H19", "M2 1 L18 14.2 M18 1 L2 14.2"] },
  // A circle with a P: professional cleaning.
  dryClean: { viewBox: "0 0 16 15", width: 16, height: 15, lines: ["M8 0.9 A6.6 6.6 0 1 0 8 14.1 A6.6 6.6 0 1 0 8 0.9 Z", "M6.3 11 V4 H8.7 A2.1 2.1 0 0 1 8.7 8.2 H6.3"] },
  // A drop: a damp cloth, no more water than that.
  wipe: { viewBox: "0 0 16 15", width: 16, height: 15, lines: ["M8 1 C5.2 5.2 3.4 7.5 3.4 9.8 A4.6 4.6 0 0 0 12.6 9.8 C12.6 7.5 10.8 5.2 8 1 Z"] },
  dot: { viewBox: "0 0 7 15", width: 7, height: 15, lines: ["M3.5 5.9 A1.6 1.6 0 1 0 3.5 9.1 A1.6 1.6 0 1 0 3.5 5.9 Z"], dot: true },
};

const ICONS: Record<"wash30" | "iron" | "noBleach" | "noTumble", Filled> = {
  wash30: { viewBox: "0 0 26.9963 14.9996", width: 26.996, height: 15.000, evenOdd: false, d: "M0.047974 0.922009C-0.0904537 0.575302 0.080933 0.182803 0.430298 0.047609C0.779663 -0.0897656 1.17517 0.0803173 1.3114 0.427025L2.11121 2.43531C3.35486 1.36902 4.55237 0.751927 5.66858 0.490261C7.1759 0.137012 8.52722 0.422664 9.65222 1.1139C11.2474 2.09296 12.3615 2.58795 13.3986 2.60757C14.4247 2.62938 15.475 2.18455 16.9515 1.28834C18.2238 0.514247 19.8014 0.0868589 21.423 0.416122C22.6183 0.660343 23.8202 1.31015 24.9166 2.53125L25.6813 0.444469C25.8087 0.0955811 26.1976 -0.0854045 26.5492 0.0410674C26.9008 0.167539 27.0831 0.553496 26.9557 0.902384L21.9679 14.5047C21.8888 14.7903 21.6251 14.9996 21.3131 14.9996H6.11462C5.84436 14.9996 5.58728 14.8383 5.48181 14.5722L0.047974 0.922009ZM13.6644 8.748C13.6644 7.67735 13.8578 6.92724 14.2467 6.49985C14.6356 6.07247 15.2289 5.85877 16.0221 5.85877C16.4044 5.85877 16.7186 5.90675 16.9647 5.99833C17.2108 6.09209 17.4108 6.2142 17.5646 6.36248C17.7206 6.51294 17.8414 6.66994 17.9315 6.83566C18.0216 7.00138 18.0919 7.19327 18.1469 7.41351C18.2523 7.83435 18.3051 8.27264 18.3051 8.72838C18.3051 9.75105 18.1315 10.499 17.7821 10.9722C17.4349 11.4453 16.8329 11.683 15.9803 11.683C15.5035 11.683 15.1168 11.6067 14.8224 11.4562C14.528 11.3058 14.2863 11.0834 14.0973 10.7912C13.9611 10.584 13.8534 10.3006 13.7765 9.94076C13.704 9.58315 13.6644 9.18411 13.6644 8.748ZM15.2289 8.75236C15.2289 9.46976 15.2926 9.96039 15.42 10.2221C15.5475 10.4837 15.7343 10.6167 15.976 10.6167C16.1364 10.6167 16.2748 10.5622 16.3934 10.451C16.5121 10.3398 16.5978 10.1632 16.6527 9.92114C16.7076 9.6791 16.7362 9.30404 16.7362 8.79597C16.7362 8.04805 16.6725 7.54434 16.545 7.28703C16.4176 7.02973 16.2242 6.90108 15.9694 6.90108C15.7079 6.90108 15.5189 7.03191 15.4025 7.29576C15.286 7.55524 15.2289 8.0415 15.2289 8.75236ZM10.1686 7.58359L8.67664 7.31974C8.80188 6.84874 9.03699 6.48677 9.39075 6.23601C9.74231 5.98524 10.2411 5.85877 10.8849 5.85877C11.6254 5.85877 12.1593 5.99615 12.4911 6.26872C12.8207 6.54347 12.9855 6.88799 12.9855 7.3023C12.9855 7.54434 12.9174 7.76457 12.7855 7.963C12.6515 8.15925 12.4515 8.3337 12.1813 8.48197C12.401 8.53649 12.568 8.59972 12.6844 8.67168C12.8734 8.78725 13.0184 8.93989 13.1239 9.12742C13.2294 9.31712 13.2821 9.54172 13.2821 9.80121C13.2821 10.1283 13.1964 10.4445 13.0228 10.7454C12.8492 11.0463 12.601 11.2774 12.2758 11.441C11.9506 11.6045 11.5243 11.6852 10.9926 11.6852C10.4762 11.6852 10.0697 11.6241 9.77088 11.5042C9.47205 11.3843 9.22815 11.2077 9.03479 10.9743C8.84363 10.741 8.69421 10.4488 8.59094 10.0978L10.1708 9.88843C10.2323 10.2046 10.329 10.4248 10.4586 10.547C10.5883 10.6691 10.7531 10.7301 10.9552 10.7301C11.1661 10.7301 11.3419 10.6516 11.4825 10.499C11.6232 10.3463 11.6935 10.1414 11.6935 9.88407C11.6935 9.6224 11.6254 9.42179 11.4913 9.27569C11.3573 9.13178 11.1727 9.05982 10.942 9.05982C10.819 9.05982 10.6476 9.09035 10.4323 9.1514L10.5136 8.03278C10.5992 8.04586 10.6674 8.05241 10.7157 8.05241C10.92 8.05241 11.0892 7.98699 11.2255 7.85616C11.3617 7.72532 11.4298 7.57269 11.4298 7.39388C11.4298 7.22162 11.3793 7.08642 11.276 6.98394C11.1727 6.88145 11.0321 6.8313 10.8519 6.8313C10.6674 6.8313 10.5179 6.88581 10.4015 6.99702C10.2872 7.11259 10.2103 7.30666 10.1686 7.58359ZM2.64294 3.77199L6.57605 13.6499H20.8385L24.3959 3.95515C24.3278 3.91372 24.2662 3.86139 24.2135 3.79597C23.2401 2.5705 22.1832 1.94469 21.1527 1.73535C19.9047 1.48023 18.6698 1.82476 17.6591 2.43749C15.9606 3.46889 14.7059 3.97914 13.3722 3.95297C12.0494 3.92681 10.7465 3.36641 8.94031 2.25869C8.10974 1.74844 7.10559 1.5391 5.9762 1.80513C4.96326 2.04063 3.84265 2.65773 2.64294 3.77199Z" },
  iron: { viewBox: "0 0 20.0007 15", width: 20.001, height: 15.000, evenOdd: true, d: "M6.92546 9.17044C7.58138 9.17044 8.11198 9.70987 8.11198 10.3767C8.11198 11.0436 7.58138 11.583 6.92546 11.583C6.26953 11.583 5.73893 11.0436 5.73893 10.3767C5.73893 9.71153 6.26953 9.17044 6.92546 9.17044ZM5.1416 1.31054C4.78516 1.31054 4.49707 1.01765 4.49707 0.655268C4.49707 0.292885 4.78516 0 5.1416 0H17.0964C17.43 0 17.7051 0.258136 17.7376 0.589079L19.9919 14.2388C20.0505 14.5946 19.8128 14.9322 19.4629 14.9917C19.4271 14.9983 19.3929 15 19.3571 15H0.644531C0.288086 15 0 14.7071 0 14.3447C0 14.2819 0.00813802 14.2206 0.0260417 14.1627C0.340169 12.6536 0.784505 11.2819 1.39648 10.0888C2.02962 8.85769 2.84017 7.82019 3.86719 7.02261C6.01888 5.35301 7.72624 5.3679 10.0098 5.38941C10.1156 5.39106 10.2132 5.39106 10.7747 5.39106H17.2298L16.5527 1.31054H5.1416ZM18.597 13.6895L17.443 6.7016H10.7715L9.99674 6.69498C7.96712 6.67678 6.44857 6.66354 4.64518 8.06178C3.77116 8.74021 3.07943 9.63045 2.53255 10.6928C2.07845 11.5764 1.72363 12.5825 1.4502 13.6895H18.597ZM14.7624 9.17044C15.4183 9.17044 15.9489 9.70987 15.9489 10.3767C15.9489 11.0436 15.4183 11.583 14.7624 11.583C14.1064 11.583 13.5758 11.0436 13.5758 10.3767C13.5758 9.71153 14.1064 9.17044 14.7624 9.17044ZM10.8431 9.17044C11.499 9.17044 12.0296 9.70987 12.0296 10.3767C12.0296 11.0436 11.499 11.583 10.8431 11.583C10.1872 11.583 9.65658 11.0436 9.65658 10.3767C9.65658 9.71153 10.1888 9.17044 10.8431 9.17044Z" },
  noBleach: { viewBox: "0 0 15.0007 15.0004", width: 15.001, height: 15.000, evenOdd: false, d: "M7.9895 0.281163L10.5908 4.7247L13.9441 1.52187C14.1455 1.32958 14.4653 1.33693 14.657 1.54025C14.8486 1.74234 14.8413 2.06323 14.6387 2.25552L11.1145 5.62002L14.9304 12.1384C15.0732 12.3821 14.9915 12.6956 14.7485 12.8377C14.668 12.8855 14.5789 12.9075 14.491 12.9075V12.91H12.9834L14.2578 14.1274C14.4592 14.3197 14.4678 14.6406 14.2761 14.8427C14.0845 15.0448 13.7646 15.0534 13.5632 14.8611L11.5222 12.9112H3.48145L1.44043 14.8611C1.23901 15.0534 0.91919 15.046 0.727539 14.8427C0.535889 14.6406 0.543213 14.3197 0.74585 14.1274L2.02026 12.91H0.511475C0.229492 12.91 0 12.6797 0 12.3968C0 12.2902 0.032959 12.191 0.0878906 12.109L3.90869 5.64084L0.36377 2.2543C0.162354 2.06201 0.153809 1.74111 0.345459 1.53902C0.537109 1.33693 0.856934 1.32836 1.05835 1.52065L4.43726 4.74675L7.09351 0.251768C7.23633 0.00803467 7.55005 -0.0728014 7.79297 0.0717237C7.87964 0.123165 7.94678 0.196652 7.9895 0.281163ZM10.4468 11.8836L7.50122 9.07025L4.55566 11.8836H10.4468ZM6.77002 8.37212L4.66797 6.36592L1.40869 11.8836H3.09448L6.77002 8.37212ZM5.19531 5.47305L7.5 7.67522L9.83032 5.44855L7.53174 1.5182L5.19531 5.47305ZM8.23242 8.37212L11.9092 11.8836H13.5999L10.3564 6.34387L8.23242 8.37212Z" },
  noTumble: { viewBox: "0 0 15.9999 15.0004", width: 16.000, height: 15.000, evenOdd: false, d: "M1.21242 0.282257H14.7866C14.8296 0.282257 14.8713 0.290129 14.909 0.304561L15.0666 0.153682C15.2879 -0.0588603 15.6382 -0.0496764 15.8478 0.173362C16.0575 0.396401 16.0497 0.749327 15.8283 0.960557L15.1278 1.6323V13.7682L15.4103 14.0398C15.6317 14.2523 15.6408 14.604 15.4299 14.827C15.2189 15.05 14.87 15.0592 14.6486 14.8467L14.5145 14.7181H1.48586L1.35174 14.8467C1.13039 15.0592 0.780126 15.05 0.570491 14.827C0.359553 14.604 0.368668 14.251 0.590022 14.0398L0.872574 13.7695V1.63361L0.172053 0.960557C-0.0493012 0.748015 -0.0584158 0.396401 0.152522 0.173362C0.363459 -0.0496764 0.712418 -0.0588603 0.933772 0.153682L1.09132 0.304561C1.12908 0.290129 1.17075 0.282257 1.21242 0.282257ZM13.7984 14.0306L12.2202 12.5166C11.2684 13.33 10.0822 13.8732 8.77752 14.0293H13.7984V14.0306ZM11.0106 11.3568L8.00018 8.46909L4.98846 11.3581C5.81658 12.0154 6.86346 12.4077 7.99888 12.4077C9.1369 12.4077 10.1825 12.0154 11.0106 11.3568ZM7.19809 7.70026L4.02752 4.65906C3.46242 5.46069 3.12908 6.44075 3.12908 7.49952C3.12908 8.66326 3.53143 9.73122 4.202 10.5735L7.19809 7.70026ZM2.81919 3.49926L1.55487 2.28567V6.45911C1.72804 5.35835 2.17336 4.34681 2.81919 3.49926ZM1.78403 0.969741L3.56398 2.67664C4.54966 1.75562 5.81789 1.13768 7.22414 0.969741H1.78403ZM4.76711 3.82988L8.00018 6.93143L11.2333 3.82988C10.3739 3.05974 9.24106 2.59267 8.00018 2.59267C6.75929 2.59267 5.62648 3.05974 4.76711 3.82988ZM8.80226 7.70026L11.7971 10.5735C12.4689 9.73253 12.87 8.66326 12.87 7.50084C12.87 6.44206 12.5379 5.462 11.9715 4.66037L8.80226 7.70026ZM13.0002 11.7268L14.4455 13.1135V8.53993C14.2567 9.74172 13.7437 10.8359 13.0002 11.7268ZM1.55487 13.1135L3.00018 11.7268C2.25669 10.8346 1.74367 9.74172 1.55487 8.53993V13.1135ZM12.4364 2.67664L14.2163 0.969741H8.77622C10.1825 1.13768 11.4507 1.75562 12.4364 2.67664ZM14.4455 2.28698L13.1812 3.50057C13.827 4.34812 14.2723 5.35835 14.4455 6.46043V2.28698ZM3.78013 12.5179L2.202 14.0306H7.22153C5.91815 13.8745 4.73195 13.3313 3.78013 12.5179Z" },
};

export function CareIcon({ name, height = 15, className = "" }: { name: CareIconName; height?: number; className?: string }) {
  if (name in DRAWN) {
    const drawn = DRAWN[name as keyof typeof DRAWN];
    return (
      <svg viewBox={drawn.viewBox} width={(drawn.width / drawn.height) * height} height={height} fill={drawn.dot ? "currentColor" : "none"} stroke="currentColor" strokeWidth={drawn.dot ? 0 : 1} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${className}`}>
        {drawn.lines.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    );
  }
  const icon = ICONS[name as keyof typeof ICONS];
  const width = (icon.width / icon.height) * height;
  return (
    <svg
      viewBox={icon.viewBox}
      width={width}
      height={height}
      fill="none"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      <path d={icon.d} fill="currentColor" {...(icon.evenOdd ? { fillRule: "evenodd", clipRule: "evenodd" } : {})} />
    </svg>
  );
}

/** The four care instructions every piece carries; the words come from the dictionary, in the visitor's language. */
const CARE: { icon: CareIconName; key: Key }[] = [
  { icon: "wash30", key: "care.wash30" },
  { icon: "iron", key: "care.iron" },
  { icon: "noBleach", key: "care.noBleach" },
  { icon: "noTumble", key: "care.noTumble" },
];

/**
 * Row of care instructions. `layout="row"` is the single line from the sign-up banner and
 * desktop product page; `layout="grid"` is the two-column wrap from the mobile product page.
 *
 * A product brings its own (`care`): the lines Ida made for it in the dashboard, each a symbol and
 * a text, in her order. A line whose text she left alone says the symbol's standard words in the
 * visitor's language. With no lines, nothing is drawn. Up to four sit in one row on a wide screen
 * as before; more than that stay two to a row, where they have room.
 */
export async function CareInstructions({
  items,
  care,
  layout = "row",
  className = "",
}: {
  items?: { icon: CareIconName; label: string }[];
  /** A product's care lines (lib/care.ts), their texts in the visitor's language. */
  care?: readonly CareRow[];
  layout?: "row" | "grid" | "responsive";
  className?: string;
}) {
  const t = await getT();
  items ??= care ? care.map((row) => ({ icon: row.icon, label: row.text || (row.icon === NO_SYMBOL ? "" : t(`care.${row.icon}` as Key)) })).filter((item) => item.label) : CARE.map((c) => ({ icon: c.icon, label: t(c.key) }));
  if (items.length === 0) return null;
  const grid = layout === "grid";
  const responsive = layout === "responsive";
  // One row on a wide screen holds four; more wrap two to a row there too.
  const oneRow = items.length <= 4;
  // The row the shop began with is drawn exactly as it always was. A choice of Ida's can hold
  // longer lines and symbols of other widths: there the words may wrap on a phone too, and the
  // symbols share a column so the words line up.
  const chosen = Boolean(care) && !isStandardCare(care!);
  return (
    <ul
      data-care
      className={`flex font-gotham text-[8px] leading-normal whitespace-nowrap ${
        grid ? "flex-wrap gap-[8px]" : responsive ? `flex-wrap gap-[8px] ${oneRow ? "xl:flex-nowrap xl:justify-between" : ""}` : "items-center justify-between"
      } ${className}`}
    >
      {items.map((item, i) => (
        <li
          key={`${i}:${item.icon}:${item.label}`}
          className={`flex items-center ${grid ? "w-[calc(50%-4px)] gap-[12px]" : responsive ? `w-[calc(50%-4px)] min-w-0 gap-[12px] md:gap-[8px] ${oneRow ? "xl:w-auto" : ""}` : "gap-[8px]"}`}
        >
          {chosen ? (
            <span className="flex w-[27px] shrink-0 justify-center">
              <CareIcon name={item.icon} height={15} />
            </span>
          ) : (
            <CareIcon name={item.icon} height={15} />
          )}
          {/* Two to a row beside the gallery, a long instruction wraps inside its half. */}
          <span className={responsive ? (chosen ? `min-w-0 whitespace-normal ${oneRow ? "xl:whitespace-nowrap" : ""}` : "min-w-0 md:whitespace-normal xl:whitespace-nowrap") : undefined}>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
