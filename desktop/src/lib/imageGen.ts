import { invoke } from "@tauri-apps/api/core";
import { getSetting } from "@/db/queries/settings";
import { createLocalStore } from "./localStore";
import { apiError, OPENROUTER_CHAT_URL, openRouterKeyStore, postJson, request } from "./openrouter";

export type ImageProvider = "comfyui" | "cloudflare" | "openrouter";

export const imageProviderStore = createLocalStore<ImageProvider>("trail.imagegen.provider", "comfyui");
export const comfyUrlStore = createLocalStore<string>("trail.imagegen.comfyUrl", "http://127.0.0.1:8000");
export const comfyDirStore = createLocalStore<string>("trail.imagegen.comfyDir", "C:/AI/ComfyUI/ComfyUI/ComfyUI");
export const cfAccountStore = createLocalStore<string>("trail.imagegen.cfAccount", "");
export const cfTokenStore = createLocalStore<string>("trail.imagegen.cfToken", "");

export interface ImageStyle {
  id: string;
  label: string;
  prompt: string;
  trimFrame?: boolean;
}

const FULL_BLEED = "Full-bleed artwork that runs to every edge of the canvas: no border, no frame, no panel outline, no margin.";

export const IMAGE_STYLES: ImageStyle[] = [
  {
    id: "film",
    label: "Кадр",
    prompt: "Cinematic 35mm film photograph, candid moment, natural light, shallow depth of field, rich color grading, subtle film grain.",
  },
  {
    id: "anime",
    label: "Аниме",
    prompt: "Hand-painted anime film still, lush detailed background art, soft cinematic light, rich vibrant colors, expressive characters.",
  },
  {
    id: "clay",
    label: "Пластилин",
    prompt: "Claymation diorama, handmade plasticine characters and props, soft studio lighting, shallow depth of field, playful tactile 3D look, vivid colors.",
  },
  {
    id: "poster",
    label: "Постер",
    prompt: `Vintage 1970s illustrated poster, flat gouache shapes, sunburst light, warm retro palette of orange, teal and mustard, subtle paper texture. ${FULL_BLEED}`,
    trimFrame: true,
  },
  {
    id: "comic",
    label: "Комикс",
    prompt: `Graphic novel illustration, bold black ink outlines, flat vivid colors, halftone shading, dynamic camera angle, exaggerated expressive characters. ${FULL_BLEED}`,
    trimFrame: true,
  },
  {
    id: "watercolor",
    label: "Акварель",
    prompt: "Loose watercolor and ink sketch, expressive linework, warm saturated washes, paper texture, lively editorial illustration.",
  },
  {
    id: "iso",
    label: "Изометрия",
    prompt: "Isometric 3D miniature diorama, cozy detailed tiny world, soft global illumination, bright cheerful toy-like colors.",
  },
];

export const imageStyleStore = createLocalStore<string>("trail.imagegen.style", IMAGE_STYLES[0].id);

export const PROFILE_SETTING = "imagegen_profile";

export const loadImageProfile = async () => (await getSetting(PROFILE_SETTING)) ?? "";

const SCENE_PROMPT_SETTING = "imagegen_scene_prompt";
const STYLE_PROMPTS_SETTING = "imagegen_style_prompts";

async function stylePrompt(style: ImageStyle): Promise<string> {
  try {
    const overrides = JSON.parse((await getSetting(STYLE_PROMPTS_SETTING)) || "{}");
    return typeof overrides[style.id] === "string" && overrides[style.id].trim() ? overrides[style.id] : style.prompt;
  } catch {
    return style.prompt;
  }
}

const NO_TEXT = "No readable text, no words, no logos, no frame.";

