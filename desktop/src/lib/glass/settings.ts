import { createLocalStore } from "@/lib/localStore";

export type GlassKind = "cast" | "ribbed" | "frosted";
export type GlassHover = "depth" | "drop";
export type GalleryLook = "tiles" | "month";

export const GLASS_KINDS: { value: GlassKind; label: string; hint: string }[] = [
  { value: "cast", label: "Литое", hint: "Прозрачное, с наплывами" },
  { value: "ribbed", label: "Рифлёное", hint: "Фото рассыпается на рёбра" },
  { value: "frosted", label: "Матовое", hint: "Мягкий свет от фото" },
];

export const glassKindStore = createLocalStore<GlassKind>("trail.glass.kind", "cast");
export const glassHoverStore = createLocalStore<GlassHover>("trail.glass.hover", "depth");
export const galleryLookStore = createLocalStore<GalleryLook>("trail.gallery.look", "tiles");
