import { eventSurface } from "@/components/events/useEventSurface";
import { createElement, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { MS_PER_DAY, type Viewport, msToX, xToMs } from "@/lib/projection";
import { isoToMs, formatFullRu } from "@/lib/dates";
import { isVisibleAtLod } from "@/lib/significance";
import { beadHalo, eventAccent, MAIN_ACCENT, PLAIN_ACCENT } from "@/lib/accent";
import { onColorFor } from "@/lib/colors";
import { resolveIconOrNull } from "@/lib/icons";
import { isPeriod } from "@/lib/timelineLayer";
import {
  EMPTY_FILTER,
  isFilterActive,
  matchesFilter,
  matchesMarkFilter,
  type EventFilter,
} from "@/lib/filter";
import { type Lod, lodRank } from "./lod";
import { CARD_MIN_X, cardFits, placeCards, type Side } from "./cards";
import { PinCard } from "./PinCard";
import { EventTooltip, type TooltipAnchor } from "./EventTooltip";
import type { TimelineEvent } from "@/db/queries/events";
import type { Mark } from "@/db/queries/marks";

const CLUSTER_GAP_PX = 44;
const DAYS_GAP_PX = 26;
const ZOOM_STEPS = 8;
const EDGE_PX = 110;
const STEM_UP = 34;
const STEM_DOWN = 52;
const DAYS_LABELS_END = 58;
const DAYS_CARD_TOP = 126;
const MARK_BASE_DY = 66;
const MARK_STEP_PX = 20;
const MARK_STACK_MAX = 3;
const LAYER_SPRING = { type: "spring" as const, bounce: 0, duration: 0.45 };

type Cluster = {
  ms: number;
  size: number;
  events: TimelineEvent[];
  photo: TimelineEvent | undefined;
};

const meanMs = (events: TimelineEvent[]) => events.reduce((sum, e) => sum + isoToMs(e.date), 0) / events.length;

function beadSize(events: TimelineEvent[], days: boolean) {
  const top = Math.max(...events.map((e) => e.significance));
  if (events.length === 1) return top === 1 ? 12 : 18;
  return days ? 22 : top === 3 ? 34 : 28;
}

type Props = {
  events: TimelineEvent[];
  marks?: Mark[];
  viewport: Viewport;
  width: number;
  height: number;
  lod: Lod;
  filter?: EventFilter;
  highlightId?: number | null;
  onEventClick?: (event: TimelineEvent) => void;
  onClusterClick?: (events: TimelineEvent[]) => void;
  onMarkOpen?: (dateISO: string) => void;
  onMarkMenu?: (mark: Mark, x: number, y: number) => void;
};

export function EventLayer({
  events,
  marks = [],
  viewport,
  width,
  height,
  lod,
  filter = EMPTY_FILTER,
  highlightId = null,
  onEventClick,
  onClusterClick,
  onMarkOpen,
  onMarkMenu,
}: Props) {
  const axisY = height / 2;
  const rank = lodRank(lod);
  const [hovered, setHovered] = useState<Cluster | null>(null);
  const filterOn = isFilterActive(filter);
  // Точки/метки по центру ячейки дня (как число на оси). На отдалении полдня ≈ 0 px.
  const cellShift = viewport.pxPerDay / 2;

  const zoom = Math.exp(Math.round(Math.log(viewport.pxPerDay) * ZOOM_STEPS) / ZOOM_STEPS);

  const clusters = useMemo<Cluster[]>(() => {
    const points = events
      .filter(
        (ev) => !isPeriod(ev) && (!filterOn || matchesFilter(ev, filter)) && isVisibleAtLod(ev.significance, rank),
      )
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    const gap = ((rank === 2 ? DAYS_GAP_PX : CLUSTER_GAP_PX) / zoom) * MS_PER_DAY;
    const groups: TimelineEvent[][] = [];
    for (const ev of points) {
      const last = groups[groups.length - 1];
      if (last && isoToMs(ev.date) - meanMs(last) < gap) last.push(ev);
      else groups.push([ev]);
    }
    return groups.map((group) => ({
      ms: meanMs(group),
      size: beadSize(group, rank === 2),
      events: group,
      photo: group.filter((e) => e.cover).sort((a, b) => b.significance - a.significance)[0],
    }));
  }, [events, rank, zoom, filter, filterOn]);

  const cardOffset = (c: Cluster, side: Side) =>
    side > 0 && rank === 2 ? DAYS_CARD_TOP : c.size / 2 + (side < 0 ? STEM_UP : STEM_DOWN);

  const cards = useMemo(() => {
    const sides = ([-1, 1] as const).filter((side) =>
      cardFits(side, side > 0 && rank === 2 ? DAYS_CARD_TOP : 17 + (side < 0 ? STEM_UP : STEM_DOWN), axisY),
    );
    const items = clusters.flatMap((c) => (c.photo ? [{ id: c.events[0].id, x: (c.ms / MS_PER_DAY) * zoom, photo: c.photo }] : []));
    return new Map([...placeCards(items, () => sides)].map(([item, side]) => [item.id, side]));
  }, [clusters, zoom, rank, axisY]);

  const xOf = (c: Cluster) => msToX(c.ms, viewport) + cellShift;
  const sideOf = (c: Cluster) => (xOf(c) < CARD_MIN_X ? undefined : cards.get(c.events[0].id));
  const visible = clusters.filter((c) => {
    const x = xOf(c);
    return x >= -EDGE_PX && x <= width + EDGE_PX;
  });

  // Отметки видны только на днях. Группируем по дню — столбиком под числом.
  const markDays = useMemo<Array<{ x: number; date: string; marks: Mark[] }>>(() => {
    if (rank < 2) return [];
    const byDay = new Map<string, Mark[]>();
    for (const m of marks) {
      if (filterOn && !matchesMarkFilter(m, filter)) continue;
      const arr = byDay.get(m.date);
      if (arr) arr.push(m);
      else byDay.set(m.date, [m]);
    }
    const out: Array<{ x: number; date: string; marks: Mark[] }> = [];
    for (const [date, ms] of byDay) {
      const x = msToX(isoToMs(date), viewport) + cellShift;
      if (x >= -24 && x <= width + 24) out.push({ x, date, marks: ms });
    }
    return out;
  }, [marks, viewport, width, rank, filter, filterOn, cellShift]);

  const emptyHint = useMemo<string | null>(() => {
    if (width <= 0) return null;
    const fromMs = xToMs(0, viewport);
    const toMs = xToMs(width, viewport);
    const considered = events.filter(
      (ev) => !isPeriod(ev) && (!filterOn || matchesFilter(ev, filter)),
    );
    const hasInRange = considered.some((ev) => {
      const ms = isoToMs(ev.date);
      return ms >= fromMs && ms <= toMs;
    });
    if (hasInRange) return null;
    if (filterOn) return "Ничего не найдено по фильтру в этом диапазоне.";
    return events.length === 0
      ? "Пока нет событий. Кликните по оси, чтобы добавить первое."
      : "Здесь пока пусто. Кликните по оси, чтобы добавить событие.";
  }, [events, viewport, width, filter, filterOn]);

  const highlighted = highlightId == null ? undefined : visible.find((c) => c.events.some((e) => e.id === highlightId));

  const hoveredSide = hovered ? sideOf(hovered) : undefined;
  const tooltip: TooltipAnchor | null =
    hovered && (hovered.events.length > 1 || !hoveredSide)
      ? {
          x: xOf(hovered),
          y: axisY + (hovered.size / 2 + 12) * (hoveredSide === -1 ? 1 : -1),
          below: hoveredSide === -1,
          events: hovered.events,
        }
      : null;

  return (
    <motion.div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      initial={{ opacity: 0, scaleY: 0.6 }}
      animate={{ opacity: 1, scaleY: 1 }}
      exit={{ opacity: 0, scaleY: 0.6 }}
      transition={LAYER_SPRING}
    >
      <AnimatePresence initial={false}>
        {visible.map((cluster) => {
          const side = sideOf(cluster);
          if (!side || !cluster.photo) return null;
          return (
            <PinCard
              key={`card-${cluster.photo.id}-${side}`}
              event={cluster.photo}
              date={formatFullRu(cluster.photo.date)}
              x={xOf(cluster)}
              axisY={axisY}
              side={side}
              from={side > 0 && rank === 2 ? DAYS_LABELS_END : cluster.size / 2}
              offset={cardOffset(cluster, side)}
              onOpen={(ev) => onEventClick?.(ev)}
            />
          );
        })}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {visible.map((cluster) => {
          const [first] = cluster.events;
          const many = cluster.events.length > 1;
          const { fill, onFill } = cluster.events.some((e) => e.significance === 3)
            ? MAIN_ACCENT
            : many
              ? PLAIN_ACCENT
              : eventAccent(first);
          return (
            <motion.div
              key={first.id}
              className="pointer-events-auto absolute grid cursor-pointer place-items-center rounded-full text-xs font-bold"
              style={{
                left: xOf(cluster),
                top: axisY,
                x: "-50%",
                y: "-50%",
                width: cluster.size,
                height: cluster.size,
                background: fill,
                color: onFill,
                boxShadow: beadHalo(fill, rank === 2 ? 3 : 5),
              }}
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.4 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              onMouseEnter={() => setHovered(cluster)}
              onMouseLeave={() => setHovered((h) => (h === cluster ? null : h))}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={() => {
                if (!many) return onEventClick?.(first);
                setHovered(null);
                onClusterClick?.(cluster.events);
              }}
              {...(!many && eventSurface(first.id))}
            >
              {many && cluster.events.length}
            </motion.div>
          );
        })}
      </AnimatePresence>

      {markDays.map(({ x, date, marks: ms }) => {
        const overflow = ms.length > MARK_STACK_MAX ? ms.length - (MARK_STACK_MAX - 1) : 0;
        const shown = overflow ? ms.slice(0, MARK_STACK_MAX - 1) : ms;
        return (
          <div
            key={`markday-${date}`}
            className="pointer-events-none absolute"
            style={{ left: x, top: axisY + MARK_BASE_DY }}
          >
            {shown.map((m, i) => {
              const Icon = resolveIconOrNull(m.type_icon);
              return (
                <div
                  key={m.id}
                  className="pointer-events-auto absolute flex cursor-pointer items-center justify-center rounded-full"
                  style={{
                    top: i * MARK_STEP_PX,
                    width: 18,
                    height: 18,
                    transform: "translate(-50%, -50%)",
                    background: m.type_color,
                    color: onColorFor(m.type_color),
                  }}
                  title={`${m.type_name} · ${formatFullRu(m.date)}`}
                  onPointerDown={(e: React.PointerEvent) => e.stopPropagation()}
                  onPointerUp={(e: React.PointerEvent) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMarkOpen?.(date);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onMarkMenu?.(m, e.clientX, e.clientY);
                  }}
                >
                  {Icon && createElement(Icon, { size: 11 })}
                </div>
              );
            })}
            {overflow > 0 && (
              <div
                className="pointer-events-auto absolute flex cursor-pointer items-center justify-center rounded-full bg-surface-active text-[10px] font-medium text-app-text"
                style={{
                  top: (MARK_STACK_MAX - 1) * MARK_STEP_PX,
                  width: 20,
                  height: 20,
                  transform: "translate(-50%, -50%)",
                }}
                title={`${ms.length} отметок`}
                onPointerDown={(e: React.PointerEvent) => e.stopPropagation()}
                onPointerUp={(e: React.PointerEvent) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkOpen?.(date);
                }}
              >
                +{overflow}
              </div>
            )}
          </div>
        );
      })}

      <AnimatePresence>
        {highlighted && (
          <motion.div
            key="highlight"
            className="pointer-events-none absolute z-10 rounded-full border-2 border-amber"
            style={{ left: xOf(highlighted), top: axisY, x: "-50%", y: "-50%", width: 30, height: 30 }}
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: [0.9, 0], scale: [0.6, 2.3] }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeOut" as const }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {emptyHint && (
          <motion.div
            key="empty-hint"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none absolute left-1/2 max-w-sm -translate-x-1/2 px-4 text-center text-sm text-muted"
            style={{ top: axisY + 80 }}
          >
            {emptyHint}
          </motion.div>
        )}
      </AnimatePresence>

      <EventTooltip anchor={tooltip} width={width} />
    </motion.div>
  );
}
