import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useBack } from "@/lib/back";
import { nudge } from "@/lib/nudge";

const WIDTH = 430;
const INSET = 12;
export const SHEET_SPACE = WIDTH + INSET;

let openSheets = 0;
const sheetListeners = new Set<() => void>();
const emitSheets = () => sheetListeners.forEach((l) => l());
const subscribeSheets = (l: () => void) => {
  sheetListeners.add(l);
  return () => sheetListeners.delete(l);
};

export function useAnySheetOpen() {
  return useSyncExternalStore(subscribeSheets, () => openSheets > 0);
}

const HeaderSlotContext = createContext<HTMLElement | null>(null);
const OverlayContext = createContext<HTMLElement | null>(null);
const GuardContext = createContext<((dirty: boolean) => void) | null>(null);

export function useSheetOverlay() {
  return useContext(OverlayContext);
}

export function useSheetGuard(dirty: boolean) {
  const setDirty = useContext(GuardContext);
  useEffect(() => {
    setDirty?.(dirty);
    return () => setDirty?.(false);
  }, [setDirty, dirty]);
}

export function SheetHeaderAction({ children }: { children: ReactNode }) {
  const slot = useContext(HeaderSlotContext);
  return slot ? createPortal(children, slot) : null;
}

export function SideSheet({
  open,
  onClose,
  title,
  glass,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  glass?: boolean;
  children: ReactNode;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [overlay, setOverlay] = useState<HTMLElement | null>(null);
  const panel = useRef<HTMLElement>(null);
  const dirty = useRef(false);
  const setDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);
  const onDismiss = useCallback(() => (dirty.current ? nudge(panel.current) : onClose()), [onClose]);
  useBack(open, onDismiss);

  useEffect(() => {
    if (!open) return;
    openSheets += 1;
    emitSheets();
    return () => {
      openSheets -= 1;
      emitSheets();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDismiss();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onDismiss]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className={`fixed inset-0 z-[80] transition-[background-color] duration-200 ${glass ? "bg-black/[0.28]" : "bg-[var(--rg-scrim)]"}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onMouseDown={onDismiss}
          />
          <motion.aside
            ref={panel}
            role="dialog"
            aria-modal="true"
            className={`fixed z-[81] flex flex-col rounded-4xl text-app-text ${glass ? "sheet-glass" : "bg-surface-1 shadow-2xl"}`}
            style={{ width: WIDTH, top: INSET, right: INSET, bottom: INSET }}
            initial={{ x: SHEET_SPACE }}
            animate={{ x: 0 }}
            exit={{ x: SHEET_SPACE }}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header className="flex shrink-0 items-center justify-between gap-3 px-7 pb-1 pt-6">
              <h2 className="text-xl font-bold tracking-tight text-app-text">{title}</h2>
              <div ref={setSlot} className="ml-auto flex items-center gap-2" />
              <button
                type="button"
                aria-label="Закрыть"
                onClick={onClose}
                className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-app-text/[0.09] text-app-text transition-[background-color,scale] duration-150 ease-[var(--rg-ease)] hover:bg-app-text/[0.16] active:scale-[0.96]"
              >
                <X size={20} strokeWidth={1.75} />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-7 pt-2 [scrollbar-gutter:stable] [&::-webkit-scrollbar-track]:mb-6">
              <HeaderSlotContext.Provider value={slot}>
                <OverlayContext.Provider value={overlay}>
                  <GuardContext.Provider value={setDirty}>{children}</GuardContext.Provider>
                </OverlayContext.Provider>
              </HeaderSlotContext.Provider>
            </div>
            <div ref={setOverlay} className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-4xl" />
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
