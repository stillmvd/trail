export function SectionCap({ label, count }: { label: string; count: number }) {
  return (
    <div className="pointer-events-none sticky top-2 z-30 mb-4 flex justify-center">
      <h2 className="plate-float m-0 inline-flex h-8 items-center gap-2 rounded-full pl-4 pr-2 text-xs font-medium uppercase tracking-[0.1em] text-muted">
        {label}
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-surface-2 px-1.5 tracking-normal text-app-text">
          {count}
        </span>
      </h2>
    </div>
  );
}
