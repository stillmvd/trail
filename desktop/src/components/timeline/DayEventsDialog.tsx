import { eventSurface } from "@/components/events/useEventSurface";
import { createElement, useEffect } from "react";
import { ImageIcon, Trash2, Plus, X } from "lucide-react";
import { formatFullRu, formatDayMonthRu } from "@/lib/dates";
import { eventsWord } from "@/lib/duration";
import { getSignificanceMeta } from "@/lib/significance";
import { resolveIconOrNull } from "@/lib/icons";
import { CategoryTag } from "@/components/events/EventMeta";
import { Button } from "@/components/ui/Button";
import { Glass, PLAIN_COLOR } from "@/components/ui/Glass";
import { Overlay } from "@/components/ui/Overlay";
import { SignificanceDot } from "./SignificancePicker";
import type { TimelineEvent } from "@/db/queries/events";
import type { Mark } from "@/db/queries/marks";
import type { Significance } from "@/lib/constants";
import { useBack } from "@/lib/back";

interface DayEventsDialogProps {
  open: boolean;
  dateISO: string | null;
  events: TimelineEvent[];
  marks: Mark[];
  onView: (event: TimelineEvent) => void;
  onDeleteMark: (mark: Mark) => void;
  onCreate: (dateISO: string) => void;
  onClose: () => void;
}

// «12 июля 2026» → «12 июля»: год выносим в светлое начертание рядом.
const dayMonth = (iso: string) => formatFullRu(iso).replace(` ${iso.slice(0, 4)}`, "");

const isPeriod = (e: TimelineEvent) => !!e.end_date && e.end_date > e.date;

const dateLabel = (e: TimelineEvent) =>
  e.end_date ? `${formatDayMonthRu(e.date)} – ${formatFullRu(e.end_date)}` : formatFullRu(e.date);

export function DayEventsDialog({
  open,
  dateISO,
  events,
  marks,
  onView,
  onDeleteMark,
  onCreate,
  onClose,
}: DayEventsDialogProps) {
  const periods = events.filter(isPeriod);
  const moments = events.filter((e) => !isPeriod(e));
  const total = events.length + marks.length;
  const groupsCount =
    (periods.length > 0 ? 1 : 0) + (moments.length > 0 ? 1 : 0) + (marks.length > 0 ? 1 : 0);
  const showLabels = groupsCount >= 2;

  useBack(open, onClose);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <Overlay open={open} width={568} zIndex={86} onDismiss={onClose} className="max-h-[80vh]">
      <header className="flex shrink-0 items-start justify-between gap-3 px-6 pb-3.5 pt-[22px]">
        <div>
          <h2 className="text-[28px] leading-[1.1] tracking-[-0.02em] text-app-text">
            {dateISO ? (
              <>
                <span className="font-bold">{dayMonth(dateISO)}</span>{" "}
                <span className="font-light text-muted">{dateISO.slice(0, 4)}</span>
              </>
            ) : (
              <span className="font-bold">События</span>
            )}
          </h2>
          <p className="mt-1 text-sm text-muted">{eventsWord(total)}</p>
        </div>
        <button
          type="button"
          aria-label="Закрыть"
          onClick={onClose}
          className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-surface-2 text-app-text transition-[background-color,scale] duration-150 ease-[var(--rg-ease)] hover:bg-surface-3 active:scale-[0.96]"
        >
          <X size={20} strokeWidth={1.75} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-5">
        {showLabels && periods.length > 0 && <GroupLabel label="Периоды" />}
        {periods.map((event) => (
          <EventRow key={event.id} event={event} onView={() => onView(event)} />
        ))}
        {showLabels && moments.length > 0 && <GroupLabel label="События" />}
        {moments.map((event) => (
          <EventRow key={event.id} event={event} onView={() => onView(event)} />
        ))}
        {showLabels && marks.length > 0 && <GroupLabel label="Отметки" />}
        {marks.map((mark) => (
          <MarkRow key={mark.id} mark={mark} onDelete={() => onDeleteMark(mark)} />
        ))}
      </div>

      <div className="flex shrink-0 justify-end px-5 pb-5 pt-3.5">
        <Button onClick={() => dateISO && onCreate(dateISO)}>
          <Plus size={16} strokeWidth={1.75} />
          Добавить событие
        </Button>
      </div>
    </Overlay>
  );
}

const ROW = "flex shrink-0 items-center gap-3.5 rounded-3xl bg-surface-2 py-2 pl-2 pr-4 text-left";

function EventRow({ event, onView }: { event: TimelineEvent; onView: () => void }) {
  return (
    <button
      type="button"
      onClick={onView}
      {...eventSurface(event.id)}
      className={`${ROW} cursor-pointer transition-[background-color,scale] duration-150 ease-[var(--rg-ease)] hover:bg-surface-3 active:scale-[0.98]`}
    >
      <span className="flex w-[84px] shrink-0">
        <Glass
          shape="thumb"
          photo={event.cover}
          color={event.category_color ?? PLAIN_COLOR}
          icon={resolveIconOrNull(event.category_icon) ?? ImageIcon}
          iconSize={26}
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-bold text-app-text">{event.title}</span>
        <span className="flex min-w-0 gap-3 text-[13px] text-muted">
          {isPeriod(event) && <span className="shrink-0">{dateLabel(event)}</span>}
          {event.category_name ? <CategoryTag event={event} /> : !isPeriod(event) && "без категории"}
        </span>
      </span>
      <span title={getSignificanceMeta(event.significance).label}>
        <SignificanceDot level={event.significance as Significance} size={28} />
      </span>
    </button>
  );
}

function MarkRow({ mark, onDelete }: { mark: Mark; onDelete: () => void }) {
  const Icon = resolveIconOrNull(mark.type_icon);
  return (
    <div className={`group ${ROW}`}>
      <span
        className="grid h-[63px] w-[84px] shrink-0 place-items-center rounded-2xl"
        style={{
          background: `color-mix(in srgb, ${mark.type_color} 20%, transparent)`,
          color: mark.type_color,
        }}
      >
        {Icon && createElement(Icon, { size: 26, strokeWidth: 1.5 })}
      </span>
      <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-app-text">
        {mark.type_name}
      </span>
      <button
        type="button"
        aria-label="Удалить отметку"
        onClick={onDelete}
        className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full bg-surface-2 text-muted opacity-0 transition-[opacity,color,scale] duration-150 ease-[var(--rg-ease)] hover:text-rust focus-visible:opacity-100 active:scale-[0.96] group-hover:opacity-100"
      >
        <Trash2 size={16} strokeWidth={1.75} />
      </button>
    </div>
  );
}

function GroupLabel({ label }: { label: string }) {
  return <span className="mb-0.5 mt-1.5 pl-1 text-[13px] font-bold text-app-text">{label}</span>;
}
