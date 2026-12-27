import { ImageIcon } from "lucide-react";
import { motion } from "motion/react";
import { eventSurface } from "@/components/events/useEventSurface";
import { PLAIN_COLOR } from "@/components/ui/Glass";
import { GlassCard } from "@/components/ui/GlassCard";
import type { TimelineEvent } from "@/db/queries/events";
import { CARD_WIDTH, type Side } from "./cards";

export function PinCard({
  event,
  date,
  x,
  axisY,
  side,
  from,
  offset,
  onOpen,
}: {
  event: TimelineEvent;
  date: string;
  x: number;
  axisY: number;
  side: Side;
  from: number;
  offset: number;
  onOpen: (event: TimelineEvent) => void;
}) {
  return (
    <motion.div
      className="absolute"
      style={{ left: x, top: axisY }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <span
        className={`absolute -left-px w-0.5 from-muted to-transparent opacity-55 ${side < 0 ? "bg-linear-to-t" : "bg-linear-to-b"}`}
        style={{ [side < 0 ? "bottom" : "top"]: from, height: offset - from }}
      />
      <div
        className="pointer-events-auto absolute grid -translate-x-1/2"
        style={{ [side < 0 ? "bottom" : "top"]: offset, width: CARD_WIDTH }}
      >
        <GlassCard
          size="pin"
          title={event.title}
          meta={date}
          photo={event.cover}
          color={event.category_color ?? PLAIN_COLOR}
          icon={ImageIcon}
          onClick={() => onOpen(event)}
          {...eventSurface(event.id)}
        />
      </div>
    </motion.div>
  );
}
