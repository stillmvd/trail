import { fetch } from "@tauri-apps/plugin-http";
import { createLocalStore } from "./localStore";

export const openRouterKeyStore = createLocalStore<string>("trail.imagegen.openRouterKey", "");

export const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";

export async function request<T>(
  url: string,
  init: Parameters<typeof fetch>[1],
  timeoutMs: number,
  read: (res: Response) => Promise<T>,
): Promise<T> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const result = await read(await fetch(url, { ...init, signal: ctrl.signal }));
    if (!ctrl.signal.aborted) return result;
  } catch (e) {
    if (!ctrl.signal.aborted) throw e;
  } finally {
    window.clearTimeout(timer);
  }
  throw new Error(`${new URL(url).hostname}: сервер не ответил за ${timeoutMs / 1000} секунд`);
}

export function postJson(url: string, token: string, body: unknown, timeoutMs = 60_000) {
  const init = {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
  return request(url, init, timeoutMs, async (res) => {
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(apiError(new URL(url).hostname, res.status, json));
    return json;
  });
}

export function apiError(source: string, status: number, json: unknown) {
  const j = json as { error?: { message?: string }; errors?: { message?: string }[] } | null;
  const message = j?.error?.message ?? j?.errors?.[0]?.message;
  return `${source}: ${message ?? `ошибка ${status}`}`;
}
