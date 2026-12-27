import { User } from "lucide-react";
import { daysUntilBirthday, ageTerm, nextBirthdayISO, turningAge } from "@/lib/birthday";
import { formatFullRu, formatRu, formatWeekdayFullRu } from "@/lib/dates";
import { daysLabel } from "@/lib/duration";
import { PLAIN_COLOR } from "@/components/ui/Glass";
import { SheetDetails, type Fact } from "@/components/ui/SheetDetails";
import { SideSheet } from "@/components/ui/SideSheet";
import { PersonForm, type PersonFormPayload } from "./PersonForm";
import type { Person } from "@/db/queries/people";

export type PersonSheetState =
  | { mode: "create" }
  | { mode: "view"; person: Person }
  | { mode: "edit"; person: Person };

interface Props {
  state: PersonSheetState | null;
  onStartEdit: () => void;
  onCreate: (payload: PersonFormPayload) => void;
  onUpdate: (id: number, payload: PersonFormPayload) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
}

export function PersonSheet({ state, onStartEdit, onCreate, onUpdate, onDelete, onClose }: Props) {
  const title =
    state?.mode === "create"
      ? "Новый человек"
      : state?.mode === "edit"
        ? "Редактирование"
        : undefined;

  return (
    <SideSheet open={state !== null} onClose={onClose} title={title} glass={state?.mode === "view"}>
      {state?.mode === "create" && <PersonForm key="create" onSubmit={onCreate} onCancel={onClose} />}

      {state?.mode === "edit" && (
        <PersonForm
          key={`edit-${state.person.id}`}
          mode="edit"
          initial={{
            name: state.person.name,
            birthDate: state.person.birth_date,
            hasYear: state.person.has_year === 1,
            photo: state.person.photo,
          }}
          onSubmit={(payload) => onUpdate(state.person.id, payload)}
          onCancel={onClose}
          onDelete={() => onDelete(state.person.id)}
        />
      )}

      {state?.mode === "view" && (
        <SheetDetails
          title={state.person.name}
          photo={state.person.photo}
          color={PLAIN_COLOR}
          icon={User}
          term={ageTerm(state.person.birth_date, state.person.has_year)}
          facts={personFacts(state.person)}
          onEdit={onStartEdit}
          onDelete={() => onDelete(state.person.id)}
        />
      )}
    </SideSheet>
  );
}

function personFacts({ birth_date, has_year }: Person): Fact[] {
  const next = nextBirthdayISO(birth_date);
  const left = daysUntilBirthday(birth_date);
  const day = `${formatRu(next, "d MMMM")}, ${formatWeekdayFullRu(next)}`;
  const age = turningAge(birth_date, has_year);
  const facts: Fact[] = [age === null ? ["День рождения", day] : ["Дата рождения", formatFullRu(birth_date)]];
  if (age) facts.push(left === 0 ? [`Исполнилось ${age}`, "сегодня"] : [`Исполнится ${age}`, day]);
  if (left > 0) facts.push(["Осталось", daysLabel(left)]);
  return facts;
}
