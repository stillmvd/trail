import { invoke } from "@tauri-apps/api/core";
import { appDataDir, documentDir, join } from "@tauri-apps/api/path";
import { relaunch } from "@tauri-apps/plugin-process";
import { createLocalStore } from "./localStore";
import { getDb } from "@/db/database";

export type BackupInterval = "day" | "week";

export const backupEnabledStore = createLocalStore<"1" | "0">("trail.backup.enabled", import.meta.env.DEV ? "0" : "1");
// Путь абсолютный: перенос старого значения увёл бы бэкапы в папку с прежним именем,
// которую Rust молча пересоздал бы. Сбрасываем на дефолт.
export const backupDirStore = createLocalStore<string>("trail.backup.dir", "", false);
export const backupIntervalStore = createLocalStore<BackupInterval>("trail.backup.interval", "week");
export const backupKeepStore = createLocalStore<string>("trail.backup.keep", "5");
export const backupLastStore = createLocalStore<string>("trail.backup.last", "");
export const backupErrorStore = createLocalStore<string>("trail.backup.error", "");

const INTERVAL_MS: Record<BackupInterval, number> = {
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
};

function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

// Папка по умолчанию — в Документах, а не в AppData: бэкап рядом с боевой БД теряется
// вместе с ней. Rust создаёт её при первом архиве.
export async function defaultBackupDir(): Promise<string> {
  return join(await documentDir(), "Trail", "backups");
}

export async function resolveBackupDir(): Promise<string> {
  return backupDirStore.get() || (await defaultBackupDir());
}

let running: Promise<string> | null = null;

export function runBackup(destDir: string, keep: number): Promise<string> {
  running ??= createBackup(destDir, keep)
    .catch((e) => {
      backupErrorStore.set(String(e));
      throw e;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

async function createBackup(destDir: string, keep: number): Promise<string> {
  await invoke("clean_backup_leftovers", { destDir });
  const snapshot = await join(await appDataDir(), `backup-snapshot-${Date.now()}.db`);
  const db = await getDb();
  // VACUUM INTO не принимает плейсхолдеры — путь подставляем строкой, экранируя кавычки.
  await db.execute(`VACUUM INTO '${snapshot.replace(/'/g, "''")}'`);

  const dest = await join(destDir, `timeline-backup-${stamp(new Date())}.zip`);
  const created = await invoke<string>("create_backup", { dbSnapshot: snapshot, dest, keep });
  backupLastStore.set(String(Date.now()));
  backupErrorStore.set("");
  return created;
}

export async function restoreBackup(zipPath: string): Promise<void> {
  await invoke("restore_backup", { zipPath });
  await relaunch();
}

export async function maybeAutoBackup(): Promise<void> {
  if (backupEnabledStore.get() !== "1") return;

  const last = Number(backupLastStore.get() || 0);
  const due = INTERVAL_MS[backupIntervalStore.get()];
  if (last && Date.now() - last < due) return;

  const db = await getDb();
  const [{ filled }] = await db.select<{ filled: number }[]>(
    "SELECT EXISTS(SELECT 1 FROM events) OR EXISTS(SELECT 1 FROM people) OR EXISTS(SELECT 1 FROM marks) AS filled",
  );
  if (!filled) return;

  await runBackup(await resolveBackupDir(), Number(backupKeepStore.get() || 0));
}
