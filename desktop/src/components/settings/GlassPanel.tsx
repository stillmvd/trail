import { Droplet, ImageIcon, LayoutDashboard, LayoutPanelTop, Layers2 } from "lucide-react";
import { ChoiceRow, RowList } from "@/components/settings/tiles";
import { GlassCard } from "@/components/ui/GlassCard";
import { PLAIN_COLOR } from "@/components/ui/Glass";
import { listAllEvents } from "@/db/queries/loaders";
import { arrows } from "@/lib/arrows";
import { GLASS_KINDS, galleryLookStore, glassHoverStore, glassKindStore } from "@/lib/glass/settings";
import { useQuery } from "@/lib/useQuery";

const HOVERS = [
  { value: "depth", title: "Глубина", description: "Карточка наклоняется, фото лежит в толще", icon: <Layers2 size={20} strokeWidth={1.75} /> },
  { value: "drop", title: "Капля", description: "Увеличивает фото под курсором", icon: <Droplet size={20} strokeWidth={1.75} /> },
] as const;

const LOOKS = [
  { value: "tiles", title: "По неделям", description: "В каждой неделе сначала фото, потом остальное", icon: <LayoutDashboard size={20} strokeWidth={1.75} /> },
  { value: "month", title: "Лист месяца", description: "Месяц одним листом: сверху фото, ниже остальное", icon: <LayoutPanelTop size={20} strokeWidth={1.75} /> },
] as const;

export function GlassPanel() {
  const look = galleryLookStore.use();
  const kind = glassKindStore.use();
  const hover = glassHoverStore.use();
  const { data: events } = useQuery(listAllEvents);
  const photo = events?.reduce<string | null>((last, e) => (e.track === 1 && e.cover) || last, null) ?? null;

  return (
    <>
      <RowList title="Стекло карточек">
        <div
          role="radiogroup"
          aria-label="Стекло карточек"
          onKeyDown={(e) =>
            arrows(
              e,
              GLASS_KINDS.map((k) => k.value),
              kind,
              (v) => glassKindStore.set(v),
            )
          }
          className="grid grid-cols-3 gap-1.5"
        >
          {GLASS_KINDS.map((k) => (
            <div
              key={k.value}
              className={`grid rounded-4xl p-2 transition-colors duration-150 ease-[var(--rg-ease)] ${
                kind === k.value ? "bg-surface-active" : ""
              }`}
            >
              <GlassCard
                role="radio"
                aria-checked={kind === k.value}
                tabIndex={kind === k.value ? 0 : -1}
                title={k.label}
                meta={k.hint}
                photo={photo}
                color={PLAIN_COLOR}
                icon={ImageIcon}
                kind={k.value}
                onClick={() => glassKindStore.set(k.value)}
              />
            </div>
          ))}
        </div>
      </RowList>
      <RowList title="Галерея">
        {LOOKS.map((l) => (
          <ChoiceRow
            key={l.value}
            icon={l.icon}
            title={l.title}
            description={l.description}
            selected={look === l.value}
            onSelect={() => galleryLookStore.set(l.value)}
          />
        ))}
      </RowList>
      <RowList title="Под курсором">
        {HOVERS.map((h) => (
          <ChoiceRow
            key={h.value}
            icon={h.icon}
            title={h.title}
            description={h.description}
            selected={hover === h.value}
            onSelect={() => glassHoverStore.set(h.value)}
          />
        ))}
      </RowList>
    </>
  );
}
