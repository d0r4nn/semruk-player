import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Laptop,
  MonitorSpeaker,
  RefreshCw,
  Smartphone,
  Speaker,
  Tv,
} from "lucide-react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { cn } from "@/lib/utils";

interface DevicePickerPopoverProps {
  placement?: "top" | "bottom";
  onOpenChange?: (open: boolean) => void;
  buttonClassName?: string;
}

function renderDeviceIcon(type: string) {
  const lower = type.toLowerCase();
  if (lower.includes("smartphone")) return <Smartphone className="h-4 w-4" />;
  if (lower.includes("speaker") || lower.includes("avr")) {
    return <Speaker className="h-4 w-4" />;
  }
  if (lower.includes("tv") || lower.includes("cast")) {
    return <Tv className="h-4 w-4" />;
  }
  return <Laptop className="h-4 w-4" />;
}

export const DevicePickerPopover: React.FC<DevicePickerPopoverProps> = ({
  placement = "top",
  onOpenChange,
  buttonClassName,
}) => {
  const {
    spotifyLoggedIn,
    spotifyDevices,
    devicesLoading,
    refreshSpotifyDevices,
    transferToDevice,
    setActivePage,
  } = usePlayerStore();

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    onOpenChange?.(next);
    if (next && spotifyLoggedIn) {
      void refreshSpotifyDevices();
    }
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        onOpenChange?.(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [open, onOpenChange]);

  const activeDevice = spotifyDevices.find((d) => d.isActive);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        title={
          activeDevice
            ? `Cihaz: ${activeDevice.name}`
            : "Spotify Connect Cihazları"
        }
        className={cn(
          "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors",
          open || activeDevice
            ? "text-[#1ED760] hover:bg-white/10"
            : "text-[var(--semruk-muted)] hover:bg-white/10 hover:text-[var(--semruk-text)]",
          buttonClassName,
        )}
      >
        <MonitorSpeaker className="h-3.5 w-3.5" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{
              opacity: 0,
              y: placement === "top" ? 8 : -8,
              scale: 0.97,
            }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: placement === "top" ? 6 : -6,
              scale: 0.97,
            }}
            transition={{ duration: 0.14 }}
            className={cn(
              "semruk-card absolute right-0 z-50 w-72 overflow-hidden p-3 shadow-2xl",
              placement === "top" ? "bottom-11" : "top-11",
            )}
          >
            <div className="mb-2.5 flex items-center justify-between border-b border-[var(--semruk-border)] pb-2">
              <div>
                <p className="text-xs font-bold text-[var(--semruk-text)]">
                  Spotify Connect Cihazları
                </p>
                <p className="text-[10.5px] text-[var(--semruk-muted)]">
                  Tek tıkla ses çıkışını aktar
                </p>
              </div>
              {spotifyLoggedIn && (
                <button
                  type="button"
                  disabled={devicesLoading}
                  onClick={() => void refreshSpotifyDevices()}
                  title="Cihazları yenile"
                  className="cursor-pointer rounded-full p-1 text-[var(--semruk-muted)] hover:bg-white/10 hover:text-[var(--semruk-text)]"
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", devicesLoading && "animate-spin")}
                  />
                </button>
              )}
            </div>

            {!spotifyLoggedIn ? (
              <div className="space-y-2 py-2 text-center">
                <p className="text-xs text-[var(--semruk-muted)]">
                  Cihaz aktarımı için önce Spotify Web API bağlantısı yapmalısın.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenChange?.(false);
                    setActivePage("settings");
                  }}
                  className="cursor-pointer rounded-full bg-[#F4F2EC] px-3 py-1 text-[11px] font-semibold text-[#08080B]"
                >
                  Ayarlar&apos;a Git
                </button>
              </div>
            ) : spotifyDevices.length === 0 ? (
              <div className="py-4 text-center text-xs text-[var(--semruk-muted)]">
                {devicesLoading
                  ? "Aktif cihazlar taranıyor..."
                  : "Aktif Connect cihazı bulunamadı. Telefonundan veya Soloist'ten bir cihaz aç."}
              </div>
            ) : (
              <div className="max-h-60 space-y-1 overflow-y-auto no-scrollbar">
                {spotifyDevices.map((dev) => (
                  <button
                    key={dev.id}
                    type="button"
                    disabled={dev.isRestricted}
                    onClick={() => {
                      void transferToDevice(dev.id);
                      setOpen(false);
                      onOpenChange?.(false);
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors disabled:opacity-45",
                      dev.isActive
                        ? "bg-[#1ED760]/12 text-[#1ED760]"
                        : "text-[var(--semruk-text)] hover:bg-white/[0.06]",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0">
                        {renderDeviceIcon(dev.type)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">
                          {dev.name}
                        </p>
                        <p className="truncate text-[10px] opacity-75">
                          {dev.isActive ? "Şu An Aktif" : dev.type}
                          {dev.volumePercent !== null
                            ? ` • %${dev.volumePercent}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    {dev.isActive && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
