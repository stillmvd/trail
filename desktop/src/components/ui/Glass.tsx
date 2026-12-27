import { createElement, useEffect, useRef, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { mountGlass, SHAPES, type GlassShape } from "@/lib/glass/engine";
import { glassHoverStore, glassKindStore, type GlassKind } from "@/lib/glass/settings";
import type { Term as TermValue } from "@/lib/duration";
import { DropHint } from "./DropHint";
import { MediaImg } from "./MediaImg";

export const PLAIN_COLOR = "#6a6a6a";

export type GlassPhoto = { photo: string | null; color: string; icon: LucideIcon };

const FIT = "pointer-events-none h-full w-full object-cover object-[50%_30%]";

export function Glass({
  shape,
  photo,
  src,
  full,
  color,
  icon,
  kind,
  slot = "aspect-[4/3]",
  iconSize = 56,
  children,
}: GlassPhoto & {
  shape: GlassShape;
  src?: string;
  full?: boolean;
  kind?: GlassKind;
  slot?: string;
  iconSize?: number;
  children?: ReactNode;
}) {
  const body = useRef<HTMLSpanElement>(null);
  const frame = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const chosen = glassKindStore.use();
  const hover = glassHoverStore.use();
  const glass = kind ?? chosen;
  const { rim, outerR, innerR, plate } = SHAPES[shape];

  useEffect(
    () =>
      mountGlass({
        host: body.current!.parentElement!,
        body: body.current!,
        slot: frame.current!,
        canvas: canvas.current!,
        shape,
        kind: glass,
        hover,
        color,
      }),
    [shape, glass, hover, color, photo, src],
  );

  return (
    <span ref={body} className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col">
      {(shape === "card" || shape === "tile") && <span aria-hidden className="glass-glow" />}
      {plate && (
        <span aria-hidden className="glass-plain absolute inset-0 bg-plate shadow-plate" style={{ borderRadius: outerR }} />
      )}
      <canvas ref={canvas} aria-hidden className="glass-canvas pointer-events-none absolute inset-0 h-full w-full" />
      <span
        ref={frame}
        aria-hidden
        className={`relative grid shrink-0 place-items-center overflow-hidden text-white ${slot}`}
        style={plate ? { margin: `${rim}px ${rim}px 0`, borderRadius: innerR } : { borderRadius: outerR }}
      >
        <span className="glass-plain absolute inset-0" style={{ background: color }}>
          {src ? (
            <img src={src} alt="" crossOrigin="anonymous" className={FIT} />
          ) : (
            photo && <MediaImg path={photo} cors full={full} lazy={!full} className={FIT} />
          )}
        </span>
        {!photo && !src && createElement(icon, { size: iconSize, strokeWidth: 1.5, className: "relative" })}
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
