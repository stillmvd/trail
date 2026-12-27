import { ImageIcon } from "lucide-react";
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
      meta={
        <>
          <span className="whitespace-nowrap">{formatFullRu(event.date)}</span>
          {event.category_name && (
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: event.category_color ?? PLAIN_COLOR }}
              />
              <span className="truncate">{event.category_name}</span>
            </span>
          )}
        </>
      }
      term={dateTerm(event.date)}
      accent={highlight}
      onClick={() => onClick(event)}
      {...eventSurface(event.id)}
    />
  );
}
