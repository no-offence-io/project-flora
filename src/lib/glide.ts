/*
 * The link between the shop's smooth scrolling (components/smooth-scroll.tsx) and a change of page
 * (components/page-transition.tsx). A glide still under way when a link is pressed would carry on
 * into the next page and leave it part-way down; the page change asks for it to be ended here.
 * Kept apart from both so the dashboard, which has no smooth scrolling, does not load it.
 */
type End = (toTop: boolean) => void;
let end: End | null = null;

/** Called by the smooth scrolling while it is on the page. Returns how to take it away again. */
export function registerGlide(fn: End) {
  end = fn;
  return () => {
    if (end === fn) end = null;
  };
}

/** Ends any glide at once: at the top of the page, or wherever the page now is. */
export function endGlide(toTop: boolean) {
  end?.(toTop);
}
