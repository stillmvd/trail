import { useMemo, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { motion } from "motion/react";
import { Images } from "lucide-react";
import { appear } from "@/lib/appear";
import { formatMonthRu, formatRu } from "@/lib/dates";
import { Button } from "@/components/ui/Button";
import { SectionCap } from "@/components/ui/SectionCap";
import { eventsWord } from "@/lib/duration";
import { galleryLookStore, type GalleryLook } from "@/lib/glass/settings";
import { EventRow, PhotoCell, PhotoTile } from "./EventCard";
import { DateScrubber } from "./DateScrubber";
import { layoutWeek, splitWeeks } from "./weeks";
import { EMPTY_FILTER, isFilterActive, matchesFilter, type EventFilter } from "@/lib/filter";
import type { TimelineEvent } from "@/db/queries/events";

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const byDateDesc = (a: TimelineEvent, b: TimelineEvent) =>
  a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id;

const EAGER_GROUPS = 2;
const APPEAR_CARDS = 12;
const COLS_GUESS = 4;
const SHEET_HEADER_H = 100;
const WEEKS_HEADER_H = 26;
const WEEK_MIN_H = 76;
const WEEK_GAP = 36;

const fourColumns = matchMedia("(min-width: 1180px)");
const onColumnsChange = (listener: () => void) => {
  fourColumns.addEventListener("change", listener);
  return () => fourColumns.removeEventListener("change", listener);
};
const useColumns = () => useSyncExternalStore(onColumnsChange, () => (fourColumns.matches ? 4 : 3));

const split = (events: TimelineEvent[]) => ({
  photos: events.filter((e) => e.cover),
  rest: events.filter((e) => !e.cover),
});

const weekHeight = (events: TimelineEvent[], fit: number) => {
  const { photos, rest } = split(events);
  const { cols, beside } = layoutWeek(photos.length, rest.length, fit);
  const tall = Math.ceil(photos.length / cols) * 282;
  const rows = Math.ceil((rest.length - beside) / cols) * 70;
  return Math.max(WEEK_MIN_H, tall + rows - 10) + WEEK_GAP;
};

const deferredSection = (events: TimelineEvent[], look: GalleryLook, fit: number): CSSProperties => {
  const { photos, rest } = split(events);
  const height =
    look === "tiles"
      ? WEEKS_HEADER_H + splitWeeks(events).reduce((sum, week) => sum + weekHeight(week.events, fit), 0)
      : SHEET_HEADER_H + Math.ceil(photos.length / COLS_GUESS) * 214 + Math.ceil(rest.length / 3) * 52;
  return { contentVisibility: "auto", containIntrinsicSize: `auto none auto ${height}px` };
};

type MonthGroup = {
  key: string;
  label: string;
  events: TimelineEvent[];
};

function buildGroups(events: TimelineEvent[], filter: EventFilter): MonthGroup[] {
  const filterOn = isFilterActive(filter);
  const evMap = new Map<string, TimelineEvent[]>();
  for (const e of events) {
    if (filterOn && !matchesFilter(e, filter)) continue;
    const key = e.date.slice(0, 7);
    const bucket = evMap.get(key);
    if (bucket) bucket.push(e);
    else evMap.set(key, [e]);
  }
  return [...evMap.keys()]
    .sort((a, b) => (a < b ? 1 : -1))
    .map((key) => {
      const evs = evMap.get(key)!.sort(byDateDesc);
      return { key, label: capitalize(formatMonthRu(evs[0].date)), events: evs };
    });
}

type Reveal = (event: TimelineEvent, card: ReactNode, span?: number) => ReactNode;

const columns = (n: number) => `repeat(${n}, minmax(0, 1fr))`;

function MonthWeeks({
  group,
  fit,
  reveal,
  onEventClick,
}: {
  group: MonthGroup;
  fit: number;
  reveal: Reveal;
  onEventClick: (event: TimelineEvent) => void;
}) {
  const month = formatRu(group.events[0].date, "d MMMM").split(" ")[1];
  const rows = (events: TimelineEvent[], cols: number, tall = false) =>
    events.map((event, i) =>
      reveal(
        event,
        <EventRow plate={tall ? "tall" : "row"} event={event} onClick={onEventClick} />,
        i === events.length - 1 ? cols - (i % cols) : 1,
      ),
    );

  return (
    <div className="divide-y divide-line">
      {splitWeeks(group.events).map((week) => {
        const { photos, rest } = split(week.events);
        const { cols, beside, span } = layoutWeek(photos.length, rest.length, fit);
        const side = rest.slice(0, beside);
        const below = rest.slice(beside);
        return (
          <div key={week.from} className="grid grid-cols-[116px_minmax(0,1fr)] gap-5 py-[18px] first:pt-0">
            <h3 className="m-0 pt-1.5 text-2xl font-bold leading-[1.1] tracking-[-0.02em]">
              {week.from === week.to ? week.from : `${week.from}–${week.to}`}
              <span className="mt-1 block text-[13px] font-normal leading-[1.35] tracking-normal text-muted">
                {month}
                <br />
                {eventsWord(week.events.length)}
              </span>
            </h3>
            <div className="flex min-w-0 flex-col gap-3">
              {photos.length > 0 && (
                <div className="grid auto-rows-[270px] gap-3" style={{ gridTemplateColumns: columns(cols) }}>
                  {photos.map((event) => reveal(event, <PhotoTile event={event} onClick={onEventClick} />))}
                  {side.length > 0 && (
                    <div
                      className="grid auto-rows-fr gap-x-3 gap-y-2.5"
                      style={{ gridColumn: `span ${span}`, gridTemplateColumns: columns(span) }}
                    >
                      {rows(side, span, side.length === span)}
                    </div>
                  )}
                </div>
              )}
              {below.length > 0 && (
                <div
                  className="grid auto-rows-[60px] gap-x-3 gap-y-2.5"
                  style={{ gridTemplateColumns: columns(cols) }}
                >
                  {rows(below, cols)}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MonthSheet({
  group,
  reveal,
  onEventClick,
}: {
  group: MonthGroup;
  reveal: Reveal;
  onEventClick: (event: TimelineEvent) => void;
}) {
  const [month, year] = group.label.split(" ");
  const { photos, rest } = split(group.events);
  return (
    <div className="flex flex-col gap-5 rounded-4xl bg-plate px-6 pb-6 pt-[22px] shadow-plate">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="m-0 text-[30px] font-bold leading-[1.1] tracking-[-0.02em]">
          {month} <span className="font-light text-muted">{year}</span>
        </h2>
        <span className="text-sm text-muted">{eventsWord(group.events.length)}</span>
      </div>
      {photos.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3.5">
          {photos.map((event) => reveal(event, <PhotoCell event={event} onClick={onEventClick} />))}
        </div>
      )}
      {rest.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-5 gap-y-1">
          {rest.map((event) => reveal(event, <EventRow event={event} onClick={onEventClick} />))}
        </div>
      )}
    </div>
  );
}

export function GalleryView({
  events,
  filter = EMPTY_FILTER,
  onFilterChange,
  onEventClick,
}: {
  events: TimelineEvent[];
  filter?: EventFilter;
  onFilterChange?: (filter: EventFilter) => void;
  onEventClick: (event: TimelineEvent) => void;
}) {
  const groups = useMemo(() => buildGroups(events, filter), [events, filter]);
  const look = galleryLookStore.use();
  const fit = useColumns();
  const scrollRef = useRef<HTMLDivElement>(null);

  if (groups.length === 0) {
    const filterOn = isFilterActive(filter);
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-5 px-6 text-center">
        <span
          className="grid h-20 w-20 place-items-center rounded-full"
          style={{ background: "var(--ds-tile)", color: "var(--ds-accent-ink)" }}
        >
          <Images size={36} strokeWidth={1.5} />
        </span>
        <p className="max-w-sm text-[15px] leading-relaxed text-muted">
          {filterOn
            ? "Ничего не нашлось по фильтру. Попробуйте смягчить условия."
            : "Пока нет событий. Добавьте первое — и здесь появятся карточки с фото."}
        </p>
        {filterOn && onFilterChange && (
          <Button variant="secondary" onClick={() => onFilterChange(EMPTY_FILTER)}>
            Сбросить фильтры
          </Button>
        )}
      </div>
    );
  }

  let seen = 0;
  const reveal: Reveal = (event, card, span = 1) => {
    const n = seen++;
    const style = span > 1 ? { gridColumn: `span ${span}` } : undefined;
    return n < APPEAR_CARDS ? (
      <motion.div key={event.id} {...appear(n)} className="grid min-w-0" style={style}>
        {card}
      </motion.div>
    ) : (
      <div key={event.id} className="grid min-w-0" style={style}>
        {card}
      </div>
    );
  };

  return (
    <div className="relative h-full w-full">
      <div
        ref={scrollRef}
        className="h-full w-full overflow-y-auto px-6 pb-24 pt-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="mx-auto max-w-6xl">
          {groups.map((group, gi) => (
            <section
              key={group.key}
              data-scrubber-key={group.key}
              className="mb-4"
              style={gi < EAGER_GROUPS ? undefined : deferredSection(group.events, look, fit)}
            >
              {look === "tiles" ? (
                <>
                  <SectionCap label={group.label} count={group.events.length} />
                  <MonthWeeks group={group} fit={fit} reveal={reveal} onEventClick={onEventClick} />
                </>
              ) : (
                <MonthSheet group={group} reveal={reveal} onEventClick={onEventClick} />
              )}
            </section>
          ))}
        </div>
      </div>
      <DateScrubber scrollRef={scrollRef} groups={groups} />
    </div>
  );
}
