import { createElement, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Ban, Check, ChevronDown, ChevronRight, Plus, Search } from "lucide-react";
import { addCategory, listCategories, type Category, type CategoryNode } from "@/db/queries/categories";
import { resolveIcon } from "@/lib/icons";
import { CATEGORY_COLORS, onColorFor, shadeColor } from "@/lib/colors";
import { bumpDataVersion } from "@/lib/dataVersion";
import { normalize } from "@/lib/filter";
import { setQueryData } from "@/lib/useQuery";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { IconPicker } from "@/components/ui/IconPicker";
import { useToast } from "@/components/ui/Toast";
import { tooltip } from "@/components/ui/Tooltip";
import { SheetLayer, SheetPanel } from "@/components/ui/SheetPanel";
import { SideSheet } from "@/components/ui/SideSheet";

type OnPick = (categoryId: number | null, subcategoryId: number | null) => void;

export function splitCategory(
  cats: CategoryNode[],
  catId: number | null,
): { categoryId: number | null; subcategoryId: number | null } {
  if (catId === null) return { categoryId: null, subcategoryId: null };
  for (const c of cats) {
    if (c.id === catId) return { categoryId: c.id, subcategoryId: null };
    const sub = c.children.find((ch) => ch.id === catId);
    if (sub) return { categoryId: c.id, subcategoryId: sub.id };
  }
  return { categoryId: null, subcategoryId: null };
}

export function CategoryDot({ cat, size }: { cat: Pick<Category, "icon" | "color"> | null; size: number }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full ${cat ? "" : "bg-surface-3 text-muted"}`}
      style={{
        width: size,
        height: size,
        ...(cat && { background: cat.color, color: onColorFor(cat.color) }),
      }}
    >
      {cat ? (
        createElement(resolveIcon(cat.icon), { size: Math.round(size / 2), strokeWidth: 1.75 })
      ) : (
        <Ban size={Math.round(size / 2)} strokeWidth={1.75} />
      )}
    </span>
  );
}

const ROW = "flex h-13 w-full shrink-0 items-center gap-3 rounded-xs pl-2.5 text-[15px] font-medium text-app-text";

function Row({
  cat,
  label,
  active,
  aux,
  onClick,
  onEnter,
}: {
  cat: Category | null;
  label: ReactNode;
  active: boolean;
  aux?: ReactNode;
  onClick: () => void;
  onEnter?: () => void;
}) {
  return (
    <div className="group/row relative shrink-0">
      <button
        type="button"
        aria-pressed={active}
        onClick={(e) => e.detail < 2 && onClick()}
        className={`${ROW} cursor-pointer text-left transition-[background-color] duration-150 ease-[var(--rg-ease)] group-first/row:rounded-t-3xl group-last/row:rounded-b-3xl ${
          onEnter ? "pr-13" : "pr-3.5"
        } ${active ? "bg-surface-active" : "bg-surface-2 hover:bg-surface-3 focus-visible:bg-surface-3"}`}
      >
        <CategoryDot cat={cat} size={32} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {aux ?? (active && <Check size={18} strokeWidth={1.75} className="shrink-0" />)}
      </button>
      {onEnter && (
        <button
          type="button"
          aria-label={`Подкатегории «${cat?.name}»`}
          {...tooltip("Новая подкатегория", "left")}
          onClick={onEnter}
          className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-muted transition-colors duration-150 hover:bg-surface-active hover:text-app-text focus-visible:bg-surface-active"
        >
          <ChevronRight size={16} strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}

function NewRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${ROW} cursor-pointer bg-surface-2 pr-3.5 text-left transition-[background-color] duration-150 ease-[var(--rg-ease)] first:rounded-t-3xl last:rounded-b-3xl hover:bg-surface-3 focus-visible:bg-surface-3`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-3 text-muted">
        <Plus size={16} strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}

