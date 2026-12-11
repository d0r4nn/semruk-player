import React from "react";
import { motion } from "framer-motion";
import { Compass, Home, Library, Mic2, Settings } from "lucide-react";
import { Dock, DockIcon } from "@/components/ui/dock";
import { usePlayerStore } from "@/store/usePlayerStore";
import type { PageId } from "@/types/music";
import { cn } from "@/lib/utils";

const NAV_ITEMS: {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "home", label: "Ana Sayfa", icon: Home },
  { id: "library", label: "Kitaplık", icon: Library },
  { id: "discover", label: "Şarkı Keşfet", icon: Compass },
  { id: "now-playing", label: "Sahne & Sözler", icon: Mic2 },
  { id: "settings", label: "Ayarlar", icon: Settings },
];

export const FloatingNavBar: React.FC = () => {
  const { activePage, setActivePage, openNowPlaying, settings } =
    usePlayerStore();
  const isEditorial = settings.theme === "editorial-luxury";

  return (
    <nav
      aria-label="Ana Navigasyon"
      className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2"
    >
      <Dock
        iconSize={40}
        iconMagnification={54}
        iconDistance={110}
        disableMagnification={settings.reducedMotion}
        className={cn(
          "semruk-dock-glass mt-0 h-[58px] gap-2.5 px-3",
          isEditorial ? "rounded-xl" : "rounded-2xl",
        )}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <DockIcon
              key={item.id}
              onClick={() =>
                item.id === "now-playing"
                  ? openNowPlaying()
                  : setActivePage(item.id)
              }
              title={item.label}
              className={cn(
                "group relative transition-colors",
                isEditorial ? "rounded-lg" : "rounded-xl",
                isActive
                  ? "bg-white/14 text-[var(--semruk-text)] ring-1 ring-white/25"
                  : "bg-white/[0.04] text-[var(--semruk-muted)] hover:bg-white/10 hover:text-[var(--semruk-text)]",
              )}
            >
              {/* Hover Tooltip */}
              <span className="semruk-pill-glass pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium text-[var(--semruk-text)] opacity-0 transition-all duration-150 group-hover:-top-10 group-hover:opacity-100">
                {item.label}
              </span>

              <Icon className="h-[18px] w-[18px]" />

              {isActive && (
                <motion.span
                  layoutId="semruk-dock-active-dot"
                  transition={{ type: "spring", stiffness: 380, damping: 28 }}
                  className="absolute -bottom-1 h-1 w-3.5 rounded-full bg-[var(--semruk-text)]"
                />
              )}
            </DockIcon>
          );
        })}
      </Dock>
    </nav>
  );
};
