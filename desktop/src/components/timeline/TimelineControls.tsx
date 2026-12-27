import { Plus, Minus, CalendarClock } from "lucide-react";

const BTN =
  "plate-float grid h-11 w-11 cursor-pointer place-items-center rounded-full text-app-text transition-[background-color,scale] duration-150 ease-[var(--rg-ease)] hover:bg-plate-hi active:scale-[0.96]";

export function TimelineControls({
  onZoomIn,
  onZoomOut,
  onToday,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToday: () => void;
}) {
  return (
    <div
      className="absolute bottom-6 right-24 z-30 flex items-center gap-2"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      <button type="button" aria-label="Отдалить" className={BTN} onClick={onZoomOut}>
        <Minus size={18} strokeWidth={1.75} />
      </button>
      <button type="button" aria-label="Приблизить" className={BTN} onClick={onZoomIn}>
        <Plus size={18} strokeWidth={1.75} />
      </button>
      <button type="button" aria-label="К сегодня" className={BTN} onClick={onToday}>
        <CalendarClock size={18} strokeWidth={1.75} />
      </button>
    </div>
  );
}
