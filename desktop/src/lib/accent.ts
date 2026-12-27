import { onColorFor } from "./colors";

export type EventAccent = {
  fill: string;
  onFill: string;
};

export const MAIN_ACCENT: EventAccent = { fill: "var(--rg-amber)", onFill: "var(--ds-on-accent)" };
export const PLAIN_ACCENT: EventAccent = { fill: "var(--rg-text)", onFill: "var(--rg-bg)" };

export function eventAccent(event: { significance: number; category_color: string | null }): EventAccent {
  if (event.significance === 3) return MAIN_ACCENT;
  const c = event.category_color;
  return c ? { fill: c, onFill: onColorFor(c) } : PLAIN_ACCENT;
}

export const beadHalo = (color: string, spread = 5) =>
  `0 0 0 ${spread}px color-mix(in srgb, ${color} 20%, transparent), 0 0 0 ${spread + 1}px color-mix(in srgb, ${color} 34%, transparent)`;
