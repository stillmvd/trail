import { eventSurface } from "@/components/events/useEventSurface";
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type HTMLAttributes,
} from "react";
import { DayPicker, type DayProps, type MonthCaptionProps } from "react-day-picker";
import { ru } from "date-fns/locale";
import { parseISO, format, startOfMonth, endOfMonth, isSameMonth, getWeeksInMonth } from "date-fns";
import { CalendarDays, Cake, ImageIcon } from "lucide-react";
import "react-day-picker/style.css";
import { onColorFor } from "@/lib/colors";
import { resolveIconOrNull } from "@/lib/icons";
import {
  EMPTY_FILTER,
  isFilterActive,
  matchesFilter,
  matchesMarkFilter,
  type EventFilter,
} from "@/lib/filter";
import { BIRTH_DATE } from "@/lib/constants";
import { isFuture } from "@/lib/duration";
import { holidayName } from "@/lib/holidays";
import { getNonWorkingISO } from "@/lib/workcalendar";
import type { TimelineEvent } from "@/db/queries/events";
import type { Mark } from "@/db/queries/marks";
import type { MarkType } from "@/db/queries/markTypes";
import { tooltip } from "@/components/ui/Tooltip";
import { WheelField } from "@/components/ui/WheelField";
import type { Person } from "@/db/queries/people";
import { Glass, PLAIN_COLOR } from "@/components/ui/Glass";

type Anchor = { x: number; y: number };

const START_MONTH = parseISO(BIRTH_DATE);
const MAX_CHIPS = 3;
const CHIP_HEIGHT = 20;
const CHIP_GAP = 3;
const EVENT_DRAG = "application/x-trail-event";

// Горизонт будущего: «напоминания» можно листать на 15 лет вперёд от сегодня.
const FUTURE_HORIZON_YEARS = 15;

// Допустимый диапазон месяцев (0–11) для года в пределах [START_MONTH … limit].
function monthBounds(limit: Date, year: number): { lo: number; hi: number } {
  const lo = year === START_MONTH.getFullYear() ? START_MONTH.getMonth() : 0;
  const hi = year === limit.getFullYear() ? limit.getMonth() : 11;
  return { lo, hi };
}

// Линейный сдвиг месяца с переносом года; кламп [START_MONTH … limit].
function stepMonth(limit: Date, current: Date, delta: number): Date {
  const next = new Date(current.getFullYear(), current.getMonth() + delta, 1);
  const lo = new Date(START_MONTH.getFullYear(), START_MONTH.getMonth(), 1);
  const hi = new Date(limit.getFullYear(), limit.getMonth(), 1);
  return next < lo ? lo : next > hi ? hi : next;
}

// Сдвиг года с клампом по диапазону [START_MONTH … limit].
function shiftYear(limit: Date, current: Date, delta: number): Date {
  const minY = START_MONTH.getFullYear();
  const maxY = limit.getFullYear();
  const year = Math.min(Math.max(current.getFullYear() + delta, minY), maxY);
  const { lo, hi } = monthBounds(limit, year);
  const m = Math.min(Math.max(current.getMonth(), lo), hi);
  return new Date(year, m, 1);
}

type DayIndex = Map<string, TimelineEvent[]>;
type MarkIndex = Map<string, Mark[]>;
// Ключ «MM-DD»: годовщина повторяется в любом году, поэтому год отбрасываем.
type BirthdayIndex = Map<string, Person[]>;

function buildBirthdayIndex(people: Person[]): BirthdayIndex {
  const map: BirthdayIndex = new Map();
  for (const p of people) {
    const key = p.birth_date.slice(5);
    const bucket = map.get(key);
    if (bucket) bucket.push(p);
    else map.set(key, [p]);
  }
  return map;
}

const isPeriod = (e: TimelineEvent) => !!e.end_date && e.end_date > e.date;

const anchorFrom = (e: { clientX: number; currentTarget: HTMLElement }): Anchor => {
  const rect = e.currentTarget.getBoundingClientRect();
  return { x: e.clientX, y: rect.top + rect.height / 2 };
};

