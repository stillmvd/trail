import { useSyncExternalStore } from "react";
import { todayISO } from "./dates";

// Один секундный тикер на всё приложение: переход дня в полночь.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  timer ??= setInterval(() => listeners.forEach((l) => l()), 1000);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

// Реактивный сегодняшний день: значение стабильно в пределах суток,
// подписчик ререндерится только при смене даты в полночь.
export function useTodayISO(): string {
  return useSyncExternalStore(subscribe, todayISO, todayISO);
}
