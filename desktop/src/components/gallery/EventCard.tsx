import { ImageIcon } from "lucide-react";
import { CategoryTag, EventMeta } from "@/components/events/EventMeta";
import { eventSurface } from "@/components/events/useEventSurface";
import { Glass, PLAIN_COLOR, keepNumbers } from "@/components/ui/Glass";
import { GlassCard } from "@/components/ui/GlassCard";
import { formatDayMonthRu, formatFullRu } from "@/lib/dates";
import { resolveIconOrNull } from "@/lib/icons";
import type { TimelineEvent } from "@/db/queries/events";

type CardProps = { event: TimelineEvent; onClick: (event: TimelineEvent) => void };

const TITLE = "font-bold leading-[1.22] [overflow-wrap:anywhere] [text-wrap:pretty]";
const TITLE_ROW = `${TITLE} line-clamp-2 text-sm`;

const glassOf = (event: TimelineEvent) => ({
  photo: event.cover,
  color: event.category_color ?? PLAIN_COLOR,
  icon: resolveIconOrNull(event.category_icon) ?? ImageIcon,
});

export function PhotoTile({ event, onClick }: CardProps) {
  const date = event.end_date
    ? `${formatDayMonthRu(event.date)} – ${formatFullRu(event.end_date)}`
    : formatFullRu(event.date);
  return (
    <GlassCard
      size="tile"
      title={event.title}
      {...glassOf(event)}
      meta={<EventMeta event={event} date={date} />}
      onClick={() => onClick(event)}
      {...eventSurface(event.id)}
    />
  );
}

export function PhotoCell({ event, onClick }: CardProps) {
  return (
    <button
      type="button"
      onClick={() => onClick(event)}
      className="flex min-w-0 cursor-pointer flex-col gap-2 rounded-4xl text-left text-app-text transition-[scale] duration-200 ease-[var(--rg-ease)] active:scale-[0.96]"
      {...eventSurface(event.id)}
    >
      <span className="flex w-full">
        <Glass shape="photo" {...glassOf(event)} slot="aspect-[16/10]" />
      </span>
      <span className="flex min-w-0 flex-col px-1">
        <span className={TITLE_ROW}>{keepNumbers(event.title)}</span>
        <span className="text-[12.5px] leading-[1.35] text-muted">
          {formatDayMonthRu(event.date)}
          {event.end_date && ` – ${formatDayMonthRu(event.end_date)}`}
        </span>
      </span>
    </button>
  );
}

const PLATE = "bg-plate shadow-plate hover:bg-plate-hi";
const ROW = {
  bare: "-mx-2.5 items-center gap-3.5 rounded-3xl px-2.5 py-[7px] hover:bg-surface-2",
  row: `items-center gap-3.5 rounded-3xl px-4 ${PLATE}`,
  tall: `flex-col justify-between gap-3 rounded-4xl px-[18px] pb-4 pt-[18px] ${PLATE}`,
};

export function EventRow({ event, plate = "bare", onClick }: CardProps & { plate?: keyof typeof ROW }) {
  const tall = plate === "tall";
  return (
    <button
      type="button"
      onClick={() => onClick(event)}
      className={`flex min-w-0 cursor-pointer text-left text-app-text transition-[background-color,scale] duration-150 ease-[var(--rg-ease)] active:scale-[0.98] ${ROW[plate]}`}
      {...eventSurface(event.id)}
    >
      <span
        className={`shrink-0 font-bold leading-none tracking-[-0.03em] ${
          tall ? "text-[44px]" : "w-[26px] text-center text-[21px]"
        } ${event.significance === 3 ? "text-accent-ink" : ""}`}
      >
        {Number(event.date.slice(8))}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={tall ? `${TITLE} line-clamp-5 text-base` : TITLE_ROW}>{keepNumbers(event.title)}</span>
        <span className="flex min-w-0 text-[12.5px] leading-[1.35] text-muted">
          {event.end_date ? `по ${formatDayMonthRu(event.end_date)}` : <CategoryTag event={event} />}
        </span>
      </span>
    </button>
  );
}
