import { useEffect, useState } from "react";
import { coverCacheIpc } from "@/services/coverCacheIpc";
import { isTauriRuntime } from "@/services/soloistBridge";

export interface AlbumPalette {
  primary: string;
  secondary: string;
  tertiary: string;
}

const DEFAULT_PALETTE: AlbumPalette = {
  primary: "88, 92, 118",
  secondary: "52, 56, 74",
  tertiary: "32, 34, 46",
};

const paletteCache = new Map<string, AlbumPalette>();

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hp >= 0 && hp < 1) [r1, g1, b1] = [c, x, 0];
  else if (hp < 2) [r1, g1, b1] = [x, c, 0];
  else if (hp < 3) [r1, g1, b1] = [0, c, x];
  else if (hp < 4) [r1, g1, b1] = [0, x, c];
  else if (hp < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const m = l - c / 2;
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (max === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return [h, s, l];
}

function normalizeDarkRichColor(r: number, g: number, b: number): string {
  const [h, s, l] = rgbToHsl(r, g, b);
  const clampedS = Math.min(0.76, Math.max(0.24, s));
  const clampedL = Math.min(0.56, Math.max(0.24, l));
  const [nr, ng, nb] = hslToRgb(h, clampedS, clampedL);
  return `${nr}, ${ng}, ${nb}`;
}

function fallbackPaletteFromUrl(seed: string): AlbumPalette {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hue1 = Math.abs(hash) % 360;
  const hue2 = (hue1 + 38) % 360;
  const hue3 = (hue1 + 210) % 360;
  const [r1, g1, b1] = hslToRgb(hue1, 0.34, 0.36);
  const [r2, g2, b2] = hslToRgb(hue2, 0.28, 0.26);
  const [r3, g3, b3] = hslToRgb(hue3, 0.22, 0.18);
  return {
    primary: `${r1}, ${g1}, ${b1}`,
    secondary: `${r2}, ${g2}, ${b2}`,
    tertiary: `${r3}, ${g3}, ${b3}`,
  };
}

function loadImagePixels(src: string): Promise<AlbumPalette | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        const buckets = new Map<
          number,
          { weight: number; r: number; g: number; b: number }
        >();

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;

          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          if (lum < 18 || lum > 240) continue;

          const [h, s] = rgbToHsl(r, g, b);
          const hueBin = Math.floor(h / 24);
          const weight = 0.35 + s * 2.4;

          const existing = buckets.get(hueBin) ?? {
            weight: 0,
            r: 0,
            g: 0,
            b: 0,
          };
          existing.weight += weight;
          existing.r += r * weight;
          existing.g += g * weight;
          existing.b += b * weight;
          buckets.set(hueBin, existing);
        }

        const sorted = Array.from(buckets.entries())
          .sort((a, b) => b[1].weight - a[1].weight)
          .slice(0, 6);

        if (sorted.length === 0) {
          resolve(null);
          return;
        }

        const picked: Array<{ bin: number; color: string }> = [];
        for (const [bin, entry] of sorted) {
          const avgR = entry.r / entry.weight;
          const avgG = entry.g / entry.weight;
          const avgB = entry.b / entry.weight;
          const distTooClose = picked.some((p) => {
            const diff = Math.abs(p.bin - bin);
            return Math.min(diff, 15 - diff) <= 1;
          });
          if (picked.length === 0 || !distTooClose) {
            picked.push({
              bin,
              color: normalizeDarkRichColor(avgR, avgG, avgB),
            });
          }
          if (picked.length >= 3) break;
        }

        const primary = picked[0]?.color ?? DEFAULT_PALETTE.primary;
        const secondary = picked[1]?.color ?? primary;
        const tertiary = picked[2]?.color ?? secondary;

        resolve({ primary, secondary, tertiary });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function resolveCoverPalette(coverUrl: string): Promise<AlbumPalette> {
  const cached = paletteCache.get(coverUrl);
  if (cached) return cached;

  let sourceToSample = coverUrl;
  if (coverUrl.startsWith("https://") && isTauriRuntime()) {
    try {
      const map = await coverCacheIpc.cacheDiscoverCovers([coverUrl]);
      if (map[coverUrl]) {
        sourceToSample = map[coverUrl];
      }
    } catch {
      // fall through to direct load / hash fallback
    }
  }

  let extracted: AlbumPalette | null = null;
  if (!coverUrl.startsWith("data:image/svg+xml")) {
    extracted = await loadImagePixels(sourceToSample);
  }

  const finalPalette = extracted ?? fallbackPaletteFromUrl(coverUrl);
  paletteCache.set(coverUrl, finalPalette);
  return finalPalette;
}

/**
 * Extracts and caches a tasteful 3-tone dark-friendly RGB palette ("R, G, B")
 * from the active album artwork for dynamic atmospheric gradients.
 */
export function useAlbumPalette(coverUrl?: string): AlbumPalette {
  const [palette, setPalette] = useState<AlbumPalette>(() => {
    if (!coverUrl) return DEFAULT_PALETTE;
    return paletteCache.get(coverUrl) ?? fallbackPaletteFromUrl(coverUrl);
  });

  useEffect(() => {
    if (!coverUrl) {
      setPalette(DEFAULT_PALETTE);
      return;
    }

    const immediate = paletteCache.get(coverUrl);
    if (immediate) {
      setPalette(immediate);
      return;
    }

    let cancelled = false;
    setPalette(fallbackPaletteFromUrl(coverUrl));

    void resolveCoverPalette(coverUrl).then((resolved) => {
      if (!cancelled) {
        setPalette(resolved);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [coverUrl]);

  return palette;
}
