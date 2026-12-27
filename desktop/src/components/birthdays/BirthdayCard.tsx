import { User } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { PLAIN_COLOR } from "@/components/ui/Glass";
import { ageTerm } from "@/lib/birthday";
import { formatRu } from "@/lib/dates";
import type { Person } from "@/db/queries/people";

export function BirthdayCard({
  person,
  highlight,
  onClick,
}: {
  person: Person;
  highlight?: boolean;
  onClick: (person: Person) => void;
}) {
  return (
    <GlassCard
      title={person.name}
      photo={person.photo}
      color={PLAIN_COLOR}
      icon={User}
      meta={formatRu(person.birth_date, "d MMMM")}
      term={ageTerm(person.birth_date, person.has_year)}
      accent={highlight}
      onClick={() => onClick(person)}
    />
  );
}
