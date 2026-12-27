import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { GlassKind } from "@/lib/glass/settings";
import type { Term as TermValue } from "@/lib/duration";
import { Glass, Term, keepNumbers, type GlassPhoto } from "./Glass";

const SIZES = {
  card: { slot: "aspect-[4/3]", body: "flex-1 justify-between gap-3 px-5 pb-5 pt-4", title: "text-lg", meta: "text-sm" },
  tile: { slot: "min-h-0 flex-1", body: "px-4 pb-4 pt-3", title: "text-base", meta: "text-[13px]" },
  pin: { slot: "aspect-[3/2]", body: "px-3 pb-3 pt-2", title: "text-[13.5px]", meta: "text-xs" },
};

export function GlassCard({
  size = "card",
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
  size?: keyof typeof SIZES;
  title: string;
  meta: ReactNode;
  term?: TermValue;
  accent?: boolean;
  kind?: GlassKind;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "title" | "color">) {
  const s = SIZES[size];
  return (
    <button
      type="button"
      className="flex min-w-0 cursor-pointer rounded-4xl text-left text-app-text transition-[scale] duration-200 ease-[var(--rg-ease)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rg-text)] active:scale-[0.96]"
      {...rest}
    >
      <Glass shape={size} photo={photo} color={color} icon={icon} kind={kind} slot={s.slot}>
        <span className={`relative flex flex-col ${s.body}`}>
          <span className="flex min-w-0 flex-col gap-[3px]">
            <span className={`line-clamp-2 font-bold leading-[1.22] tracking-[-0.01em] [overflow-wrap:anywhere] [text-wrap:pretty] ${s.title}`}>
              {keepNumbers(title)}
            </span>
            <span className={`flex flex-wrap gap-x-3 font-medium leading-[1.4] text-app-text/80 ${s.meta}`}>{meta}</span>
          </span>
          {term && <Term term={term} accent={accent} className="text-[25px]" />}
        </span>
      </Glass>
    </button>
  );
}
