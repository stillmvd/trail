import { useState } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { ImageIcon } from "lucide-react";
import { formatFullRu, formatWeekdayFullRu } from "@/lib/dates";
import {
  anniversaryAhead,
  dateTerm,
  daysLabel,
  isFuture,
  termOf,
  totalDaysCount,
  ymdParts,
} from "@/lib/duration";
import { getSignificanceMeta } from "@/lib/significance";
import { resolveIconOrNull } from "@/lib/icons";
import { mediaSrc } from "@/lib/paths";
import { PLAIN_COLOR } from "@/components/ui/Glass";
import { SheetDetails, type Fact } from "@/components/ui/SheetDetails";
import { Lightbox } from "@/components/ui/Lightbox";
import { SideSheet } from "@/components/ui/SideSheet";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EventForm, type EventFormPayload, type EventFormValues } from "./EventForm";
import { MarkForm, type MarkFormPayload } from "./MarkForm";
import { CategoryDot, splitCategory } from "./CategoryPicker";
import { SignificanceDot } from "./SignificancePicker";
import type { CategoryNode } from "@/db/queries/categories";
import type { MarkType } from "@/db/queries/markTypes";
import type { TimelineEvent } from "@/db/queries/events";
import type { EventMedia } from "@/db/queries/media";
import type { Significance } from "@/lib/constants";

export type EventSheetState =
  | { mode: "create"; dateISO: string }
  | { mode: "view"; event: TimelineEvent; media: EventMedia[] }
  | { mode: "edit"; event: TimelineEvent; media: EventMedia[] };

export { splitCategory };

interface Props {
  state: EventSheetState | null;
  categories: CategoryNode[];
  markTypes: MarkType[];
  onStartEdit: () => void;
  onCreate: (payload: EventFormPayload) => void;
  onCreateMark: (payload: MarkFormPayload) => void;
  onUpdate: (id: number, payload: EventFormPayload) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
}

export function EventSheet({
  state,
  categories,
  markTypes,
  onStartEdit,
  onCreate,
  onCreateMark,
  onUpdate,
  onDelete,
  onClose,
}: Props) {
  const [lbIndex, setLbIndex] = useState(-1);
  const [createKind, setCreateKind] = useState<"event" | "mark">("event");

  const close = () => {
    setLbIndex(-1);
    onClose();
  };

  const title =
    state?.mode === "create"
      ? createKind === "mark"
        ? "Новая отметка"
        : "Новое событие"
      : state?.mode === "edit"
        ? "Редактирование"
        : undefined;

  return (
    <>
      <SideSheet open={state !== null} onClose={close} title={title} glass={state?.mode === "view"}>
        {state?.mode === "create" && (
          <div className="flex min-h-full flex-col gap-3.5">
            <SegmentedControl
              segments={[
                { value: "event", label: "Событие" },
                { value: "mark", label: "Отметка" },
              ]}
              value={createKind}
              onChange={setCreateKind}
            />
            {createKind === "event" ? (
              <EventForm
                key={`create-${state.dateISO}`}
                categories={categories}
                initial={{ date: state.dateISO }}
                onSubmit={onCreate}
                onCancel={close}
              />
            ) : (
              <MarkForm
                key={`mark-${state.dateISO}`}
                markTypes={markTypes}
                initialDate={state.dateISO}
                onSubmit={onCreateMark}
                onCancel={close}
              />
            )}
          </div>
        )}

        {state?.mode === "edit" && (
          <EventForm
            key={`edit-${state.event.id}`}
            mode="edit"
            eventId={state.event.id}
            categories={categories}
            initialMedia={state.media}
            initial={
              {
                title: state.event.title,
                description: state.event.description ?? "",
                date: state.event.date,
                endDate: state.event.end_date,
                significance: state.event.significance as Significance,
                track: state.event.track === 1,
                ...splitCategory(categories, state.event.category_id),
              } satisfies Partial<EventFormValues>
            }
            onSubmit={(payload) => onUpdate(state.event.id, payload)}
            onCancel={close}
            onDelete={() => onDelete(state.event.id)}
          />
        )}

        {state?.mode === "view" && (
          <SheetDetails
            title={state.event.title}
            photo={state.media[0]?.path ?? null}
            color={state.event.category_color ?? PLAIN_COLOR}
            icon={resolveIconOrNull(state.event.category_icon) ?? ImageIcon}
            term={
              isPeriod(state.event)
                ? { pre: "всего", value: termOf(ymdParts(state.event.date, state.event.end_date)) }
                : dateTerm(state.event.date)
            }
            facts={eventFacts(state.event, categories)}
            note={state.event.description}
            onPhoto={state.media.length > 0 ? () => setLbIndex(0) : undefined}
            onEdit={onStartEdit}
            onDelete={() => onDelete(state.event.id)}
          />
        )}
      </SideSheet>

      <Lightbox
        open={state?.mode === "view" && lbIndex >= 0}
        images={(state?.mode === "view" ? state.media : []).map((m) => ({
          key: `m-${m.id}`,
          src: mediaSrc(m.path),
        }))}
        index={lbIndex < 0 ? 0 : lbIndex}
        onIndexChange={setLbIndex}
        onClose={() => setLbIndex(-1)}
      />
    </>
  );
}

const isPeriod = (event: TimelineEvent): event is TimelineEvent & { end_date: string } =>
  event.end_date !== null && event.end_date > event.date;

function categoryFact(event: TimelineEvent, categories: CategoryNode[]): Fact {
  if (event.category_name === null) return ["Категория", "без категории"];
  const { categoryId, subcategoryId } = splitCategory(categories, event.category_id);
  const parent = subcategoryId === null ? null : categories.find((c) => c.id === categoryId);
  const color = event.category_color ?? PLAIN_COLOR;
  return [
    "Категория",
    parent ? `${parent.name} › ${event.category_name}` : event.category_name,
    { badge: <CategoryDot cat={{ icon: event.category_icon ?? "", color }} size={32} />, tint: color },
  ];
}

function eventFacts(event: TimelineEvent, categories: CategoryNode[]): Fact[] {
  const total = totalDaysCount(event.date);
  const next = anniversaryAhead(event.date);
  const facts: Fact[] = isPeriod(event)
    ? [
        ["Период", `${formatFullRu(event.date)} – ${formatFullRu(event.end_date)}`],
        ["Длительность", daysLabel(differenceInCalendarDays(parseISO(event.end_date), parseISO(event.date)))],
      ]
    : [["Дата", `${formatFullRu(event.date)}, ${formatWeekdayFullRu(event.date)}`]];
  if (total > 0) facts.push([isFuture(event.date) ? "Осталось" : "Прошло", daysLabel(total)]);
  if (next) {
    const years = next.ordinal % 10 === 1 && next.ordinal % 100 !== 11 ? "года" : "лет";
    facts.push([`До ${next.ordinal} ${years}`, next.daysUntil === 0 ? "сегодня" : daysLabel(next.daysUntil)]);
  }
  const { level, label } = getSignificanceMeta(event.significance);
  facts.push(categoryFact(event, categories));
  facts.push(["Значимость", label.toLowerCase(), { badge: <SignificanceDot level={level} size={32} /> }]);
  return facts;
}
