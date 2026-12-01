"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

/*
 * The colour and the size chosen on a product page, shared by the parts that care: the options,
 * where they are picked; the gallery, which then shows that colour's photos; and the price, since a
 * colour or a size can cost something else than the piece. Outside a provider there is simply no
 * shared choice, and the gallery shows every photo.
 */
type Choice = { colour: string | null; setColour: (id: string | null) => void; size: string | null; setSize: (size: string | null) => void };
const ColourChoice = createContext<Choice | null>(null);

/** The "size" picked when the customer chooses Tailored instead of a standard size. */
export const TAILORED = "\u0000tailored";

export function ProductColourProvider({ children }: { children: ReactNode }) {
  const [colour, setColour] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  return <ColourChoice.Provider value={{ colour, setColour, size, setSize }}>{children}</ColourChoice.Provider>;
}

export const useColourChoice = () => useContext(ColourChoice);
