import { ImageIcon } from "lucide-react";
import { EventMeta } from "@/components/events/EventMeta";
import { eventSurface } from "@/components/events/useEventSurface";
import { GlassCard } from "@/components/ui/GlassCard";
import { PLAIN_COLOR } from "@/components/ui/Glass";
import { formatFullRu } from "@/lib/dates";
import { dateTerm } from "@/lib/duration";
import { resolveIconOrNull } from "@/lib/icons";
import type { TimelineEvent } from "@/db/queries/events";

export function TrackingCard({
  event,
  highlight,
  onClick,
}: {
  event: TimelineEvent;
  highlight?: boolean;
  onClick: (event: TimelineEvent) => void;
}) {
  return (
    <GlassCard
      title={event.title}
      photo={event.cover}
      color={event.category_color ?? PLAIN_COLOR}
      icon={resolveIconOrNull(event.category_icon) ?? ImageIcon}
      meta={<EventMeta event={event} date={formatFullRu(event.date)} />}
      term={dateTerm(event.date)}
      accent={highlight}
      onClick={() => onClick(event)}
      {...eventSurface(event.id)}
    />
  );
}
