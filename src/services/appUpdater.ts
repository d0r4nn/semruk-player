import { isTauriRuntime } from "@/services/soloistBridge";

export const APP_VERSION = "1.5.0";

export interface AppUpdateInfo {
  version: string;
  notes?: string;
  date?: string;
}

export async function checkAppUpdate(): Promise<AppUpdateInfo | null> {
  if (!isTauriRuntime()) return null;
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (!update) return null;
    return {
      version: update.version,
      notes: update.body ?? undefined,
      date: update.date ?? undefined,
    };
  } catch {
    // Offline, 404 (no GitHub Release published yet), or endpoint unreachable
    return null;
  }
}

export async function downloadAndInstallUpdate(
  onProgress?: (pct: number) => void,
): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { check } = await import("@tauri-apps/plugin-updater");
  const { relaunch } = await import("@tauri-apps/plugin-process");

  const update = await check();
  if (!update) return false;

  let totalBytes = 0;
  let downloadedBytes = 0;

  await update.downloadAndInstall((event) => {
    if (event.event === "Started") {
      totalBytes = event.data.contentLength ?? 0;
      downloadedBytes = 0;
      onProgress?.(0);
    } else if (event.event === "Progress") {
      downloadedBytes += event.data.chunkLength;
      if (totalBytes > 0) {
        onProgress?.(Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)));
      }
    } else if (event.event === "Finished") {
      onProgress?.(100);
    }
  });

  await relaunch();
  return true;
}
