import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import { listAllEvents } from "@/db/queries/loaders";
import { listPeople } from "@/db/queries/people";
import type { TimelineEvent } from "@/db/queries/events";
import { modeStore } from "@/lib/mode";
import { mediaSrc, thumbSrc } from "@/lib/paths";
import { useResolvedTheme } from "@/lib/theme";
import { isPeriod, timelineLayerStore } from "@/lib/timelineLayer";
import { useQuery } from "@/lib/useQuery";

const W = 160;
const H = 134;
const FADE = { duration: 0.6 };
const FILTER = {
  dark: "blur(8px) saturate(2.1) brightness(1.2)",
  light: "blur(8px) saturate(2.4) brightness(1.35)",
};
const SPOTS: { style: CSSProperties; opacity: number }[] = [
  { style: { left: "-34%", top: "-58%", width: "96%", height: "128%" }, opacity: 0.62 },
  { style: { right: "-36%", bottom: "-66%", width: "100%", height: "132%" }, opacity: 0.5 },
];

function paint(canvas: HTMLCanvasElement, image: HTMLImageElement, filter: string) {
  const x = canvas.getContext("2d")!;
  const k = Math.max(W / image.naturalWidth, H / image.naturalHeight);
  const w = image.naturalWidth * k;
  const h = image.naturalHeight * k;
  x.clearRect(0, 0, W, H);
  x.filter = filter;
  x.drawImage(image, (W - w) * 0.5, (H - h) * 0.4, w, h);
  x.filter = "none";
  const fade = x.createRadialGradient(0, 0, 0, 0, 0, 1);
  fade.addColorStop(0.1, "#000");
  fade.addColorStop(1, "transparent");
  x.globalCompositeOperation = "destination-in";
  x.setTransform(W / 2, 0, 0, H / 2, W / 2, H / 2);
  x.fillStyle = fade;
  x.fillRect(-1, -1, 2, 2);
  x.resetTransform();
  x.globalCompositeOperation = "source-over";
}

function Spot({ path, style, opacity }: { path: string; style: CSSProperties; opacity: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const theme = useResolvedTheme();

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      if (!ref.current) return;
      paint(ref.current, image, FILTER[theme]);
      setReady(true);
    };
    image.onerror = () => {
      image.onerror = null;
      image.src = mediaSrc(path);
    };
    image.src = thumbSrc(path);
    return () => {
      image.onload = image.onerror = null;
    };
  }, [path, theme]);

  return (
    <motion.canvas
      ref={ref}
      width={W}
      height={H}
      className="absolute"
      style={style}
      initial={{ opacity: 0 }}
      animate={{ opacity: ready ? opacity : 0 }}
      exit={{ opacity: 0 }}
      transition={FADE}
    />
  );
}

function usePhotos() {
  const mode = modeStore.use();
  const layer = timelineLayerStore.use();
  const { data: events } = useQuery(listAllEvents);
  const { data: people } = useQuery(listPeople);

  return useMemo(() => {
    const covers = (fits: (e: TimelineEvent) => boolean) =>
      (events ?? []).filter((e) => e.cover && fits(e)).map((e) => e.cover!).reverse();
    const own =
      mode === "birthdays"
        ? (people ?? []).flatMap((p) => p.photo ?? [])
        : mode === "tracking"
          ? covers((e) => e.track === 1)
          : mode === "timeline"
            ? covers(layer === "periods" ? isPeriod : (e) => e.significance > 1)
            : [];
    return [...new Set([...own, ...covers(() => true)])].slice(0, SPOTS.length);
  }, [mode, layer, events, people]);
}

export function Backdrop() {
  const photos = usePhotos();
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <AnimatePresence>
        {photos.map((path, i) => (
          <Spot key={`${i}:${path}`} path={path} {...SPOTS[i]} />
        ))}
      </AnimatePresence>
    </div>
  );
}
