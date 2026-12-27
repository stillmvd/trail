import { addMonths, differenceInCalendarDays, differenceInCalendarMonths, parseISO } from "date-fns";
import { todayISO, toISO } from "./dates";

export type PluralForms = [one: string, few: string, many: string];

export const YEARS: PluralForms = ["год", "года", "лет"];
export const MONTHS: PluralForms = ["месяц", "месяца", "месяцев"];
export const DAYS: PluralForms = ["день", "дня", "дней"];

export function pluralRu(n: number, [one, few, many]: PluralForms): string {
  const abs = Math.abs(n) % 100;
  const tail = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (tail > 1 && tail < 5) return few;
  if (tail === 1) return one;
  return many;
}

export const unit = (n: number, forms: PluralForms) => `${n} ${pluralRu(n, forms)}`;
export const eventsWord = (n: number) => unit(n, ["событие", "события", "событий"]);

export function isFuture(dateISO: string): boolean {
  return dateISO > todayISO();
}

export function isPast(dateISO: string): boolean {
  return dateISO <= todayISO();
}

/** Разница в годах, месяцах и днях между двумя датами (from ≤ to). Только ненулевые единицы. */
export function ymdParts(fromISO: string, toISO: string): string[] {
  const from = parseISO(fromISO);
  const to = parseISO(toISO);
  let months = differenceInCalendarMonths(to, from);
  if (addMonths(from, months) > to) months -= 1;
  const years = Math.floor(months / 12);
  const days = differenceInCalendarDays(to, addMonths(from, months));
  return [
    years && unit(years, YEARS),
    months % 12 && unit(months % 12, MONTHS),
    days && unit(days, DAYS),
  ].filter((part) => typeof part === "string");
}

export type Term = { pre?: string; value: string };

export const termOf = (parts: string[]) =>
  parts
    .slice(0, 2)
    .map((part) => part.replace(" ", "\u00a0"))
    .join(" ") || "Сегодня";

export function dateTerm(dateISO: string): Term {
  const today = todayISO();
  return dateISO > today
    ? { pre: "через", value: termOf(ymdParts(today, dateISO)) }
    : { value: termOf(ymdParts(dateISO, today)) };
}

export function totalDaysCount(dateISO: string): number {
  return Math.abs(differenceInCalendarDays(parseISO(dateISO), parseISO(todayISO())));
}

export const daysLabel = (n: number) => `${n.toLocaleString("ru-RU")} ${pluralRu(n, DAYS)}`;

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

// 29 февраля в невисокосный год отмечаем 28-го.
export function anniversaryInYear(origin: Date, year: number): Date {
  const month = origin.getMonth();
  const day = origin.getDate();
  if (month === 1 && day === 29 && !isLeapYear(year)) return new Date(year, 1, 28);
  return new Date(year, month, day);
}

/** Ближайшая будущая годовщина прошлого события: какая по счёту и сколько дней до неё. */
export function nextAnniversary(dateISO: string): { ordinal: number; daysUntil: number } | null {
  const origin = parseISO(dateISO);
  const today = parseISO(todayISO());
  if (differenceInCalendarDays(today, origin) < 0) return null;

  let year = today.getFullYear();
  if (differenceInCalendarDays(anniversaryInYear(origin, year), today) < 0) year += 1;

  return {
    ordinal: year - origin.getFullYear(),
    daysUntil: differenceInCalendarDays(anniversaryInYear(origin, year), today),
  };
}

export function anniversaryAhead(dateISO: string): { ordinal: number; daysUntil: number } | null {
  const a = nextAnniversary(dateISO);
  if (!a || a.ordinal > 0) return a;
  const origin = parseISO(dateISO);
  return {
    ordinal: 1,
    daysUntil: differenceInCalendarDays(anniversaryInYear(origin, origin.getFullYear() + 1), parseISO(todayISO())),
  };
}

/**
 * Ближайшая годовщина даты (включая сегодня) как ISO + её порядковый номер.
 * В отличие от nextAnniversary, не требует, чтобы origin была в прошлом.
 */
export function upcomingAnniversary(dateISO: string): { iso: string; ordinal: number } {
  const origin = parseISO(dateISO);
  const today = parseISO(todayISO());
  let year = today.getFullYear();
  if (differenceInCalendarDays(anniversaryInYear(origin, year), today) < 0) year += 1;
  return { iso: toISO(anniversaryInYear(origin, year)), ordinal: year - origin.getFullYear() };
}
