import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { GridCanvas } from "./GridCanvas";
import { StickyContext } from "./StickyContext";
import { EventLayer } from "./EventLayer";
import { PeriodLayer } from "./PeriodLayer";
import { LayerToggle } from "./LayerToggle";
import { TimelineControls } from "./TimelineControls";
import { PX_PER_DAY_MAX, useViewport } from "./useViewport";
import { LOD_MIN_ZOOM } from "./lod";
import { MS_PER_DAY, xToMs } from "@/lib/projection";
import { useTodayISO } from "@/lib/clock";
import { msToISO, isoToMs } from "@/lib/dates";
import { timelineLayerStore, isPeriod } from "@/lib/timelineLayer";
import { TIMELINE_MIN_DATE, TIMELINE_MAX_DATE } from "@/lib/constants";
import type { TimelineEvent } from "@/db/queries/events";
import type { Mark } from "@/db/queries/marks";
import type { EventFilter } from "@/lib/filter";
import { getSignificanceMeta } from "@/lib/significance";
import { timelineFocusStore } from "@/lib/search";

const CLICK_THRESHOLD_PX = 4;
const HIGHLIGHT_MS = 3600;

export function TimelineStage({
  events,
  marks,
  filter,
  focus,
  onCreateAt,
  onEventOpen,
  onMarkOpen,
  onMarkMenu,
}: {
  events: TimelineEvent[];
  marks: Mark[];
  filter?: EventFilter;
  onFilterChange?: (filter: EventFilter) => void;
  focus?: TimelineEvent | null;
  onCreateAt: (dateISO: string) => void;
  onEventOpen: (event: TimelineEvent) => void;
  onMarkOpen: (dateISO: string) => void;
  onMarkMenu: (mark: Mark, x: number, y: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const layer = timelineLayerStore.use();
  const { viewport, lod, zoomAt, zoomStep, panByPixels, setAnchored, centerToday, centerToMs } = useViewport(
    size.width,
  );
  const today = useTodayISO();

  const handleEventClick = (event: TimelineEvent) => onEventOpen(event);

  const handleClusterClick = (cluster: TimelineEvent[]) => {
    const first = cluster[0].date;
    const from = isoToMs(first);
    const span = isoToMs(cluster[cluster.length - 1].date) - from;
    if (span === 0) return onMarkOpen(first);
    const pxPerDay = Math.min(PX_PER_DAY_MAX, size.width / 2 / (span / MS_PER_DAY));
    setAnchored(from + (span + MS_PER_DAY) / 2, size.width / 2, pxPerDay);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setSize({ width: r.width, height: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Зум колесом (non-passive). Ctrl+колесо — точный зум.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const delta = e.ctrlKey ? e.deltaY * 0.3 : e.deltaY;
      zoomAt(e.clientX - rect.left, delta);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // Горячие клавиши: +/- зум к центру, Home — к сегодня.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "Home") {
        e.preventDefault();
        centerToday();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomStep(1);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        zoomStep(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomStep, centerToday]);

  // Центрирование к событию из результатов поиска — со слоем, где оно видно.
  useEffect(() => {
    if (!focus || size.width <= 0) return;
    const period = isPeriod(focus);
    timelineLayerStore.set(period ? "periods" : "events");
    centerToMs(
      isoToMs(focus.date) + MS_PER_DAY / 2,
      period ? 0 : LOD_MIN_ZOOM[getSignificanceMeta(focus.significance).minLodRank],
    );
    const timer = setTimeout(() => timelineFocusStore.set(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [focus, centerToMs, size.width]);

  useEffect(() => () => timelineFocusStore.set(null), []);

  const pointerActive = useRef(false);
  const dragging = useRef(false);
  const lastX = useRef(0);
  const downX = useRef(0);
  const downY = useRef(0);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerActive.current = true;
    dragging.current = false;
    lastX.current = e.clientX;
    downX.current = e.clientX;
    downY.current = e.clientY;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerActive.current) return;
    if (!dragging.current) {
      const moved =
        Math.abs(e.clientX - downX.current) > CLICK_THRESHOLD_PX ||
        Math.abs(e.clientY - downY.current) > CLICK_THRESHOLD_PX;
      if (!moved) return;
      dragging.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.style.cursor = "grabbing";
    }
    const dx = e.clientX - lastX.current;
    lastX.current = e.clientX;
    panByPixels(dx);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerActive.current) return;
    const wasDragging = dragging.current;
    pointerActive.current = false;
    dragging.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    e.currentTarget.style.cursor = "grab";
    if (wasDragging || size.width <= 0 || (e.target as Element).closest("[data-event-id]")) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    let date = msToISO(xToMs(offsetX, viewport));
    if (date < TIMELINE_MIN_DATE) date = TIMELINE_MIN_DATE;
    if (date > TIMELINE_MAX_DATE) date = TIMELINE_MAX_DATE;

    onCreateAt(date);
  };

  const onPointerCancel = () => {
    pointerActive.current = false;
    dragging.current = false;
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full touch-none select-none overflow-hidden"
      style={{ cursor: "grab" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <GridCanvas viewport={viewport} width={size.width} height={size.height} lod={lod} today={today} />
      <AnimatePresence initial={false}>
        {layer === "events" ? (
          <EventLayer
            key="layer-events"
            events={events}
            marks={marks}
            viewport={viewport}
            width={size.width}
            height={size.height}
            lod={lod}
            filter={filter}
            highlightId={focus?.id ?? null}
            onEventClick={handleEventClick}
            onClusterClick={handleClusterClick}
            onMarkOpen={onMarkOpen}
            onMarkMenu={onMarkMenu}
          />
        ) : (
          <PeriodLayer
            key="layer-periods"
            events={events}
            viewport={viewport}
            width={size.width}
            height={size.height}
            filter={filter}
            highlightId={focus?.id ?? null}
            onEventClick={handleEventClick}
          />
        )}
      </AnimatePresence>
      <StickyContext viewport={viewport} width={size.width} lod={lod} containerRef={containerRef} />
      <LayerToggle />
      <TimelineControls
        onZoomIn={() => zoomStep(1)}
        onZoomOut={() => zoomStep(-1)}
        onToday={centerToday}
      />
    </div>
  );
}
