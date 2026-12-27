import { eventSurface } from "@/components/events/useEventSurface";
import { createElement, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Viewport } from "@/lib/projection";
import { formatRu } from "@/lib/dates";
import { beadHalo, eventAccent } from "@/lib/accent";
import { resolveIconOrNull } from "@/lib/icons";
import { isPeriod } from "@/lib/timelineLayer";
import { EMPTY_FILTER, isFilterActive, matchesFilter, type EventFilter } from "@/lib/filter";
import { planPeriods, layoutPeriods, barOffsetY, type PeriodBar } from "./periods";
import { CARD_MIN_X, CARD_WIDTH, RAIL_PX, cardFits, placeCards } from "./cards";
import { PinCard } from "./PinCard";
import { EventTooltip, type TooltipAnchor } from "./EventTooltip";
import type { TimelineEvent } from "@/db/queries/events";

const AXIS_PADDING_PX = 64;
const EDGE_PX = 110;
const STEM_PX = 24;
const LABEL_MIN_HEIGHT = 11;
const LABEL_MIN_WIDTH = 70;
const ICON_MIN_WIDTH = 96;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const SPRING = { type: "spring" as const, bounce: 0, duration: 0.45 };

type Props = {
  events: TimelineEvent[];
  viewport: Viewport;
  width: number;
  height: number;
  filter?: EventFilter;
  highlightId?: number | null;
  onEventClick?: (event: TimelineEvent) => void;
};