function CreateRow({
  parent,
  initialName,
  initialColor,
  onCreate,
}: {
  parent: CategoryNode | null;
  initialName: string;
  initialColor: string;
  onCreate: (input: { name: string; icon: string; color: string }) => Promise<boolean>;
}) {
  const [name, setName] = useState(initialName);
  const [icon, setIcon] = useState(parent?.icon ?? "Circle");
  const [color, setColor] = useState(initialColor);
  const [styling, setStyling] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const reveal = () => {
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  useEffect(reveal, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy || !name.trim()) return;
    setBusy(true);
    if (!(await onCreate({ name: name.trim(), icon, color }))) setBusy(false);
  }

  return (
    <div
      ref={box}
      className="flex shrink-0 scroll-mb-7 flex-col overflow-hidden rounded-xs bg-surface-3 first:rounded-t-3xl last:rounded-b-3xl"
    >
      <form onSubmit={submit} className="flex h-13 shrink-0 items-center gap-2 px-2.5">
        <button
          type="button"
          aria-label="Цвет и значок"
          aria-expanded={styling}
          {...tooltip(parent ? "Значок" : "Цвет и значок", "left")}
          onClick={() => setStyling((v) => !v)}
          className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full pr-1 text-muted transition-colors duration-150 hover:bg-surface-active hover:text-app-text focus-visible:bg-surface-active"
        >
          <CategoryDot cat={{ icon, color }} size={32} />
          <ChevronDown
            size={14}
            strokeWidth={1.75}
            className={`transition-transform duration-150 ease-[var(--rg-ease)] ${styling ? "rotate-180" : ""}`}
          />
        </button>
        <input
          autoFocus
          value={name}
          readOnly={busy}
          onChange={(e) => setName(e.target.value)}
          placeholder="Название"
          aria-label={parent ? `Новая подкатегория «${parent.name}»` : "Новая категория"}
          className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-app-text outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="h-8 shrink-0 cursor-pointer rounded-full bg-amber px-3.5 text-[13px] font-bold text-ink transition-[filter,scale,opacity] duration-150 ease-[var(--rg-ease)] hover:brightness-105 active:scale-[0.96] disabled:cursor-default disabled:opacity-50"
        >
          Создать
        </button>
      </form>
      <AnimatePresence initial={false}>
        {styling && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            onAnimationComplete={reveal}
          >
            <div className="flex flex-col gap-3.5 p-3 pt-2">
              {!parent && <ColorPicker value={color} onChange={setColor} />}
              <IconPicker columns={8} value={icon} onChange={setIcon} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Screen({
  categories,
  categoryId,
  subcategoryId,
  onPick,
  onClose,
}: {
  categories: CategoryNode[];
  categoryId: number | null;
  subcategoryId: number | null;
  onPick: OnPick;
  onClose: () => void;
}) {
  const { show } = useToast();
  const [drill, setDrill] = useState<CategoryNode | null>(null);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const settled = useRef(false);

  const pick: OnPick = (cat, sub) => {
    settled.current = true;
    onPick(cat, sub);
  };

  const back = () => {
    if (draft !== null) {
      settled.current = true;
      setDraft(null);
      if (drill && !drill.children.length) setDrill(null);
    } else if (query) setQuery("");
    else if (drill) setDrill(null);
    else onClose();
  };

  const startDraft = (name: string) => {
    settled.current = false;
    setQuery("");
    setDraft(name);
  };

  async function create(input: { name: string; icon: string; color: string }) {
    try {
      const id = await addCategory({ ...input, parentId: drill?.id ?? null });
      setQueryData(listCategories, await listCategories());
      bumpDataVersion();
      if (settled.current) return true;
      if (drill) pick(drill.id, id);
      else pick(id, null);
      return true;
    } catch (e) {
      show(`Не удалось создать категорию: ${String(e)}`, "error");
      return false;
    }
  }

  const freeColor =
    CATEGORY_COLORS.find((c) => !categories.some((x) => x.color.toLowerCase() === c)) ??
    CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length];

  const createRow =
    draft === null ? (
      <NewRow label={drill ? "Новая подкатегория" : "Новая категория"} onClick={() => startDraft("")} />
    ) : (
      <CreateRow
        key={drill?.id ?? "root"}
        parent={drill}
        initialName={draft}
        initialColor={drill ? shadeColor(drill.color, drill.children.length, drill.children.length + 1) : freeColor}
        onCreate={create}
      />
    );

  const q = normalize(query.trim());
  const found = q
    ? categories.flatMap((c) => [
        ...(normalize(c.name).includes(q) ? [{ cat: c as Category, parent: null as CategoryNode | null }] : []),
        ...c.children.filter((x) => normalize(x.name).includes(q)).map((x) => ({ cat: x, parent: c })),
      ])
    : [];

  let body: ReactNode;
  if (q) {
    body = found.length ? (
      <div className="flex flex-col gap-0.5">
        {found.map(({ cat, parent }) => (
          <Row
            key={cat.id}
            cat={cat}
            label={
              parent ? (
                <>
                  {parent.name}
                  <span className="text-muted"> › </span>
                  {cat.name}
                </>
              ) : (
                cat.name
              )
            }
            active={parent ? subcategoryId === cat.id : categoryId === cat.id && subcategoryId === null}
            onClick={() => (parent ? pick(parent.id, cat.id) : pick(cat.id, null))}
          />
        ))}
      </div>
    ) : (
      <div className="flex flex-col">
        <NewRow
          label={`Создать «${drill ? `${drill.name} › ` : ""}${query.trim()}»`}
          onClick={() => startDraft(query.trim())}
        />
      </div>
    );
  } else if (drill) {
    body = (
      <>
        <div className="flex flex-col gap-0.5">
          <Row
            cat={drill}
            label={`Всё «${drill.name}»`}
            active={categoryId === drill.id && subcategoryId === null}
            onClick={() => pick(drill.id, null)}
          />
        </div>
        <div className="flex flex-col gap-0.5">
          {drill.children.map((x) => (
            <Row
              key={x.id}
              cat={x}
              label={x.name}
              active={subcategoryId === x.id}
              onClick={() => pick(drill.id, x.id)}
            />
          ))}
          {createRow}
        </div>
      </>
    );
  } else {
    body = (
      <>
        <div className="flex flex-col gap-0.5">
          <Row cat={null} label="Без категории" active={categoryId === null} onClick={() => pick(null, null)} />
        </div>
        <div className="flex flex-col gap-0.5">
          {categories.map((c) => {
            const active = categoryId === c.id;
            const sub = active ? c.children.find((x) => x.id === subcategoryId) : undefined;
            return (
              <Row
                key={c.id}
                cat={c}
                label={c.name}
                active={active}
                aux={
                  c.children.length > 0 && (
                    <span className="flex shrink-0 items-center gap-1 text-[13px] text-muted">
                      {sub?.name ?? c.children.length}
                      <ChevronRight size={16} strokeWidth={1.75} />
                    </span>
                  )
                }
                onClick={() => {
                  if (!c.children.length) return pick(c.id, null);
                  setDraft(null);
                  setDrill(c);
                }}
                onEnter={
                  c.children.length
                    ? undefined
                    : () => {
                        setDrill(c);
                        startDraft("");
                      }
                }
              />
            );
          })}
          {createRow}
        </div>
      </>
    );
  }

  return (
    <SheetPanel title={(!q && drill?.name) || "Категория"} label="Категория" onBack={back}>
      <label className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-surface-2 px-4 text-muted">
        <Search size={16} strokeWidth={1.75} className="shrink-0" />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setDraft(null);
            setQuery(e.target.value);
          }}
          placeholder="Найти категорию"
          aria-label="Найти категорию"
          className="min-w-0 flex-1 bg-transparent text-sm text-app-text outline-none placeholder:text-muted"
        />
      </label>
      {body}
    </SheetPanel>
  );
}

