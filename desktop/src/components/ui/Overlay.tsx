import type { KeyboardEventHandler, ReactNode, Ref } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";

const FADE = { hidden: { opacity: 0 }, shown: { opacity: 1 } };
const POP = { hidden: { opacity: 0, scale: 0.96, y: 8 }, shown: { opacity: 1, scale: 1, y: 0 } };

export function Overlay({
  open,
  width,
  zIndex,
  top,
  label,
  className = "",
  panel,
  onDismiss,
  onKeyDown,
  children,
}: {
  open: boolean;
  width: number;
  zIndex: number;
  top?: boolean;
  label?: string;
  className?: string;
  panel?: Ref<HTMLDivElement>;
  onDismiss: () => void;
  onKeyDown?: KeyboardEventHandler;
  children: ReactNode;
}) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className={`fixed inset-0 grid justify-items-center ${top ? "content-start px-4 pt-24" : "place-items-center p-6"}`}
          style={{ zIndex }}
          initial="hidden"
          animate="shown"
          exit="hidden"
          onMouseDown={onDismiss}
        >
          <motion.div
            variants={FADE}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 bg-[var(--rg-scrim)]"
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className={`sheet-glass relative flex w-full flex-col rounded-4xl text-app-text ${className}`}
            style={{ maxWidth: width }}
            variants={POP}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={onKeyDown}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