const SCENE_SYSTEM = `You illustrate entries of a personal life log. An entry has a short title, sometimes a terse private note, a category and a hint, all in Russian, written for the author, not as a prompt: shorthand, slang, swearing, brand names, nicknames, details in brackets.

Step 1, silently: work out what the entry is really about and its mood.
- Find the core subject first: the event itself, not the author. Many entries are about a thing or a situation (a virus on the computer, the heating turned on, a new graphics card, a car breakdown); then the picture is about that thing, and people are absent or secondary.
- Show only people and pets that the entry names or clearly implies. A singular active verb without a subject ("постриг", "отвёз", "купил") means the author did it, so the author is shown doing it. A plural verb ("катались", "съездили") without names means the author and the author's partner. Passive or impersonal entries ("пойман вирус", "дали отопление") and entries about a thing have no author in the picture. The profile is only a lookup for looks: never add a person, pet, car, desk or any other thing from it unless the entry itself names it.
- Read names in context, not literally. Latin or capitalized names next to words like "приложение", "расширение", "проект", "сайт", "бот" are software the author builds or uses: show the work itself (a laptop or monitor with a colorful app interface, a browser with a glowing new extension icon), never the dictionary meaning of the name.
- The mood comes from the whole entry, the category is a strong hint. "Неприятное" means the moment was bad or annoying: express it through the atmosphere (setting, lighting, color, weather, mess, broken or failing things), not through characters fuming, smoke or steam. Accidents, illness and death are serious and quiet.
- Slang and swearing usually mean excitement, amusement or anger, not sadness. Use a visual gag only when the entry itself plays on an idiom.
- Most entries are everyday life told with humor: busy, proud, fun, cozy, absurd. Never default to gloomy or lonely.

Step 2: describe ONE vivid illustration of that moment: the core subject large and clear, the setting, a few telling objects, the lighting and a color palette that fits the mood (warm and saturated for good moments, harsh, glitchy or clashing for trouble, cool and muted for serious ones). If people are present, give them expressive faces and body language and describe their looks from the profile in plain words. Write only what a camera sees: never "the author", "my", family roles or names, just looks (for example "a lean young man with short ginger hair trims the beard of an older ginger man"). Serious topics stay respectful, never graphic or bloody. Never write brand names, logos, letters or quoted words into the description, because the painter draws them; describe brands generically ("a social network app", "a car repair shop"). Abstract symbols, digits or icons as texture are fine.

Examples:
Title: Новый год у родителей → A family laughing around a crowded holiday table in a small living room, a glowing fir tree and fairy lights, warm golden light, red and gold palette, snow outside the window.
Title: Дали отопление → A cast-iron radiator glowing with warmth under a frosted window, a thick blanket and a cup of tea on the sill, amber light inside against the deep blue winter dusk.
Title: Сломался холодильник. Category: Неприятное → An open fridge in a dim kitchen with its light dead, a puddle spreading under melting food on the floor, harsh grey daylight, murky green-grey palette.

Reply in English with the description only, two or three sentences, under 70 words.`;

export interface SceneInput {
  title: string;
  note: string;
  category: string;
  hint: string;
  profile: string;
}

const WIDTH = 1024;
const HEIGHT = 576;

const CF_LLM = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const CF_IMAGE = "@cf/black-forest-labs/flux-2-klein-4b";
const OR_LLMS = ["google/gemini-2.5-flash", "google/gemma-4-31b-it:free", "openrouter/free"];
const LOCAL_LLM_URL = "http://127.0.0.1:1234/v1";
const OR_IMAGE = "black-forest-labs/flux.2-klein-4b";

const COMFY_UNET = "z_image_turbo_int8_convrot.safetensors";
const COMFY_CLIP = "qwen_3_4b_fp8_mixed.safetensors";
const COMFY_VAE = "ae.safetensors";

const NO_ORIGIN = { Origin: "" };

const COMFY_BOOT_MS = 2 * 60_000;

const PING_MS = 5_000;
const COMFY_REQUEST_MS = 60_000;
const GENERATE_MS = 2 * 60_000;

export async function renderImage(
  scene: string,
  styleId: string,
  onStatus?: (message: string) => void,
): Promise<File> {
  const style = IMAGE_STYLES.find((s) => s.id === styleId) ?? IMAGE_STYLES[0];
  const file = await drawImage(`${scene}\n\n${await stylePrompt(style)} ${NO_TEXT}`, onStatus);
  return style.trimFrame ? trimFrame(file).catch(() => file) : file;
}

const FRAME_SCAN = 0.1;
const FRAME_STD = 16;

