import { useCallback, useEffect, useRef } from "react";
import { animate } from "motion/react";
import { type Viewport, msToX, xToMs } from "@/lib/projection";
import {
  msToISO,
  isoToMs,
  formatYear,
  formatMonthShortRu,
  formatDayNum,
  formatWeekdayShortRu,
} from "@/lib/dates";
import { BIRTH_DATE } from "@/lib/constants";
import {
  eachYearStart,
  eachMonthStart,
  eachDayStart,
  eachWeekDivider,
  isJanuary,
} from "@/lib/ticks";
import { useResolvedTheme } from "@/lib/theme";
import type { Lod } from "./lod";

type GridColors = {
  line: string;
  text: string;
  muted: string;
  today: string;
  veil: string;
};

// Чтение CSS-переменных Trail: canvas реагирует на тему.
function readColors(): GridColors {
  const s = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    line: v("--ds-tile", "rgb(255 255 255 / 9%)"),
    text: v("--rg-text", "#ffffff"),
    muted: v("--rg-muted", "#9a9a9a"),
    today: v("--rg-amber", "#ffff1e"),
    veil: v("--ds-tile", "rgb(255 255 255 / 9%)"),
  };
}

const BIRTH_MS = isoToMs(BIRTH_DATE);
const AXIS_ALPHA = 0.26;
const LOD_FADE_S = 0.26;
const LABEL_DY = 34;
const SUBLABEL_DY = 49;
const DAYS_LABELS_END = 58;
const BOLD = "700 13px Gilroy, system-ui, sans-serif";
const PLAIN = "500 12px Gilroy, system-ui, sans-serif";

type DrawCtx = {
  ctx: CanvasRenderingContext2D;
  viewport: Viewport;
  axisY: number;
  fromMs: number;
  toMs: number;
  colors: GridColors;
};

function drawTick({ ctx, viewport, axisY, colors }: DrawCtx, ms: number, tickH: number): number {
  const x = Math.round(msToX(ms, viewport)) + 0.5;
  ctx.strokeStyle = colors.line;
  ctx.beginPath();
  ctx.moveTo(x, axisY - tickH);
  ctx.lineTo(x, axisY + tickH);
  ctx.stroke();
  return x;
}

function label({ ctx, axisY, colors }: DrawCtx, text: string, x: number, dy: number, bold = false) {
  ctx.font = bold ? BOLD : PLAIN;
  ctx.fillStyle = bold ? colors.text : colors.muted;
  ctx.fillText(text, x, axisY + dy);
}

function drawLodLayer(d: DrawCtx, lod: Lod, alpha: number) {
  if (alpha <= 0.001) return;
  const { ctx, viewport, fromMs, toMs } = d;
  ctx.globalAlpha = alpha;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  if (lod === "years") {
    const pxPerYear = viewport.pxPerDay * 365.25;
    const step = pxPerYear >= 46 ? 1 : pxPerYear >= 22 ? 5 : pxPerYear >= 11 ? 10 : pxPerYear >= 5 ? 25 : 50;
    const minorTicks = pxPerYear >= 11;
    for (const ms of eachYearStart(fromMs, toMs)) {
      const year = Number(formatYear(msToISO(ms)));
      const labeled = year % step === 0;
      if (!labeled && !minorTicks) continue;
      const x = drawTick(d, ms, labeled ? 10 : 7);
      if (labeled) label(d, String(year), x + 6, LABEL_DY, true);
    }
  } else if (lod === "months") {
    const step = viewport.pxPerDay * 30 >= 44 ? 1 : 3;
    for (const ms of eachMonthStart(fromMs, toMs)) {
      const iso = msToISO(ms);
      const jan = isJanuary(ms);
      const x = drawTick(d, ms, jan ? 10 : 7);
      if (jan) label(d, formatYear(iso), x + 6, LABEL_DY, true);
      if (new Date(ms).getUTCMonth() % step === 0) label(d, formatMonthShortRu(iso), x + 6, jan ? SUBLABEL_DY : LABEL_DY);
    }
  } else {
    const ppd = viewport.pxPerDay;
    for (const ms of eachMonthStart(fromMs, toMs)) {
      const iso = msToISO(ms);
      const x = drawTick(d, ms, 16);
      label(d, formatMonthShortRu(iso), x + 6, -LABEL_DY, true);
      if (isJanuary(ms)) label(d, formatYear(iso), x + 6, -SUBLABEL_DY, true);
    }
    for (const ms of eachWeekDivider(fromMs, toMs)) drawTick(d, ms, 12);
    ctx.textAlign = "center";
    for (const ms of eachDayStart(fromMs, toMs)) {
      const iso = msToISO(ms);
      const x = drawTick(d, ms, 5) + ppd / 2;
      if (ppd < 16 && new Date(ms).getUTCDay() !== 1) continue;
      ctx.font = "500 11px Gilroy, system-ui, sans-serif";
      ctx.fillStyle = d.colors.text;
      ctx.fillText(formatDayNum(iso), x, d.axisY + LABEL_DY);
      if (ppd >= 22) {
        ctx.font = "400 9px Gilroy, system-ui, sans-serif";
        ctx.fillStyle = d.colors.muted;
        ctx.fillText(formatWeekdayShortRu(iso), x, d.axisY + 48);
      }
    }
  }
  ctx.globalAlpha = 1;
}

