import { ageTerm } from "./birthday";
import { todayISO } from "./dates";
import { dateTerm, termOf, ymdParts } from "./duration";

const same = (got: unknown, want: unknown) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    throw new Error(`Ждали ${JSON.stringify(want)}, получили ${JSON.stringify(got)}`);
  }
};

const term = (from: string, to: string) => termOf(ymdParts(from, to)).replace(/\u00a0/g, " ");
const today = todayISO();
const yearsAgo = (n: number) => `${Number(today.slice(0, 4)) - n}${today.slice(4)}`;

same(term("2026-11-09", "2026-12-27"), "1 месяц 18 дней");
same(term("2020-01-05", "2026-12-27"), "6 лет 11 месяцев");
same(term("2024-12-20", "2026-12-27"), "2 года 7 дней");
same(term("2026-05-01", "2026-05-01"), "Сегодня");
same(term("2028-01-31", "2028-02-28"), "28 дней");
same(term("2027-12-31", "2028-02-28"), "1 месяц 28 дней");
same(term("2024-02-29", "2025-02-28"), "1 год");
same(dateTerm(today), { value: "Сегодня" });
same(dateTerm("2999-01-01").pre, "через");
same(ageTerm(yearsAgo(24), 1), { value: "24\u00a0года" });
same(ageTerm(yearsAgo(24), 0), { value: "Сегодня" });

console.log("Сроки считаются верно");
