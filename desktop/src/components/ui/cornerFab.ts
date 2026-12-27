import { createMemoryStore } from "@/lib/localStore";
import { modeStore, type ViewMode } from "@/lib/mode";
import { searchOpenStore } from "@/lib/search";
import { useAnySheetOpen } from "./SideSheet";

const CREATES: Partial<Record<ViewMode, "event" | "person">> = {
  timeline: "event",
  gallery: "event",
  calendar: "event",
  tracking: "event",
  birthdays: "person",
};

export const FAB_SIZE = 56;
export const FAB_BOTTOM = 18;

export const fabCoveredStore = createMemoryStore(false);

export function useCornerFab(): "event" | "person" | null {
  const mode = modeStore.use();
  const sheetOpen = useAnySheetOpen();
  const searchOpen = searchOpenStore.use();
  return sheetOpen || searchOpen ? null : (CREATES[mode] ?? null);
}
