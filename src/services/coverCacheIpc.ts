import { isTauriRuntime } from "@/services/soloistBridge";

export interface CoverCacheStats {
  file_count: number;
  total_bytes: number;
}

async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export const coverCacheIpc = {
  cacheDiscoverCovers: async (
    urls: string[],
  ): Promise<Record<string, string>> => {
    if (!isTauriRuntime() || urls.length === 0) return {};
    return invokeTauri<Record<string, string>>("cache_discover_covers", {
      urls,
    });
  },
  getStats: async (): Promise<CoverCacheStats> => {
    if (!isTauriRuntime()) return { file_count: 0, total_bytes: 0 };
    return invokeTauri<CoverCacheStats>("get_cover_cache_stats");
  },
  clear: async (): Promise<CoverCacheStats> => {
    if (!isTauriRuntime()) return { file_count: 0, total_bytes: 0 };
    return invokeTauri<CoverCacheStats>("clear_cover_cache");
  },
};