// Индекс «день → события». Только разовые — события-периоды в календаре не показываем.
function buildDayIndex(events: TimelineEvent[], filter: EventFilter): DayIndex {
  const filterOn = isFilterActive(filter);
  const map: DayIndex = new Map();
  const push = (key: string, e: TimelineEvent) => {
    const bucket = map.get(key);
    if (bucket) bucket.push(e);
    else map.set(key, [e]);
  };
  for (const e of events) {
    if (filterOn && !matchesFilter(e, filter)) continue;
    if (isPeriod(e)) continue;
    push(e.date, e);
  }
  // Важные сверху — при переполнении первыми обрезаются менее значимые.
  for (const bucket of map.values()) {
    bucket.sort((a, b) => b.significance - a.significance || b.id - a.id);
  }
  return map;
}

// Индекс «день → отметки» (быстрый лог без названия, рендерятся иконкой).
function buildMarkIndex(marks: Mark[], filter: EventFilter): MarkIndex {
  const filterOn = isFilterActive(filter);
  const map: MarkIndex = new Map();
  for (const m of marks) {
    if (filterOn && !matchesMarkFilter(m, filter)) continue;
    const bucket = map.get(m.date);
    if (bucket) bucket.push(m);
    else map.set(m.date, [m]);
  }
  return map;
}

type CalCtx = {
  dayIndex: DayIndex;
  markIndex: MarkIndex;
  birthdayIndex: BirthdayIndex;
  onEventOpen: (event: TimelineEvent) => void;
  onCreateAt: (iso: string, anchor: Anchor) => void;
  onDayOpen: (iso: string) => void;
  onMarkOpen: (iso: string) => void;
  onMarkMenu: (mark: Mark, x: number, y: number) => void;
  onPersonOpen: (person: Person) => void;
  onEventMove: (eventId: number, iso: string) => void;
  trackers: { type: MarkType; marked: boolean }[];
  onToggleMark: (type: MarkType) => void;
  displayMonth: Date;
  onShift: (unit: "month" | "year", delta: number) => void;
  onToday: () => void;
  isTodayMonth: boolean;
  dayKind: (iso: string, date: Date, disabled: boolean) => "" | "weekend" | "holiday";
  chipCap: number;
};

const CalendarContext = createContext<CalCtx>({
  chipCap: MAX_CHIPS,
  dayIndex: new Map(),
  markIndex: new Map(),
  birthdayIndex: new Map(),
  onEventOpen: () => {},
  onCreateAt: () => {},
  onDayOpen: () => {},
  onMarkOpen: () => {},
  onMarkMenu: () => {},
  onPersonOpen: () => {},
  onEventMove: () => {},
  trackers: [],
  onToggleMark: () => {},
  displayMonth: new Date(0),
  onShift: () => {},
  onToday: () => {},
  isTodayMonth: true,
  dayKind: () => "",
});

