import type { Significance } from "@/lib/constants";
import type { TimelineEvent } from "@/db/queries/events";
import type { Mark } from "@/db/queries/marks";

export type EventFilter = {
  query: string;
  categoryIds: number[];
  significance: Significance[];
};

export const EMPTY_FILTER: EventFilter = {
  query: "",
  categoryIds: [],
  significance: [],
};

export function isFilterActive(filter: EventFilter): boolean {
  return (
    filter.query.trim() !== "" ||
    filter.categoryIds.length > 0 ||
    filter.significance.length > 0
  );
}

export const normalize = (text: string) => text.toLowerCase().replace(/ё/g, "е");

export function matchesFilter(event: TimelineEvent, filter: EventFilter): boolean {
  const query = normalize(filter.query.trim());
  if (query) {
    const inTitle = normalize(event.title).includes(query);
    const inDescription = normalize(event.description ?? "").includes(query);
    if (!inTitle && !inDescription) return false;
  }
  if (filter.categoryIds.length > 0) {
    const own = [event.category_id, event.category_parent_id];
    if (!filter.categoryIds.some((id) => own.includes(id))) return false;
  }
  if (filter.significance.length > 0) {
    if (!filter.significance.includes(event.significance as Significance)) return false;
  }
  return true;
}

// Отметки ищем по имени типа. Категории и значимость относятся к событиям —
// при активных таких фильтрах отметки скрываем (у них нет ни категории, ни уровня).
export function matchesMarkFilter(mark: Mark, filter: EventFilter): boolean {
  const query = normalize(filter.query.trim());
  if (query && !normalize(mark.type_name).includes(query)) return false;
  if (filter.categoryIds.length > 0) return false;
  if (filter.significance.length > 0) return false;
  return true;
}
