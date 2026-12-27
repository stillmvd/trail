import type { ReactNode } from "react";
import type { Term as TermValue } from "@/lib/duration";
import { Button } from "./Button";
import { Glass, Term, keepNumbers, type GlassPhoto } from "./Glass";

export type Fact = [label: string, value: string, mark?: { badge: ReactNode; tint?: string }];

export function SheetDetails({
  title,
  term,
  facts,
  note,
  photo,
  color,
  icon,
  onPhoto,
  onEdit,
  onDelete,
}: GlassPhoto & {
  title: string;
  term: TermValue;
  facts: Fact[];
  note?: string | null;
  onPhoto?: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const picture = <Glass shape="photo" photo={photo} color={color} icon={icon} />;

  return (
    <div className="flex min-h-full flex-col gap-4">
      {onPhoto ? (
        <button
          type="button"
          aria-label="Открыть фото"
          onClick={onPhoto}
          className="flex shrink-0 cursor-pointer rounded-4xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rg-text)]"
        >
          {picture}
        </button>
      ) : (
        <div className="flex shrink-0">{picture}</div>
      )}
      <h3 className="text-2xl font-bold leading-[1.15] tracking-[-0.02em] text-app-text [overflow-wrap:anywhere]">
        {keepNumbers(title)}
      </h3>
      <Term term={term} className="text-3xl" />
      <dl className="grid grid-cols-2 gap-2 [&>:first-child:nth-last-child(odd)]:col-span-2">
        {facts.map(([label, value, mark]) => (
          <div
            key={label}
            className={`relative flex min-w-0 flex-col justify-center gap-px rounded-3xl bg-app-text/[0.09] py-2.5 pr-4 text-[15px] leading-[1.35] ${mark ? "pl-14" : "pl-4"}`}
            style={mark?.tint ? { background: `color-mix(in oklch, ${mark.tint} 26%, transparent)` } : undefined}
          >
            <dt className="font-bold">{label}</dt>
            <dd className="[overflow-wrap:anywhere]">
              {mark && (
                <span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2">
                  {mark.badge}
                </span>
              )}
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {note && <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{note}</p>}
      <div className="mt-auto flex items-center justify-between gap-2">
        <Button
          variant="glass"
          style={{ color: "color-mix(in oklch, var(--rg-rust), var(--rg-text) 30%)" }}
          onClick={onDelete}
        >
          Удалить
        </Button>
        <Button variant="glass" onClick={onEdit}>
          Изменить
        </Button>
      </div>
    </div>
  );
}
