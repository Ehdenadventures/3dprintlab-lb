"use client";
import { createContext, useContext, useState } from "react";

/** Shares the chosen colour, filament type and size between the pickers, the price and the product photos. */
type Choice = {
  colour: string; setColour: (c: string) => void;
  material: string; setMaterial: (m: string) => void;
  size: string; setSize: (s: string) => void;
};
const Ctx = createContext<Choice | null>(null);

export function ColourProvider({ initial, initialMaterial = "", initialSize = "", children }: { initial: string; initialMaterial?: string; initialSize?: string; children: React.ReactNode }) {
  const [colour, setColour] = useState(initial);
  const [material, setMaterial] = useState(initialMaterial);
  const [size, setSize] = useState(initialSize);
  return <Ctx.Provider value={{ colour, setColour, material, setMaterial, size, setSize }}>{children}</Ctx.Provider>;
}

export const useColour = () => useContext(Ctx);
