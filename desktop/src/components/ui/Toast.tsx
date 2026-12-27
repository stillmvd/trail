import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { AlertCircle, Check, Info, Plus, X } from "lucide-react";
import { SHEET_SPACE, useAnySheetOpen } from "./SideSheet";
import { FAB_SIZE, useCornerFab } from "./cornerFab";

type ToastType = "success" | "error" | "info";

type ToastItem = { id: number; type: ToastType; message: string };

const ToastContext = createContext<{ show: (message: string, type?: ToastType) => void } | null>(
  null,
);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

const META = {
  error: { icon: AlertCircle, color: "var(--rg-rust)" },
  info: { icon: Info, color: "var(--ds-accent-ink)" },
};

const LIFE_MS = 3200;
const MARGIN = 24;
const MOVE = { type: "spring" as const, duration: 0.3, bounce: 0 };
const SLIDE = { type: "spring" as const, duration: 0.45, bounce: 0 };
const TUCK = { type: "spring" as const, duration: 0.32, bounce: 0 };

const head: Variants = {
  hidden: (fromFab: boolean) => (fromFab ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.8 }),
  show: { opacity: 1, scale: 1, transition: MOVE },
  gone: (fromFab: boolean) =>
    fromFab ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.8, transition: { ...MOVE, delay: 0.16 } },
};
const body: Variants = {
  hidden: (fromFab: boolean) => ({ x: "100%", opacity: fromFab ? 1 : 0 }),
  show: { x: 0, opacity: 1, transition: SLIDE },
  gone: (fromFab: boolean) => ({ x: "100%", opacity: fromFab ? 1 : 0, transition: TUCK }),
};
const text: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.2, delay: 0.12 } },
  gone: { opacity: 0, transition: { duration: 0.12 } },
};
const plus: Variants = {
  hidden: { opacity: 1, rotate: 0, scale: 1 },
  show: { opacity: 0, rotate: 90, scale: 0.5, transition: MOVE },
  gone: { opacity: 1, rotate: 0, scale: 1, transition: { ...MOVE, delay: 0.1 } },
};
const check: Variants = {
  hidden: { opacity: 0, rotate: -90, scale: 0.5 },
  show: { opacity: 1, rotate: 0, scale: 1, transition: MOVE },
  gone: (fromFab: boolean) =>
    fromFab ? { opacity: 0, rotate: -90, scale: 0.5, transition: { ...MOVE, delay: 0.1 } } : { opacity: 1 },
};

function SuccessPill({ message, fromFab }: { message: string; fromFab: boolean }) {
  return (
    <motion.div
      custom={fromFab}
      initial="hidden"
      animate="show"
      exit="gone"
      className="absolute bottom-0 right-0 flex h-14 overflow-hidden rounded-full text-ink"
    >
      <motion.div variants={body} custom={fromFab} className="-mr-7 flex items-center rounded-l-full bg-amber pl-6 pr-7">
        <motion.span variants={text} className="max-w-md truncate text-[15px] font-semibold">
          {message}
        </motion.span>
      </motion.div>
      <motion.div
        variants={head}
        custom={fromFab}
        className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full bg-amber *:col-start-1 *:row-start-1"
      >
        {fromFab && (
          <motion.span variants={plus}>
            <Plus size={24} strokeWidth={1.75} />
          </motion.span>
        )}
        <motion.span variants={check} custom={fromFab}>
          <Check size={24} strokeWidth={1.75} />
        </motion.span>
      </motion.div>
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const sheetOpen = useAnySheetOpen();
  const fromFab = useCornerFab() !== null;
  const idRef = useRef(0);

  const show = useCallback((message: string, type: ToastType = "info") => {
    const id = ++idRef.current;
    setToasts((prev) => [...prev.filter((t) => type !== "success" || t.type !== "success"), { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), LIFE_MS);
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  const dismiss = (id: number) => setToasts((prev) => prev.filter((t) => t.id !== id));

  const success = toasts.find((t) => t.type === "success");
  const right = sheetOpen ? SHEET_SPACE + MARGIN : MARGIN;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <>
          <motion.div
            role="status"
            className="pointer-events-none fixed bottom-6 z-[100]"
            initial={false}
            animate={{ right }}
            transition={sheetOpen ? MOVE : { duration: 0 }}
          >
            <AnimatePresence custom={fromFab}>
              {success && <SuccessPill key={success.id} message={success.message} fromFab={fromFab} />}
            </AnimatePresence>
          </motion.div>
          <motion.div
            role="alert"
            className="pointer-events-none fixed z-[100] flex flex-col items-end gap-2"
            initial={false}
            animate={{ right, bottom: fromFab || success ? MARGIN + FAB_SIZE + 12 : MARGIN }}
            transition={MOVE}
          >
            <AnimatePresence>
              {toasts.map((t) => {
                if (t.type === "success") return null;
                const { icon: Icon, color } = META[t.type];
                return (
                  <motion.div
                    key={t.id}
                    layout
                    initial={{ opacity: 0, y: 16, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={MOVE}
                    className="pointer-events-auto flex items-center gap-3 rounded-full bg-surface-2 py-2.5 pl-2.5 pr-4 text-sm text-app-text shadow-lg"
                  >
                    <span
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full"
                      style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                    >
                      <Icon size={18} />
                    </span>
                    <span className="max-w-xs text-pretty font-medium">{t.message}</span>
                    <button
                      type="button"
                      aria-label="Закрыть уведомление"
                      onClick={() => dismiss(t.id)}
                      className="relative ml-1 shrink-0 cursor-pointer opacity-70 transition-[opacity,scale] duration-150 ease-[var(--rg-ease)] before:absolute before:left-1/2 before:top-1/2 before:h-10 before:w-10 before:-translate-x-1/2 before:-translate-y-1/2 before:content-[''] hover:opacity-100 active:scale-[0.96]"
                    >
                      <X size={16} />
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>
        </>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}