function lineStd(px: Uint8ClampedArray, w: number, h: number, vertical: boolean, at: number): number {
  const len = vertical ? h : w;
  const from = Math.floor(len * 0.15);
  const to = Math.ceil(len * 0.85);
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (let i = from; i < to; i += 2) {
    const o = ((vertical ? i : at) * w + (vertical ? at : i)) * 4;
    const y = 0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2];
    sum += y;
    sq += y * y;
    n++;
  }
  const mean = sum / n;
  return Math.sqrt(Math.max(0, sq / n - mean * mean));
}

async function trimFrame(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const { width: w, height: h } = bitmap;
  const src = new OffscreenCanvas(w, h);
  const sctx = src.getContext("2d")!;
  sctx.drawImage(bitmap, 0, 0);
  const px = sctx.getImageData(0, 0, w, h).data;
  const edge = (vertical: boolean, start: number, step: number, limit: number) => {
    let i = 0;
    while (i < limit && lineStd(px, w, h, vertical, start + i * step) < FRAME_STD) i++;
    return i;
  };
  const top = edge(false, 0, 1, Math.round(h * FRAME_SCAN));
  const bottom = edge(false, h - 1, -1, Math.round(h * FRAME_SCAN));
  const left = edge(true, 0, 1, Math.round(w * FRAME_SCAN));
  const right = edge(true, w - 1, -1, Math.round(w * FRAME_SCAN));
  const hitLimit = top >= Math.round(h * FRAME_SCAN) || bottom >= Math.round(h * FRAME_SCAN) || left >= Math.round(w * FRAME_SCAN) || right >= Math.round(w * FRAME_SCAN);
  if (Math.min(top, bottom, left, right) < 3 || hitLimit) return file;
  const pad = 2;
  let cx = left + pad;
  let cy = top + pad;
  let cw = w - left - right - pad * 2;
  let ch = h - top - bottom - pad * 2;
  const ratio = w / h;
  if (cw / ch > ratio) {
    const nw = ch * ratio;
    cx += (cw - nw) / 2;
    cw = nw;
  } else {
    const nh = cw / ratio;
    cy += (ch - nh) / 2;
    ch = nh;
  }
  const out = new OffscreenCanvas(w, h);
  out.getContext("2d")!.drawImage(bitmap, cx, cy, cw, ch, 0, 0, w, h);
  const blob = await out.convertToBlob({ type: "image/png" });
  return new File([blob], file.name, { type: "image/png" });
}

async function drawImage(prompt: string, onStatus?: (message: string) => void): Promise<File> {
  const provider = imageProviderStore.get();
  if (provider === "cloudflare") return generateCloudflare(prompt);
  if (provider === "openrouter") return generateOpenRouter(prompt);
  try {
    await ensureComfy(comfyBase(), onStatus);
    onStatus?.("Рисую");
    return await runComfy(comfyBase(), prompt);
  } catch (e) {
    if (!cfAccountStore.get().trim() || !cfTokenStore.get().trim()) throw e;
    onStatus?.("ComfyUI недоступен — рисую в Cloudflare");
    return generateCloudflare(prompt);
  }
}

export type EngineState = "ready" | "off" | "remote";

export async function comfyState(): Promise<EngineState> {
  const base = comfyBase();
  if (await comfyAlive(base)) return "ready";
  const host = new URL(base).hostname;
  return host === "127.0.0.1" || host === "localhost" ? "off" : "remote";
}

export function startComfy(onStatus?: (message: string) => void): Promise<void> {
  return ensureComfy(comfyBase(), onStatus);
}

export async function stopComfy(): Promise<void> {
  await invoke("comfy_stop", { dir: comfyDirStore.get().trim() });
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline && (await comfyAlive(comfyBase()))) await new Promise((r) => setTimeout(r, 500));
}

export async function releaseImageModels(): Promise<void> {
  if (imageProviderStore.get() !== "comfyui") return;
  if (!(await invoke<boolean>("comfy_running").catch(() => false))) return;
  const init = {
    method: "POST",
    headers: { ...NO_ORIGIN, "Content-Type": "application/json" },
    body: JSON.stringify({ unload_models: true, free_memory: true }),
  };
  await request(`${comfyBase()}/free`, init, COMFY_REQUEST_MS, async () => {}).catch(() => {});
}

