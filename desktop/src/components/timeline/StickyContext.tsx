import { useEffect, useState, type RefObject } from "react";
import { type Viewport, xToMs } from "@/lib/projection";
import { formatFullRu, formatRu, msToISO } from "@/lib/dates";
import type { Lod } from "./lod";

export function StickyContext({
  viewport,
  width,
  lod,
  containerRef,
}: {
  viewport: Viewport;
  width: number;
  lod: Lod;
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  const [cursorX, setCursorX] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onMove = (e: PointerEvent) => setCursorX(e.clientX - el.getBoundingClientRect().left);
    const onLeave = () => setCursorX(null);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [containerRef]);

  if (width <= 0) return null;
  const from = msToISO(xToMs(0, viewport));
  const to = msToISO(xToMs(width, viewport));
  const span = (len: number, text: (iso: string) => string) =>
    from.slice(0, len) === to.slice(0, len) ? text(from) : `${text(from)} – ${text(to)}`;

  return (
    <div className="plate-float pointer-events-none absolute bottom-6 left-28 z-30 flex h-11 items-center gap-2 rounded-full px-[18px] text-sm">
      <span className="font-bold text-app-text">{span(4, (iso) => iso.slice(0, 4))}</span>
      {lod !== "years" && <span className="text-muted">{span(7, (iso) => formatRu(iso, "LLLL"))}</span>}
      {cursorX !== null && <span className="ml-1.5 text-app-text max-xl:hidden">{formatFullRu(msToISO(xToMs(cursorX, viewport)))}</span>}
    </div>
  );
}
