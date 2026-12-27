const ROWS_PER_PHOTO = 4;

export function splitWeeks<T extends { date: string }>(events: T[]) {
  const [year, month] = events[0].date.split("-").map(Number);
  const shift = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const last = new Date(year, month, 0).getDate();
  const weeks: { from: number; to: number; events: T[] }[] = [];
  for (const event of events) {
    const monday = Math.floor((Number(event.date.slice(8)) - 1 + shift) / 7) * 7 - shift + 1;
    const from = Math.max(1, monday);
    const current = weeks[weeks.length - 1];
    if (current?.from === from) current.events.push(event);
    else weeks.push({ from, to: Math.min(last, monday + 6), events: [event] });
  }
  return weeks;
}

export function layoutWeek(photos: number, rest: number, fit: number) {
  const cols = rest ? fit : ([fit, fit - 1, fit + 1].find((n) => photos % n === 0) ?? fit);
  const free = (cols - (photos % cols)) % cols;
  const beside = Math.min(rest, free * ROWS_PER_PHOTO);
  return { cols, beside, span: Math.min(free, beside) };
}