export function CategorySheet({
  open,
  categories,
  categoryId,
  onPick,
  onClose,
}: {
  open: boolean;
  categories: CategoryNode[];
  categoryId: number | null;
  onPick: (categoryId: number | null) => void;
  onClose: () => void;
}) {
  const { categoryId: parentId, subcategoryId } = splitCategory(categories, categoryId);
  return (
    <SideSheet open={open} onClose={onClose}>
      <SheetLayer open={open}>
        <Screen
          key="screen"
          categories={categories}
          categoryId={parentId}
          subcategoryId={subcategoryId}
          onClose={onClose}
          onPick={(cat, sub) => onPick(sub ?? cat)}
        />
      </SheetLayer>
    </SideSheet>
  );
}

export function CategoryPicker({
  categories,
  categoryId,
  subcategoryId,
  onChange,
}: {
  categories: CategoryNode[];
  categoryId: number | null;
  subcategoryId: number | null;
  onChange: OnPick;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const parent = categories.find((c) => c.id === categoryId) ?? null;
  const sub = parent?.children.find((c) => c.id === subcategoryId) ?? null;

  const close = () => setOpen(false);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex h-14 w-full cursor-pointer items-center gap-3 rounded-3xl bg-surface-2 pl-3 pr-4 text-left text-[15px] font-semibold text-app-text transition-[background-color,scale] duration-150 ease-[var(--rg-ease)] hover:bg-surface-3 active:scale-[0.98]"
      >
        <CategoryDot cat={sub ?? parent} size={32} />
        <span className="min-w-0 flex-1 truncate">
          {!parent ? (
            <span className="text-muted">Без категории</span>
          ) : sub ? (
            <>
              {parent.name}
              <span className="text-muted"> › </span>
              {sub.name}
            </>
          ) : (
            parent.name
          )}
        </span>
        <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-muted" />
      </button>
      <SheetLayer open={open} onExitComplete={() => triggerRef.current?.focus()}>
        <Screen
          key="screen"
          categories={categories}
          categoryId={categoryId}
          subcategoryId={subcategoryId}
          onClose={close}
          onPick={(cat, s) => {
            onChange(cat, s);
            close();
          }}
        />
      </SheetLayer>
    </>
  );
}