export function sceneModelLabel(): string {
  if (openRouterKeyStore.get().trim()) return "Gemini 2.5 Flash";
  if (cfAccountStore.get().trim() && cfTokenStore.get().trim()) return "Llama 3.3 (Cloudflare)";
  return "LM Studio";
}

function comfyBase() {
  return comfyUrlStore.get().trim().replace(/\/+$/, "");
}

async function comfyAlive(base: string): Promise<boolean> {
  try {
    return await request(`${base}/system_stats`, { headers: NO_ORIGIN, connectTimeout: 1500 }, PING_MS, async (res) => res.ok);
  } catch {
    return false;
  }
}

async function ensureComfy(base: string, onStatus?: (message: string) => void) {
  if (await comfyAlive(base)) return;
  const url = new URL(base);
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error(`ComfyUI не отвечает по адресу ${base}`);
  }
  try {
    await invoke("comfy_start", { dir: comfyDirStore.get().trim(), port: Number(url.port) || 80 });
  } catch (e) {
    throw new Error(String(e));
  }
  onStatus?.("Запускаю ComfyUI — первая картинка займёт около минуты");
  const deadline = Date.now() + COMFY_BOOT_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await comfyAlive(base)) return;
    if (!(await invoke<boolean>("comfy_running"))) throw new Error("ComfyUI завершился при запуске");
  }
  throw new Error("ComfyUI не запустился за 2 минуты");
}

export async function describeScene(input: SceneInput): Promise<string> {
  const entry = [
    `Title: ${input.title.trim()}`,
    input.note.trim() && `Note: ${input.note.trim()}`,
    input.category && `Category: ${input.category}`,
    input.hint.trim() && `Hint from the author: ${input.hint.trim()}`,
  ]
    .filter(Boolean)
    .join("\n");
  const rules = (await getSetting(SCENE_PROMPT_SETTING).catch(() => null))?.trim() || SCENE_SYSTEM;
  const system = input.profile.trim()
    ? `${rules}\n\nProfile of the author and the people and pets in the entries (use only those who appear in the entry):\n${input.profile.trim()}`
    : rules;
  return (await askScene(system, entry)) ?? [input.title.trim(), input.note.trim()].filter(Boolean).join(". ");
}

async function askScene(system: string, entry: string): Promise<string | null> {
  const messages = [
    { role: "system", content: system },
    { role: "user", content: entry },
  ];
  const orKey = openRouterKeyStore.get().trim();
  const account = cfAccountStore.get().trim();
  const token = cfTokenStore.get().trim();
  const attempts = [
    orKey &&
      (async () => {
        const res = await postJson(OPENROUTER_CHAT_URL, orKey, {
          models: OR_LLMS,
          messages,
        });
        return res?.choices?.[0]?.message?.content;
      }),
    account &&
      token &&
      (async () => (await postJson(cfUrl(account, CF_LLM), token, { messages }))?.result?.response),
    async () => {
      const models = await request(`${LOCAL_LLM_URL}/models`, { headers: NO_ORIGIN }, PING_MS, (r) => r.json());
      const model: string | undefined = models?.data?.find((m: { id: string }) => !/embed/i.test(m.id))?.id;
      if (!model) return null;
      const init = {
        method: "POST",
        headers: { ...NO_ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: /qwen3/i.test(model)
            ? [messages[0], { ...messages[1], content: `${entry} /no_think` }]
            : messages,
          ttl: 60,
        }),
      };
      const res = await request(`${LOCAL_LLM_URL}/chat/completions`, init, GENERATE_MS, (r) => r.json());
      return res?.choices?.[0]?.message?.content;
    },
  ];
  for (const attempt of attempts) {
    if (!attempt) continue;
    const scene = clean(await attempt().catch(() => null));
    if (scene) return scene;
  }
  return null;
}

function clean(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const line = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim().replace(/^["«]|["»]$/g, "");
  return line || null;
}

