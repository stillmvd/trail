import type { TimelineEvent } from "@/db/queries/events";

export type Side = -1 | 1;

export const CARD_WIDTH = 164;
export const CARD_HEIGHT = 184;
export const RAIL_PX = 84;
export const CARD_MIN_X = RAIL_PX + 88;
const CARD_GAP = 178;
const TOP_SPACE = 8;
const BOTTOM_SPACE = 76;

export const cardFits = (side: Side, offset: number, axisY: number) =>
  offset + CARD_HEIGHT + (side < 0 ? TOP_SPACE : BOTTOM_SPACE) <= axisY;

export function placeCards<T extends { x: number; photo: TimelineEvent }>(
  items: T[],
  sides: (item: T) => Side[],
): Map<T, Side> {
  const taken: Record<Side, number[]> = { [-1]: [], 1: [] };
  const placed = new Map<T, Side>();
  const queue = [...items].sort((a, b) => b.photo.significance - a.photo.significance || a.x - b.x);
  for (const item of queue) {
    const free = sides(item).filter((s) => taken[s].every((x) => Math.abs(x - item.x) >= CARD_GAP));
    const side = free[item.photo.id % free.length];
    if (!side) continue;
    taken[side].push(item.x);
    placed.set(item, side);
  }
  return placed;
}
