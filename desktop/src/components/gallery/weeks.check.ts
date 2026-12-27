import { layoutWeek, splitWeeks } from "./weeks";

const same = (got: unknown, want: unknown) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    throw new Error(`Ждали ${JSON.stringify(want)}, получили ${JSON.stringify(got)}`);
  }
};

const ranges = (...dates: string[]) =>
  splitWeeks(dates.map((date) => ({ date }))).map((w) => [w.from, w.to, w.events.length]);

same(ranges("2026-11-30", "2026-11-29", "2026-11-23", "2026-11-01"), [[30, 30, 1], [23, 29, 2], [1, 1, 1]]);
same(ranges("2026-07-31", "2026-07-27", "2026-07-05", "2026-07-01"), [[27, 31, 2], [1, 5, 2]]);
same(ranges("2027-02-28", "2027-02-01"), [[22, 28, 1], [1, 7, 1]]);

same(layoutWeek(1, 8, 4), { cols: 4, beside: 8, span: 3 });
same(layoutWeek(1, 20, 4), { cols: 4, beside: 12, span: 3 });
same(layoutWeek(3, 1, 4), { cols: 4, beside: 1, span: 1 });
same(layoutWeek(4, 5, 4), { cols: 4, beside: 0, span: 0 });
same(layoutWeek(0, 5, 4), { cols: 4, beside: 0, span: 0 });
same(layoutWeek(5, 0, 4), { cols: 5, beside: 0, span: 0 });
same(layoutWeek(1, 0, 3), { cols: 3, beside: 0, span: 0 });

console.log("Недели раскладываются верно");
