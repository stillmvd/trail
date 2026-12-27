import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { GlassKind } from "@/lib/glass/settings";
import type { Term as TermValue } from "@/lib/duration";
import { Glass, Term, keepNumbers, type GlassPhoto } from "./Glass";

export function GlassCard({
  title,
  meta,
  term,
  accent,
  photo,
  color,
  icon,
  kind,
  ...rest
}: GlassPhoto & {
  title: string;
  meta: ReactNode;
  term?: TermValue;
  accent?: boolean;
  kind?: GlassKind;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "title" | "color">) {
  return (
    <button
      type="button"
      className="flex min-w-0 cursor-pointer rounded-4xl text-left text-app-text transition-[scale] duration-200 ease-[var(--rg-ease)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rg-text)] active:scale-[0.96]"
      {...rest}
    >
      <Glass shape="card" photo={photo} color={color} icon={icon} kind={kind}>
        <span className="relative flex flex-1 flex-col justify-between gap-3 px-5 pb-5 pt-4">
          <span className="flex min-w-0 flex-col gap-[3px]">
            <span className="line-clamp-2 text-lg font-bold leading-[1.22] tracking-[-0.01em] [overflow-wrap:anywhere] [text-wrap:pretty]">
              {keepNumbers(title)}
            </span>
            <span className="flex flex-wrap gap-x-3 text-sm font-medium leading-[1.4] text-app-text/80">{meta}</span>
          </span>
          {term && <Term term={term} accent={accent} className="text-[25px]" />}
        </span>
      </Glass>
    </button>
  );
}
