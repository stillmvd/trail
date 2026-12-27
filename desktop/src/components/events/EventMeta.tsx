import { PLAIN_COLOR } from "@/components/ui/Glass";
import type { TimelineEvent } from "@/db/queries/events";

export function CategoryTag({ event }: { event: TimelineEvent }) {
  if (!event.category_name) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span
        aria-hidden
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ background: event.category_color ?? PLAIN_COLOR }}
      />
      <span className="truncate">{event.category_name}</span>
    </span>
  );
}

export function EventMeta({ event, date }: { event: TimelineEvent; date: string }) {
  return (
    <>
      <span className="whitespace-nowrap">{date}</span>
      <CategoryTag event={event} />
    </>
  );
}
