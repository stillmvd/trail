import { eventSurface } from "@/components/events/useEventSurface";
import { createElement, useEffect, useRef, useState, type CSSProperties } from "react";
import { Search, X } from "lucide-react";
import { resolveIcon } from "@/lib/icons";
import { SIGNIFICANCE_LIST } from "@/lib/significance";
import { SignificanceIcon } from "@/components/ui/SignificanceIcon";
import { Button } from "@/components/ui/Button";
import { Overlay } from "@/components/ui/Overlay";
import { formatFullRu, formatDayMonthRu } from "@/lib/dates";
import { EMPTY_FILTER, isFilterActive, matchesFilter, type EventFilter } from "@/lib/filter";
import type { Significance } from "@/lib/constants";
import type { CategoryNode } from "@/db/queries/categories";
import type { TimelineEvent } from "@/db/queries/events";
import { useBack } from "@/lib/back";
import { tooltip } from "@/components/ui/Tooltip";

const MAX_RESULTS = 8;

export function SearchPanel({
  open,
  filter,
  categories,
  events,
  onFilterChange,
  onSelectResult,
  onClose,
}: {
  open: boolean;
  filter: EventFilter;
  categories: CategoryNode[];
  events: TimelineEvent[];
  onFilterChange: (filter: EventFilter) => void;
  onSelectResult: (event: TimelineEvent) => void;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [allFor, setAllFor] = useState<string | null>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useBack(open, onClose);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        onClose();
      }
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  const flatCategories = categories.flatMap((c) => [c, ...c.children]);

  const toggleCategory = (id: number) => {
    const categoryIds = filter.categoryIds.includes(id)
      ? filter.categoryIds.filter((x) => x !== id)
      : [...filter.categoryIds, id];
    onFilterChange({ ...filter, categoryIds });
  };

  const toggleSignificance = (level: Significance) => {
    const significance = filter.significance.includes(level)
      ? filter.significance.filter((x) => x !== level)
      : [...filter.significance, level];
    onFilterChange({ ...filter, significance });
  };

  const active = isFilterActive(filter);

  const query = filter.query.trim();
  const matched = query ? events.filter((e) => matchesFilter(e, filter)) : [];
  matched.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
  const results = allFor === query ? matched : matched.slice(0, MAX_RESULTS);

  return (
    <Overlay top open={open} label="Поиск" width={568} zIndex={70} onDismiss={onClose} className="gap-3.5 p-5">
      <div className="flex items-center gap-2.5 rounded-full bg-surface-2 pl-4 pr-2">
        <Search size={18} strokeWidth={1.75} className="shrink-0 text-muted" />
        <input
          ref={inputRef}
          type="text"
          name="timeline-search"
          aria-label="Поиск событий"
          value={filter.query}
          onChange={(e) => onFilterChange({ ...filter, query: e.target.value })}
          placeholder="Поиск по названию и описанию…"
          className="h-[46px] flex-1 bg-transparent text-[15px] font-medium text-app-text outline-none placeholder:text-muted"
        />
        <button
          type="button"
          aria-label={filter.query ? "Очистить запрос" : "Закрыть"}
          {...tooltip(filter.query ? "Очистить запрос" : "Закрыть", "bottom")}
          onClick={() => {
            if (filter.query) {
              onFilterChange({ ...filter, query: "" });
              inputRef.current?.focus();
            } else {
              onClose();
            }
          }}
          className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted transition-[background-color,color,scale] duration-150 ease-[var(--rg-ease)] hover:bg-surface-3 hover:text-app-text active:scale-[0.96]"
        >
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>

      {query && (
        <div>
          {results.length === 0 ? (
            <div className="px-3 py-4 text-center text-sm text-muted">
              Ничего не найдено.
            </div>
          ) : (
            <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
              {results.map((event) => (
                <li key={event.id}>
                  <button
                    type="button"
                    onClick={() => onSelectResult(event)}
                    {...eventSurface(event.id)}
                    className="flex h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-full px-3.5 text-left transition-colors hover:bg-surface-2"
                  >
                    {createElement(resolveIcon(event.category_icon), {
                      size: 16,
                      className: `shrink-0 ${event.category_color ? "text-tint" : ""}`,
                      style: { "--tint": event.category_color } as CSSProperties,
                    })}
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-app-text">
                      {event.title}
                    </span>
                    <span className="shrink-0 text-[12.5px] text-muted">
                      {event.end_date
                        ? `${formatDayMonthRu(event.date)} – ${formatFullRu(event.end_date)}`
                        : formatFullRu(event.date)}
                    </span>
                  </button>
                </li>
              ))}
              {matched.length > results.length && (
                <li>
                  <button
                    type="button"
                    onClick={() => setAllFor(query)}
                    className="w-full cursor-pointer rounded-full px-3 py-2 text-center text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-app-text"
                  >
                    Показать все ({matched.length})
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      <div>
        <h3 className="mb-2.5 pl-1 text-[13px] font-bold text-app-text">Категории</h3>
        <div className="flex flex-wrap gap-1.5">
          {flatCategories.map((cat) => {
            const on = filter.categoryIds.includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleCategory(cat.id)}
                className={`inline-flex h-[34px] cursor-pointer items-center gap-1.5 rounded-full pl-3 pr-3.5 text-[13px] font-medium text-app-text transition-[background-color,scale] duration-150 ease-[var(--rg-ease)] active:scale-[0.96] ${
                  on ? "bg-surface-active" : "bg-surface-2 hover:bg-surface-3"
                }`}
              >
                {createElement(resolveIcon(cat.icon), {
                  size: 14,
                  className: "text-tint",
                  style: { "--tint": cat.color } as CSSProperties,
                })}
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="mb-2.5 pl-1 text-[13px] font-bold text-app-text">Значимость</h3>
        <div className="flex flex-wrap gap-1.5">
          {SIGNIFICANCE_LIST.map((meta) => {
            const on = filter.significance.includes(meta.level);
            return (
              <button
                key={meta.level}
                type="button"
                aria-pressed={on}
                onClick={() => toggleSignificance(meta.level)}
                className={`inline-flex h-[34px] cursor-pointer items-center gap-1.5 rounded-full pl-3 pr-3.5 text-[13px] font-medium text-app-text transition-[background-color,scale] duration-150 ease-[var(--rg-ease)] active:scale-[0.96] ${
                  on ? "bg-surface-active" : "bg-surface-2 hover:bg-surface-3"
                }`}
              >
                <SignificanceIcon level={meta.level} size={14} />
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {active && (
        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => onFilterChange(EMPTY_FILTER)}>
            Сбросить фильтры
          </Button>
        </div>
      )}
    </Overlay>
  );
}