// Кастомная ячейка-gridcell: число + чипы событий (НЕ DayButton — чипы не вложены в button).
function DayCell({ day, modifiers, className, ...rest }: DayProps) {
  const {
    dayIndex,
    markIndex,
    birthdayIndex,
    onEventOpen,
    onCreateAt,
    onDayOpen,
    onMarkOpen,
    onMarkMenu,
    onPersonOpen,
    onEventMove,
    dayKind,
    chipCap,
  } = useContext(CalendarContext);
  const [dropOver, setDropOver] = useState(false);
  const dayEvents = modifiers.disabled ? [] : dayIndex.get(day.isoDate) ?? [];
  const dayMarks = modifiers.disabled ? [] : markIndex.get(day.isoDate) ?? [];
  const dayBirthdays = modifiers.disabled ? [] : birthdayIndex.get(day.isoDate.slice(5)) ?? [];
  const pic = dayEvents.find((e) => e.cover);
  const shown = pic ? [pic] : dayEvents.slice(0, chipCap);
  const extra = dayEvents.length - shown.length;
  const kind = dayKind(day.isoDate, day.date, !!modifiers.disabled);
  const holiday = kind === "holiday" ? holidayName(day.isoDate) : null;
  const future = !modifiers.disabled && isFuture(day.isoDate);

  const drag = (e: TimelineEvent) => ({
    draggable: true,
    onDragStart: (ev: DragEvent<HTMLElement>) => {
      ev.dataTransfer.setData(EVENT_DRAG, String(e.id));
      ev.dataTransfer.effectAllowed = "move";
      const preview = ev.currentTarget.closest(".is-photo");
      if (!preview) return;
      const box = preview.getBoundingClientRect();
      ev.dataTransfer.setDragImage(preview, ev.clientX - box.x, ev.clientY - box.y);
    },
  });

  const head = (
    <div className="tl-cal-head">
      <span className="tl-cal-num">{day.date.getDate()}</span>
      {dayBirthdays.length > 0 && (
        <div className="tl-cal-marks">
          {dayBirthdays.slice(0, 3).map((p) => (
            <button
              key={p.id}
              type="button"
              className="tl-cal-mark"
              title={`День рождения — ${p.name}`}
              style={{
                background: "var(--rg-amber)",
                color: "var(--ds-on-accent)",
              }}
              onClick={(ev) => {
                ev.stopPropagation();
                onPersonOpen(p);
              }}
            >
              <Cake size={11} strokeWidth={1.75} />
            </button>
          ))}
        </div>
      )}
      {dayMarks.length > 0 && (
        <div className="tl-cal-marks is-log">
          {dayMarks.slice(0, 3).map((m) => {
            const Icon = resolveIconOrNull(m.type_icon);
            return (
              <button
                key={m.id}
                type="button"
                className="tl-cal-mark"
                title={m.type_name}
                style={{ background: m.type_color, color: onColorFor(m.type_color) }}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onMarkOpen(day.isoDate);
                }}
                onContextMenu={(ev) => {
                  ev.preventDefault();
                  ev.stopPropagation();
                  onMarkMenu(m, ev.clientX, ev.clientY);
                }}
              >
                {Icon && createElement(Icon, { size: 11 })}
              </button>
            );
          })}
        </div>
      )}
      {extra > 0 && (
        <button
          type="button"
          className="tl-cal-more"
          onClick={(ev) => {
            ev.stopPropagation();
            onDayOpen(day.isoDate);
          }}
        >
          ещё {extra}
        </button>
      )}
    </div>
  );

  return (
    <td {...(rest as HTMLAttributes<HTMLTableCellElement>)} className={`${className ?? ""} tl-cal-td`}>
      <div
        {...(pic && eventSurface(pic.id))}
        onClick={
          modifiers.disabled
            ? undefined
            : (e) =>
                dayEvents.length > 0 || dayMarks.length > 0
                  ? onDayOpen(day.isoDate)
                  : onCreateAt(day.isoDate, anchorFrom(e))
        }
        onDragOver={
          modifiers.disabled
            ? undefined
            : (e) => {
                if (!e.dataTransfer.types.includes(EVENT_DRAG)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                setDropOver(true);
              }
        }
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDropOver(false)}
        onDrop={(e) => {
          setDropOver(false);
          const id = Number(e.dataTransfer.getData(EVENT_DRAG));
          if (!id) return;
          e.preventDefault();
          onEventMove(id, day.isoDate);
        }}
        title={holiday ?? undefined}
        className={`tl-cal-cell${dropOver ? " is-drop" : ""}${modifiers.today ? " is-today" : ""}${
          modifiers.disabled ? " is-disabled" : ""
        }${kind ? ` is-${kind}` : ""}${future ? " is-future" : ""}${pic ? " is-photo" : ""}`}
      >
        {pic ? (
          <Glass
            shape="day"
            photo={pic.cover}
            color={pic.category_color ?? PLAIN_COLOR}
            icon={ImageIcon}
            slot="min-h-0 flex-1"
          >
            <button
              type="button"
              aria-label={pic.title}
              title={pic.title}
              className="absolute inset-0 cursor-pointer rounded-2xl"
              {...drag(pic)}
              onClick={(ev) => {
                ev.stopPropagation();
                onEventOpen(pic);
              }}
            />
            <div className="relative px-[9px] pt-[5px]">{head}</div>
            <span className="pointer-events-none relative truncate px-[9px] pb-[7px] text-xs font-medium leading-4">
              {pic.title}
            </span>
          </Glass>
        ) : (
          <>
            {head}
            {shown.length > 0 && (
              <div className="tl-cal-chips">
                {shown.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    className="tl-cal-chip"
                    title={e.title}
                    {...drag(e)}
                    {...eventSurface(e.id)}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onEventOpen(e);
                    }}
                  >
                    <span
                      className="tl-cal-chip-dot"
                      style={{
                        background: e.significance === 3 ? "var(--rg-amber)" : (e.category_color ?? "var(--rg-muted)"),
                      }}
                    />
                    <span className="tl-cal-chip-title">{e.title}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </td>
  );
}

function TodayTrackers() {
  const { trackers, onToggleMark } = useContext(CalendarContext);
  if (trackers.length === 0) return null;
  return (
    <div className="tl-cal-track">
      <span className="tl-cal-track-label">Отметить</span>
      {trackers.map(({ type, marked }) => {
        const Icon = resolveIconOrNull(type.icon);
        return (
          <button
            key={type.id}
            type="button"
            aria-pressed={marked}
            aria-label={type.name}
            {...tooltip(type.name, "bottom")}
            className="tl-cal-track-btn"
            style={marked ? { background: type.color, color: onColorFor(type.color) } : { color: type.color }}
            onClick={() => onToggleMark(type)}
          >
            {Icon && createElement(Icon, { size: 18, strokeWidth: 1.75 })}
          </button>
        );
      })}
    </div>
  );
}

function MonthCaption({ calendarMonth, displayIndex, ...rest }: MonthCaptionProps) {
  const { displayMonth, onShift, onToday, isTodayMonth } = useContext(CalendarContext);
  void calendarMonth;
  void displayIndex;
  return (
    <div {...rest} className={`${rest.className ?? ""} tl-cal-caption`}>
      <div className="tl-cal-caption-fields">
        <WheelField
          isMonth
          label={format(displayMonth, "LLLL", { locale: ru })}
          ariaLabel="Месяц"
          onShift={(d) => onShift("month", d)}
        />
        <WheelField
          label={format(displayMonth, "yyyy")}
          ariaLabel="Год"
          onShift={(d) => onShift("year", d)}
        />
      </div>
      {!isTodayMonth && (
        <button type="button" className="tl-cal-today" onClick={onToday}>
          <CalendarDays size={15} strokeWidth={1.75} />
          Сегодня
        </button>
      )}
      <TodayTrackers />
    </div>
  );
}

const COMPONENTS = { Day: DayCell, MonthCaption };

export function CalendarView({
  events,
  marks = [],
  people = [],
  filter = EMPTY_FILTER,
  onEventClick = () => {},
  onCreateRequest = () => {},
  onDayOpen = () => {},
  onMarkOpen = () => {},
  onMarkMenu = () => {},
  onPersonOpen = () => {},
  onEventMove = () => {},
  markTypes = [],
  onToggleMark = () => {},
}: {
  events: TimelineEvent[];
  marks?: Mark[];
  people?: Person[];
  filter?: EventFilter;
  onFilterChange?: (filter: EventFilter) => void;
  onEventClick?: (event: TimelineEvent) => void;
  onCreateRequest?: (dateISO: string, anchor: Anchor) => void;
  onDayOpen?: (dateISO: string) => void;
  onMarkOpen?: (dateISO: string) => void;
  onMarkMenu?: (mark: Mark, x: number, y: number) => void;
  onPersonOpen?: (person: Person) => void;
  onEventMove?: (eventId: number, iso: string) => void;
  markTypes?: MarkType[];
  onToggleMark?: (type: MarkType, iso: string) => void;
}) {
  const today = useMemo(() => new Date(), []);
  // Верхняя граница навигации/создания: сегодня + горизонт будущего.
  const limit = useMemo(() => {
    const d = new Date(today);
    d.setFullYear(d.getFullYear() + FUTURE_HORIZON_YEARS);
    return d;
  }, [today]);
  const maxDay = useMemo(() => endOfMonth(limit), [limit]);
  const [month, setMonth] = useState<Date>(() => new Date());
  const dayIndex = useMemo(() => buildDayIndex(events, filter), [events, filter]);
  const markIndex = useMemo(() => buildMarkIndex(marks, filter), [marks, filter]);
  const birthdayIndex = useMemo(() => buildBirthdayIndex(people), [people]);
  const todayKey = format(today, "yyyy-MM-dd");
  const trackers = useMemo(
    () => markTypes.map((type) => ({ type, marked: marks.some((m) => m.date === todayKey && m.type_id === type.id) })),
    [markTypes, marks, todayKey],
  );
  const toggleToday = useCallback((type: MarkType) => onToggleMark(type, todayKey), [onToggleMark, todayKey]);

  // Нерабочие дни (праздники + переносы РФ) по годам; null — данных нет, fallback на сб/вс.
  const displayYear = month.getFullYear();
  const [nonWork, setNonWork] = useState<Map<number, Set<string> | null>>(() => new Map());
  const loadedYears = useRef<Set<number>>(new Set());
  useEffect(() => {
    if (loadedYears.current.has(displayYear)) return;
    loadedYears.current.add(displayYear);
    let cancelled = false;
    getNonWorkingISO(displayYear)
      .then((iso) => {
        if (cancelled) return;
        setNonWork((prev) => new Map(prev).set(displayYear, iso ? new Set(iso) : null));
      })
      .catch(() => loadedYears.current.delete(displayYear));
    return () => {
      cancelled = true;
    };
  }, [displayYear]);

  const dayKind = useCallback(
    (iso: string, date: Date, disabled: boolean): "" | "weekend" | "holiday" => {
      if (disabled) return "";
      if (holidayName(iso)) return "holiday";
      const set = nonWork.get(Number(iso.slice(0, 4)));
      const nonWorking = set ? set.has(iso) : date.getDay() === 0 || date.getDay() === 6;
      return nonWorking ? "weekend" : "";
    },
    [nonWork],
  );

  const handleShift = useCallback(
    (unit: "month" | "year", delta: number) => {
      setMonth((m) => (unit === "month" ? stepMonth(limit, m, delta) : shiftYear(limit, m, delta)));
    },
    [limit],
  );

  const handleToday = useCallback(() => setMonth(startOfMonth(today)), [today]);

  // Колесо над сеткой дней (не над шапкой) листает месяцы линейно: вверх — раньше, вниз — позже.
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest(".rdp-month_grid")) return;
      e.preventDefault();
      handleShift("month", e.deltaY > 0 ? 1 : -1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [handleShift]);

  const [chipCap, setChipCap] = useState(MAX_CHIPS);
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const measure = () => {
      const cell = el.querySelector<HTMLElement>(".tl-cal-cell:not(.is-photo)");
      if (!cell) return;
      const cs = getComputedStyle(cell);
      const head = Math.max(0, ...[...el.querySelectorAll<HTMLElement>(".tl-cal-cell > .tl-cal-head")].map((h) => h.offsetHeight));
      const chip = el.querySelector<HTMLElement>(".tl-cal-chip")?.offsetHeight || CHIP_HEIGHT;
      const gap = parseFloat(cs.rowGap) || 0;
      const avail = cell.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - head - gap;
      setChipCap(Math.max(0, Math.floor((avail + CHIP_GAP) / (chip + CHIP_GAP))));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [month, dayIndex]);

  const ctx = useMemo<CalCtx>(
    () => ({
      dayIndex,
      markIndex,
      birthdayIndex,
      onEventOpen: onEventClick,
      onCreateAt: onCreateRequest,
      onDayOpen,
      onMarkOpen,
      onMarkMenu,
      onPersonOpen,
      onEventMove,
      trackers,
      onToggleMark: toggleToday,
      displayMonth: month,
      onShift: handleShift,
      onToday: handleToday,
      isTodayMonth: isSameMonth(month, today),
      dayKind,
      chipCap,
    }),
    [
      chipCap,
      dayIndex,
      markIndex,
      birthdayIndex,
      onEventClick,
      onCreateRequest,
      onDayOpen,
      onMarkOpen,
      onMarkMenu,
      onPersonOpen,
      onEventMove,
      trackers,
      toggleToday,
      month,
      handleShift,
      handleToday,
      today,
      dayKind,
    ],
  );

  return (
    <div className="h-full w-full overflow-auto">
      <div
        className="flex min-h-full items-center justify-center px-7 pb-[var(--tl-cal-bottom)] pt-3.5"
        style={
          {
            "--tl-cal-rows": getWeeksInMonth(month, { locale: ru }),
            "--tl-cal-bottom": endOfMonth(month).getDay() === 0 ? "96px" : "24px",
          } as CSSProperties
        }
      >
        <div ref={cardRef} className="tl-calendar tl-calendar-lg w-full max-w-[1500px]">
        <CalendarContext.Provider value={ctx}>
          <DayPicker
            month={month}
            onMonthChange={setMonth}
            locale={ru}
            captionLayout="label"
            startMonth={START_MONTH}
            endMonth={limit}
            disabled={[{ before: START_MONTH }, { after: maxDay }]}
            components={COMPONENTS}
            aria-label="Календарь событий"
          />
        </CalendarContext.Provider>
        </div>
      </div>
    </div>
  );
}
