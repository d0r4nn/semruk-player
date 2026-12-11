import { useCallback, useEffect, useState } from "react";
import { coverCacheIpc } from "@/services/coverCacheIpc";
import type { Track } from "@/types/music";

// Global in-memory decoded cache + Rust disk-cached data URI map
const decodedCache = new Map<string, HTMLImageElement>();
const resolvedUrlMap = new Map<string, string>();

export function useCoverPreloader(tracks: Track[]) {
  const [cachedCount, setCachedCount] = useState<number>(() =>
    tracks.filter((t) => decodedCache.has(t.coverUrl)).length,
  );
  const [, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let loaded = 0;

    const decodeUrl = async (originalUrl: string, effectiveUrl: string) => {
      if (decodedCache.has(originalUrl)) {
        loaded += 1;
        if (!cancelled) setCachedCount(loaded);
        return;
      }

      const img = new Image();
      img.decoding = "async";
      img.src = effectiveUrl;

      try {
        if (typeof img.decode === "function") {
          await img.decode();
        } else {
          await new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          });
        }
        decodedCache.set(originalUrl, img);
      } catch {
        decodedCache.set(originalUrl, img);
      }

      loaded += 1;
      if (!cancelled) {
        setCachedCount(loaded);
      }
    };

    const run = async () => {
      // 1. Download & disk-cache remote HTTPS covers in parallel via Rust
      const remoteToCache = tracks
        .map((t) => t.coverUrl)
        .filter(
          (url) => url.startsWith("https://") && !resolvedUrlMap.has(url),
        );

      if (remoteToCache.length > 0) {
        try {
          const diskMap =
            await coverCacheIpc.cacheDiscoverCovers(remoteToCache);
          let updated = false;
          for (const [orig, dataUri] of Object.entries(diskMap)) {
            resolvedUrlMap.set(orig, dataUri);
            updated = true;
          }
          if (updated && !cancelled) {
            setVersion((v) => v + 1);
          }
        } catch {
          // Non-fatal: fall back to direct remote URL
        }
      }

      // 2. Decode into GPU textures so Discover card swipes run at 0ms latency
      await Promise.all(
        tracks.map((t) =>
          decodeUrl(t.coverUrl, resolvedUrlMap.get(t.coverUrl) ?? t.coverUrl),
        ),
      );
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [tracks]);

  const getResolvedCoverUrl = useCallback(
    (url: string) => resolvedUrlMap.get(url) ?? url,
    [],
  );

  return {
    cachedCount,
    totalCount: tracks.length,
    isReady: tracks.length > 0 && cachedCount >= tracks.length,
    getResolvedCoverUrl,
  };
}
