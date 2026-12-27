import { createElement, useEffect, useRef, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { mountGlass, type GlassShape } from "@/lib/glass/engine";
import { glassHoverStore, glassKindStore, type GlassKind } from "@/lib/glass/settings";
import type { Term as TermValue } from "@/lib/duration";
import { DropHint } from "./DropHint";
import { MediaImg } from "./MediaImg";

export const PLAIN_COLOR = "#6a6a6a";

export type GlassPhoto = { photo: string | null; color: string; icon: LucideIcon };

const PHOTO: Record<GlassShape, { plain: string; slot: string }> = {
  card: { plain: "inset-x-2 top-2 aspect-[4/3] rounded-3xl", slot: "mx-2 mt-2 aspect-[4/3] rounded-3xl" },
  photo: { plain: "inset-0", slot: "aspect-video rounded-4xl" },
};

export function Glass({
  shape,
  photo,
  color,
  icon,
  kind,
  children,
}: GlassPhoto & { shape: GlassShape; kind?: GlassKind; children?: ReactNode }) {
  const body = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const chosen = glassKindStore.use();
  const hover = glassHoverStore.use();
  const glass = kind ?? chosen;

  useEffect(
    () =>
      mountGlass({
        host: body.current!.parentElement!,
        body: body.current!,
        canvas: canvas.current!,
        shape,
        kind: glass,
        hover,
        color,
      }),
    [shape, glass, hover, color, photo],
  );

  return (
    <span ref={body} className="relative isolate flex min-w-0 flex-1 flex-col">
      {shape === "card" && <span aria-hidden className="glass-glow" />}
      <span aria-hidden className="glass-plain absolute inset-0 overflow-hidden rounded-4xl bg-surface-1">
        <span className={`absolute overflow-hidden ${PHOTO[shape].plain}`} style={{ background: color }}>
          {photo && (
            <MediaImg
              path={photo}
              cors
              full={shape === "photo"}
              lazy={shape === "card"}
              className="h-full w-full object-cover object-[50%_30%]"
            />
          )}
        </span>
      </span>
      <canvas ref={canvas} aria-hidden className="glass-canvas pointer-events-none absolute inset-0 h-full w-full" />
      <span
        aria-hidden
        className={`relative grid shrink-0 place-items-center overflow-hidden text-white ${PHOTO[shape].slot}`}
      >
        {!photo && createElement(icon, { size: 56, strokeWidth: 1.5 })}
        <DropHint />
      </span>
      {children}
    </span>
  );
}

export function Term({ term, accent, className = "" }: { term: TermValue; accent?: boolean; className?: string }) {
  return (
    <span className={`font-bold leading-[1.15] tracking-[-0.02em] tabular-nums ${accent ? "text-accent-ink" : ""} ${className}`}>
      {term.pre && <span className="text-[0.7em] font-medium text-app-text/80">{term.pre} </span>}
      {term.value}
    </span>
  );
}

export const keepNumbers = (text: string) => text.replace(/(\d) (?=\d{3}(\D|$))/g, "$1\u00a0");