export function PeriodLayer({
  events,
  viewport,
  width,
  height,
  filter = EMPTY_FILTER,
  highlightId = null,
  onEventClick,
}: Props) {
  const axisY = height / 2;
  const filterOn = isFilterActive(filter);
  const [hovered, setHovered] = useState<PeriodBar | null>(null);

  const plan = useMemo(
    () => planPeriods(events.filter((ev) => isPeriod(ev) && (!filterOn || matchesFilter(ev, filter)))),
    [events, filter, filterOn],
  );

  const { bars: all, barHeight, step, halo } = useMemo(
    () => layoutPeriods(plan, viewport, Math.max(0, axisY - AXIS_PADDING_PX)),
    [plan, viewport, axisY],
  );
  const bars = all.filter((b) => b.x2 >= -EDGE_PX && b.x1 <= width + EDGE_PX);

  const items = all.flatMap((bar) => {
    if (!bar.ev.cover) return [];
    const x = (bar.x1 + bar.x2) / 2;
    const outer = all
      .filter((b) => b.side === bar.side && b.x1 < x + CARD_WIDTH / 2 && b.x2 > x - CARD_WIDTH / 2)
      .reduce((a, b) => (b.depth > a.depth ? b : a), bar);
    return [{ bar, x, photo: bar.ev, offset: Math.abs(barOffsetY(outer, step)) + barHeight / 2 + halo + STEM_PX }];
  });
  const cards = [...placeCards(items, ({ bar, offset }) => (cardFits(bar.side, offset, axisY) ? [bar.side] : [])).keys()].filter(
    ({ x }) => x >= CARD_MIN_X && x <= width + EDGE_PX,
  );
  const pinned = new Set(cards.map((c) => c.bar.ev.id));

  const emptyHint = useMemo<string | null>(() => {
    if (width <= 0 || bars.length > 0) return null;
    if (plan.placements.length > 0) return "В этом диапазоне нет периодов.";
    if (filterOn) return "Ничего не найдено по фильтру.";
    return "Периодов пока нет. Укажите событию дату окончания — оно появится здесь полосой.";
  }, [bars.length, plan.placements.length, width, filterOn]);

  const highlighted = highlightId != null ? bars.find((b) => b.ev.id === highlightId) : undefined;
  const fontSize = clamp(Math.round(barHeight * 0.6), 10, 14);
  const iconSize = clamp(Math.round(barHeight * 0.7), 10, 16);

  const tooltipAnchor: TooltipAnchor | null = hovered && !pinned.has(hovered.ev.id)
    ? {
        x: Math.min(Math.max((hovered.x1 + hovered.x2) / 2, 8), Math.max(8, width - 8)),
        y: axisY + barOffsetY(hovered, step) - barHeight / 2 - halo - 8,
        events: [hovered.ev],
      }
    : null;

  return (
    <motion.div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      initial={{ opacity: 0, scaleY: 0.6 }}
      animate={{ opacity: 1, scaleY: 1 }}
      exit={{ opacity: 0, scaleY: 0.6 }}
      transition={SPRING}
    >
      <AnimatePresence initial={false}>
        {cards.map(({ bar, x, offset }) => (
          <PinCard
            key={bar.ev.id}
            event={bar.ev}
            date={`${formatRu(bar.ev.date, "d MMMM")} – ${formatRu(bar.ev.end_date!, "d MMMM")}`}
            x={x}
            axisY={axisY}
            side={bar.side}
            from={Math.abs(barOffsetY(bar, step)) + barHeight / 2}
            offset={offset}
            onOpen={(ev) => onEventClick?.(ev)}
          />
        ))}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {bars.map((bar) => {
          const { fill: color, onFill } = eventAccent(bar.ev);
          const barWidth = bar.x2 - bar.x1;
          const offsetY = barOffsetY(bar, step);
          const showLabel = !pinned.has(bar.ev.id) && barHeight >= LABEL_MIN_HEIGHT && barWidth >= LABEL_MIN_WIDTH;
          const Icon = resolveIconOrNull(bar.ev.category_icon);
          const showIcon = showLabel && barWidth >= ICON_MIN_WIDTH && Icon != null;

          return (
            <motion.div
              key={`period-${bar.ev.id}`}
              className="pointer-events-auto absolute flex cursor-pointer items-center overflow-hidden rounded-full"
              style={{
                left: bar.x1,
                top: axisY,
                width: barWidth,
                height: barHeight,
                originX: 0,
                background: color,
                color: onFill,
                boxShadow: beadHalo(color, halo),
              }}
              initial={{ opacity: 0, scaleX: 0.35, y: -barHeight / 2 }}
              animate={{
                opacity: 1,
                scaleX: 1,
                y: offsetY - barHeight / 2,
              }}
              exit={{ opacity: 0, scaleX: 0.35, y: -barHeight / 2 }}
              transition={{ ...SPRING, delay: Math.min(bar.depth * 0.025, 0.2) }}
              onMouseEnter={() => setHovered(bar)}
              onMouseLeave={() => setHovered((h) => (h === bar ? null : h))}
              onPointerDown={(e: React.PointerEvent) => e.stopPropagation()}
              onPointerUp={(e: React.PointerEvent) => e.stopPropagation()}
              onClick={() => onEventClick?.(bar.ev)}
              {...eventSurface(bar.ev.id)}
            >
              {showLabel && (
                <span
                  className="flex min-w-0 items-center gap-1.5 px-2.5 font-medium leading-none"
                  style={{ fontSize, marginLeft: clamp(RAIL_PX - bar.x1, 0, barWidth - LABEL_MIN_WIDTH) }}
                >
                  {showIcon &&
                    Icon &&
                    createElement(Icon, { size: iconSize, strokeWidth: 1.75, className: "shrink-0" })}
                  <span className="truncate">{bar.ev.title}</span>
                </span>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>

      <AnimatePresence>
        {highlighted && (
          <motion.div
            key="period-highlight"
            className="pointer-events-none absolute z-10 rounded-full border-2 border-amber"
            style={{
              left: highlighted.x1 - 5,
              top: axisY + barOffsetY(highlighted, step) - barHeight / 2 - 5,
              width: highlighted.x2 - highlighted.x1 + 10,
              height: barHeight + 10,
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.9, 0.15] }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: 1.1, repeat: Infinity, repeatType: "reverse" as const }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {emptyHint && (
          <motion.div
            key="periods-empty"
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

      <EventTooltip anchor={tooltipAnchor} width={width} />
    </motion.div>
  );
}
