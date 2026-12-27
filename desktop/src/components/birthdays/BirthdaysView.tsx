import { useMemo } from "react";
import { motion } from "motion/react";
import { Cake } from "lucide-react";
import { SectionCap } from "@/components/ui/SectionCap";
import { appear } from "@/lib/appear";
import { BirthdayCard } from "./BirthdayCard";
import { useTodayISO } from "@/components/tracking/clock";
import { daysUntilBirthday } from "@/lib/birthday";
import type { Person } from "@/db/queries/people";

function Section({
  title,
  people,
  showHeader,
  accentFirst,
  from = 0,
  onPersonClick,
}: {
  title: string;
  people: Person[];
  showHeader: boolean;
  accentFirst?: boolean;
  from?: number;
  onPersonClick: (person: Person) => void;
}) {
  return (
    <section>
      {showHeader && <SectionCap label={title} count={people.length} />}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(364px,1fr))] gap-5">
        {people.map((person, i) => (
          <motion.div key={person.id} {...appear(from + i)} className="grid">
            <BirthdayCard person={person} highlight={accentFirst && i === 0} onClick={onPersonClick} />
          </motion.div>
        ))}
      </div>
    </section>
  );
}

export function BirthdaysView({
  people,
  onPersonClick,
}: {
  people: Person[];
  onPersonClick: (person: Person) => void;
}) {
  // Реактивный «сегодня»: в полночь именинник сам уезжает из «Сегодня» в «Ближайшие».
  useTodayISO();
  const { today, upcoming } = useMemo(() => {
    const sorted = [...people].sort(
      (a, b) =>
        daysUntilBirthday(a.birth_date) - daysUntilBirthday(b.birth_date) || a.id - b.id,
    );
    return {
      today: sorted.filter((p) => daysUntilBirthday(p.birth_date) === 0),
      upcoming: sorted.filter((p) => daysUntilBirthday(p.birth_date) !== 0),
    };
  }, [people]);

  if (people.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-5 px-6 text-center">
        <span
          className="grid h-20 w-20 place-items-center rounded-full"
          style={{ background: "var(--ds-tile)", color: "var(--ds-accent-ink)" }}
        >
          <Cake size={36} strokeWidth={1.5} />
        </span>
        <p className="max-w-sm text-[15px] leading-relaxed text-muted">
          Пока никого нет. Добавьте близких людей — и здесь появятся их дни рождения с отсчётом и
          возрастом.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <div className="h-full w-full overflow-y-auto px-6 pb-24 pt-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="mx-auto flex max-w-6xl flex-col gap-12">
          {today.length > 0 && (
            <Section
              title="Сегодня"
              people={today}
              showHeader={upcoming.length > 0}
              accentFirst
              onPersonClick={onPersonClick}
            />
          )}
          {upcoming.length > 0 && (
            <Section
              title="Ближайшие дни рождения"
              people={upcoming}
              showHeader={today.length > 0}
              accentFirst={today.length === 0}
              from={today.length}
              onPersonClick={onPersonClick}
            />
          )}
        </div>
      </div>
    </div>
  );
}
