import { EMPTY_FILTER, type EventFilter } from "./filter";
import { createMemoryStore } from "./localStore";
import type { TimelineEvent } from "@/db/queries/events";

export const filterStore = createMemoryStore<EventFilter>(EMPTY_FILTER);
export const searchOpenStore = createMemoryStore<boolean>(false);
export const timelineFocusStore = createMemoryStore<TimelineEvent | null>(null);
