import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useBack } from "@/lib/back";
import { nudge } from "@/lib/nudge";
import { Overlay } from "./Overlay";

export function Dialog({
  open,
  onClose,
  title,
  width = 460,
  zIndex = 90,
  canDismiss,
  escapeCapture = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  width?: number;
  zIndex?: number;
  canDismiss?: () => boolean;
  escapeCapture?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const onDismiss = useCallback(() => {
    if (!canDismiss || canDismiss()) return onClose();
    nudge(panel.current);
  }, [canDismiss, onClose]);

  useBack(open, onDismiss);

  useEffect(() => {
    if (!open) return;
    const target = escapeCapture ? window : document;
    const onKey = (e: Event) => {
      if ((e as KeyboardEvent).key !== "Escape") return;
      if (escapeCapture) e.stopPropagation();
      onDismiss();
    };
    target.addEventListener("keydown", onKey, escapeCapture);
    return () => target.removeEventListener("keydown", onKey, escapeCapture);
  }, [open, onDismiss, escapeCapture]);

  return (
    <Overlay open={open} width={width} zIndex={zIndex} panel={panel} onDismiss={onDismiss} className="max-h-[85vh]">
      {title && (
        <header className="flex shrink-0 items-center justify-between gap-3 px-7 pb-3 pt-6">
          <h2 className="text-xl font-bold tracking-tight text-app-text">{title}</h2>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={onClose}
            className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-surface-2 text-app-text transition-[background-color,scale] duration-150 ease-[var(--rg-ease)] hover:bg-surface-3 active:scale-[0.96]"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </header>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-7">{children}</div>
    </Overlay>
  );
}
