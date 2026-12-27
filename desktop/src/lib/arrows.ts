import type { KeyboardEvent } from "react";

export function arrows<T>(e: KeyboardEvent<HTMLElement>, list: T[], current: T, pick: (v: T) => void) {
  const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!step) return;
  e.preventDefault();
  const i = (list.indexOf(current) + step + list.length) % list.length;
  pick(list[i]);
  e.currentTarget.querySelectorAll<HTMLElement>("[role=tab], [role=radio]")[i]?.focus();
}
