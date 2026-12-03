const NAME = "No Offence";
const HREF = "https://no-offence.io";

/** The footer's credit line, with the studio's name leading to its site. */
export default function FooterCredit({ text }: { text: string }) {
  const at = text.lastIndexOf(NAME);
  const link = (label: string) => (
    <a href={HREF} target="_blank" rel="noopener" className="transition-opacity hover:opacity-70">
      {label}
    </a>
  );
  // Words that no longer hold the name: the whole line is the link.
  if (at === -1) return link(text);
  return (
    <>
      {text.slice(0, at)}
      {link(NAME)}
      {text.slice(at + NAME.length)}
    </>
  );
}
