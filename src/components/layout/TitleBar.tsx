import React, { useState } from "react";
import { Copy, Minus, Square, X } from "lucide-react";
import { SemrukLogo } from "@/components/ui/SemrukLogo";

const isTauriRuntime = () =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const TitleBar: React.FC = () => {
  const [isMaximized, setIsMaximized] = useState(false);

  const handleMinimize = async () => {
    if (!isTauriRuntime()) return;
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().minimize();
  };

  const handleToggleMaximize = async () => {
    if (!isTauriRuntime()) return;
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    await win.toggleMaximize();
    setIsMaximized(await win.isMaximized());
  };

  const handleClose = async () => {
    if (!isTauriRuntime()) return;
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().close();
  };

  return (
    <header
      data-tauri-drag-region
      className="relative z-50 flex h-10 w-full shrink-0 items-center justify-between border-b border-[var(--semruk-border)] bg-[var(--semruk-bg)] px-4"
    >
      <div
        data-tauri-drag-region
        className="pointer-events-none flex items-center gap-2"
      >
        <SemrukLogo className="h-5 w-5 shrink-0" />
        <span className="text-[13px] font-medium tracking-[-0.01em] text-[var(--semruk-muted)]">
          Semruk Player
        </span>
      </div>

      <div className="flex items-center">
        <button
          type="button"
          onClick={handleMinimize}
          title="Küçült"
          className="flex h-10 w-10 cursor-pointer items-center justify-center text-[var(--semruk-muted)] transition-colors hover:bg-white/5 hover:text-[var(--semruk-text)]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleToggleMaximize}
          title={isMaximized ? "Küçült" : "Ekranı Kapla"}
          className="flex h-10 w-10 cursor-pointer items-center justify-center text-[var(--semruk-muted)] transition-colors hover:bg-white/5 hover:text-[var(--semruk-text)]"
        >
          {isMaximized ? (
            <Copy className="h-3 w-3" />
          ) : (
            <Square className="h-3 w-3" />
          )}
        </button>
        <button
          type="button"
          onClick={handleClose}
          title="Kapat"
          className="flex h-10 w-10 cursor-pointer items-center justify-center text-[var(--semruk-muted)] transition-colors hover:bg-[var(--semruk-text)] hover:text-[var(--semruk-bg)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
};