async function runComfy(base: string, prompt: string): Promise<File> {
  const workflow = {
    1: { class_type: "UNETLoader", inputs: { unet_name: COMFY_UNET, weight_dtype: "default" } },
    2: { class_type: "CLIPLoader", inputs: { clip_name: COMFY_CLIP, type: "lumina2", device: "default" } },
    3: { class_type: "VAELoader", inputs: { vae_name: COMFY_VAE } },
    4: { class_type: "ModelSamplingAuraFlow", inputs: { model: ["1", 0], shift: 3 } },
    5: { class_type: "CLIPTextEncode", inputs: { clip: ["2", 0], text: prompt } },
    6: { class_type: "ConditioningZeroOut", inputs: { conditioning: ["5", 0] } },
    7: { class_type: "EmptySD3LatentImage", inputs: { width: WIDTH, height: HEIGHT, batch_size: 1 } },
    8: {
      class_type: "KSampler",
      inputs: {
        model: ["4", 0],
        positive: ["5", 0],
        negative: ["6", 0],
        latent_image: ["7", 0],
        seed: Math.floor(Math.random() * 2 ** 32),
        steps: 8,
        cfg: 1,
        sampler_name: "res_multistep",
        scheduler: "simple",
        denoise: 1,
      },
    },
    9: { class_type: "VAEDecode", inputs: { samples: ["8", 0], vae: ["3", 0] } },
    10: { class_type: "PreviewImage", inputs: { images: ["9", 0] } },
  };

  const init = {
    method: "POST",
    headers: { ...NO_ORIGIN, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: workflow }),
  };
  const queued = await request(`${base}/prompt`, init, COMFY_REQUEST_MS, (r) => r.json()).catch(() => {
    throw new Error(`ComfyUI не отвечает по адресу ${base}`);
  });
  const { prompt_id: id, node_errors: nodeErrors } = queued;
  if (!id) throw new Error(`ComfyUI отклонил задачу: ${JSON.stringify(nodeErrors).slice(0, 200)}`);

  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1000));
    const history = (await request(`${base}/history/${id}`, { headers: NO_ORIGIN }, COMFY_REQUEST_MS, (r) => r.json()))[id];
    if (history?.status?.status_str === "error") throw new Error("ComfyUI не смог сгенерировать картинку");
    const image = history?.outputs?.["10"]?.images?.[0];
    if (!image) continue;
    const query = new URLSearchParams({ filename: image.filename, subfolder: image.subfolder, type: image.type });
    const blob = await request(`${base}/view?${query}`, { headers: NO_ORIGIN }, COMFY_REQUEST_MS, (r) => r.blob());
    return new File([blob], "ai.png", { type: "image/png" });
  }
  throw new Error("ComfyUI не успел за 5 минут");
}

async function generateCloudflare(prompt: string): Promise<File> {
  const account = cfAccountStore.get().trim();
  const token = cfTokenStore.get().trim();
  if (!account || !token) throw new Error("Укажите Account ID и токен Cloudflare в настройках");
  const form = new FormData();
  form.append("prompt", prompt);
  form.append("width", String(WIDTH));
  form.append("height", String(HEIGHT));
  const init = { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form };
  return request(cfUrl(account, CF_IMAGE), init, GENERATE_MS, async (res) => {
    const json = await res.json().catch(() => null);
    const image = json?.result?.image;
    if (!res.ok || typeof image !== "string") throw new Error(apiError("Cloudflare", res.status, json));
    return base64ToFile(image);
  });
}

async function generateOpenRouter(prompt: string): Promise<File> {
  const key = openRouterKeyStore.get().trim();
  if (!key) throw new Error("Укажите ключ OpenRouter в настройках");
  const body = {
    model: OR_IMAGE,
    messages: [{ role: "user", content: prompt }],
    modalities: ["image"],
    image_config: { aspect_ratio: "16:9" },
  };
  const json = await postJson(OPENROUTER_CHAT_URL, key, body, GENERATE_MS);
  const url = json?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (typeof url !== "string") throw new Error("OpenRouter не вернул картинку");
  return base64ToFile(url);
}

function cfUrl(account: string, model: string) {
  return `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`;
}

function base64ToFile(data: string): File {
  const match = /^data:([^;]+);base64,(.*)$/.exec(data);
  const raw = atob(match ? match[2] : data);
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const type = match?.[1] ?? (bytes[0] === 0x89 ? "image/png" : "image/jpeg");
  return new File([bytes], `ai.${type.split("/")[1]}`, { type });
}
