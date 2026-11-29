import { PortableText, type PortableTextComponents } from "next-sanity";
import type { RichBlock } from "@/lib/rich-text";

/*
 * A formatted product description on the shop's pages (lib/rich-text.ts). The look is shared with
 * the dashboard's editor through the `.rich-text` styles in globals.css. Links to other sites open
 * in a new tab; links within the shop stay in it.
 */
const components: PortableTextComponents = {
  block: {
    normal: ({ children }) => <p>{children}</p>,
    h3: ({ children }) => <h3>{children}</h3>,
  },
  list: {
    bullet: ({ children }) => <ul>{children}</ul>,
    number: ({ children }) => <ol>{children}</ol>,
  },
  listItem: ({ children }) => <li>{children}</li>,
  marks: {
    strong: ({ children }) => <strong>{children}</strong>,
    em: ({ children }) => <em>{children}</em>,
    link: ({ children, value }) => {
      const href = typeof value?.href === "string" ? value.href : "";
      if (!href) return <>{children}</>;
      const away = /^https?:/i.test(href);
      return (
        <a href={href} {...(away ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {children}
        </a>
      );
    },
  },
  types: {
    divider: () => <hr />,
  },
  // Anything the shop has no way to show is left out rather than shown as a warning.
  unknownType: () => null,
  unknownMark: ({ children }) => <>{children}</>,
  unknownBlockStyle: ({ children }) => <p>{children}</p>,
  unknownList: ({ children }) => <ul>{children}</ul>,
  unknownListItem: ({ children }) => <li>{children}</li>,
};

export default function RichText({ value, className = "" }: { value: RichBlock[]; className?: string }) {
  return (
    <div className={`rich-text ${className}`}>
      <PortableText value={value} components={components} />
    </div>
  );
}