type Transition = { from: Lod; to: Lod; progress: number };

type Props = {
  viewport: Viewport;
  width: number;
  height: number;
  lod: Lod;
  today: string;
};

export function GridCanvas({ viewport, width, height, lod, today }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const resolvedTheme = useResolvedTheme();

  const transitionRef = useRef<Transition | null>(null);
  const prevLodRef = useRef<Lod>(lod);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const rafRef = useRef(0);
  const drawRef = useRef<() => void>(() => {});

  // Полный кадр; пересоздаётся каждый рендер, замыкая актуальные пропсы и transitionRef.
  const draw = () => {
    const canvas = ref.current;
    if (!canvas || width <= 0 || height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const colors = readColors();
    const axisY = Math.round(height / 2);
    const verticals = lod === "days" ? [[0, axisY], [axisY + DAYS_LABELS_END, height]] : [[0, height]];
    const fromMs = xToMs(0, viewport);
    const toMs = xToMs(width, viewport);

    const cellShift = viewport.pxPerDay / 2;
    const todayMs = isoToMs(today);
    const birthX = msToX(BIRTH_MS, viewport) + cellShift;
    const todayX = msToX(todayMs, viewport) + cellShift;

    // Лёгкая вуаль вне «прожитой жизни» (прошлое до рождения и будущее).
    ctx.fillStyle = colors.veil;
    if (birthX > 0) ctx.fillRect(0, 0, Math.min(width, birthX), height);
    if (todayX < width) {
      const x0 = Math.max(0, todayX);
      ctx.fillRect(x0, 0, width - x0, height);
    }

    ctx.fillStyle = colors.text;
    ctx.globalAlpha = AXIS_ALPHA;
    ctx.fillRect(0, axisY - 1, width, 2);
    ctx.globalAlpha = 1;

    const d: DrawCtx = { ctx, viewport, axisY, fromMs, toMs, colors };
    const t = transitionRef.current;
    if (t) {
      drawLodLayer(d, t.from, 1 - t.progress);
      drawLodLayer(d, t.to, t.progress);
    } else {
      drawLodLayer(d, lod, 1);
    }

    if (birthX >= 0 && birthX <= width) {
      const bx = Math.round(birthX) + 0.5;
      ctx.strokeStyle = colors.muted;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (const [from, to] of verticals) {
        ctx.moveTo(bx, from);
        ctx.lineTo(bx, to);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (todayX >= 0 && todayX <= width) {
      ctx.fillStyle = colors.today;
      ctx.globalAlpha = 0.75;
      for (const [from, to] of verticals) ctx.fillRect(Math.round(todayX) - 1, from, 2, to - from);
      ctx.globalAlpha = 1;
    }
  };

  useEffect(() => {
    drawRef.current = draw;
  });

  const schedule = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => drawRef.current());
  }, []);

  useEffect(() => {
    schedule();
    return () => cancelAnimationFrame(rafRef.current);
  }, [viewport, width, height, today, resolvedTheme, schedule]);

  // Перерисовка при смене devicePixelRatio (перенос окна между мониторами).
  useEffect(() => {
    let mql: MediaQueryList | null = null;
    const onChange = () => {
      schedule();
      subscribe();
    };
    const subscribe = () => {
      const dpr = window.devicePixelRatio || 1;
      mql = window.matchMedia(`(resolution: ${dpr}dppx)`);
      mql.addEventListener("change", onChange, { once: true });
    };
    subscribe();
    return () => mql?.removeEventListener("change", onChange);
  }, [schedule]);

  // Смена LOD → кроссфейд уходящего и приходящего слоёв через motion animate.
  useEffect(() => {
    const from = prevLodRef.current;
    if (from === lod) return;
    prevLodRef.current = lod;
    controlsRef.current?.stop();
    transitionRef.current = { from, to: lod, progress: 0 };
    const controls = animate(0, 1, {
      duration: LOD_FADE_S,
      ease: "easeInOut",
      onUpdate: (p) => {
        const t = transitionRef.current;
        if (t) t.progress = p;
        schedule();
      },
      onComplete: () => {
        transitionRef.current = null;
        controlsRef.current = null;
        schedule();
      },
    });
    controlsRef.current = controls;
    return () => controls.stop();
  }, [lod, schedule]);

  return <canvas ref={ref} className="absolute inset-0" />;
}
