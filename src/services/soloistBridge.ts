import type { RepeatMode } from "@/types/music";
import type {
  PublicSoloistConfig,
  SoloistStatus,
  SoloistUpdateResult,
  SoloistWsEvent,
} from "@/types/soloist";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function invokeTauri<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export const soloistIpc = {
  getConfig: () => invokeTauri<PublicSoloistConfig>("soloist_get_config"),
  saveConfig: (params: {
    apiKey?: string;
    deviceName: string;
    autoUpdate: boolean;
  }) =>
    invokeTauri<PublicSoloistConfig>("soloist_save_config", {
      apiKey: params.apiKey ?? null,
      deviceName: params.deviceName,
      autoUpdate: params.autoUpdate,
    }),
  getStatus: () => invokeTauri<SoloistStatus>("soloist_get_status"),
  checkAndUpdate: (force = false) =>
    invokeTauri<SoloistUpdateResult>("soloist_check_and_update", { force }),
  start: () => invokeTauri<SoloistStatus>("soloist_start"),
  stop: () => invokeTauri<SoloistStatus>("soloist_stop"),
};

export interface SoloistWsHandlers {
  onOpen?: () => void;
  onClose?: () => void;
  onEvent: (event: SoloistWsEvent) => void;
}

export class SoloistWsClient {
  private ws: WebSocket | null = null;
  private url: string | null = null;
  private handlers: SoloistWsHandlers;
  private shouldReconnect = false;
  private retryDelayMs = 600;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(handlers: SoloistWsHandlers) {
    this.handlers = handlers;
  }

  connect(wsUrl: string) {
    if (this.url === wsUrl && this.ws && this.ws.readyState <= WebSocket.OPEN) {
      return;
    }
    this.disconnect();
    this.url = wsUrl;
    this.shouldReconnect = true;
    this.retryDelayMs = 600;
    this.openSocket();
  }

  disconnect() {
    this.shouldReconnect = false;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.url = null;
  }

  private openSocket() {
    if (!this.url) return;
    const socket = new WebSocket(this.url);
    this.ws = socket;

    socket.onopen = () => {
      this.retryDelayMs = 600;
      this.handlers.onOpen?.();
      this.sendCommand("get_auth_state");
    };

    socket.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(String(msg.data)) as SoloistWsEvent;
        this.handlers.onEvent(parsed);
      } catch {
        // Ignore malformed frame
      }
    };

    socket.onclose = () => {
      this.ws = null;
      this.handlers.onClose?.();
      if (this.shouldReconnect && this.url) {
        const wait = this.retryDelayMs;
        this.retryDelayMs = Math.min(5000, Math.round(this.retryDelayMs * 1.6));
        this.retryTimer = setTimeout(() => this.openSocket(), wait);
      }
    };

    socket.onerror = () => {
      // onclose handles reconnect
    };
  }

  isOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  sendCommand(command: string, extra?: Record<string, unknown>): boolean {
    if (!this.isOpen() || !this.ws) return false;
    this.ws.send(
      JSON.stringify({
        type: "command",
        command,
        ...(extra ?? {}),
      }),
    );
    return true;
  }

  play(uri?: string) {
    return this.sendCommand("play", uri ? { uri } : undefined);
  }

  pause() {
    return this.sendCommand("pause");
  }

  skipNext() {
    return this.sendCommand("skip_next");
  }

  skipPrev() {
    return this.sendCommand("skip_prev");
  }

  seek(positionMs: number) {
    return this.sendCommand("seek", { position_ms: Math.max(0, Math.round(positionMs)) });
  }

  setVolume(volume: number) {
    return this.sendCommand("set_volume", {
      volume: Math.max(0, Math.min(100, Math.round(volume))),
    });
  }

  setShuffle(enabled: boolean) {
    return this.sendCommand("set_shuffle", { enabled });
  }

  setRepeat(mode: RepeatMode) {
    if (mode === "off") {
      this.sendCommand("set_repeat_track", { enabled: false });
      return this.sendCommand("set_repeat_context", { enabled: false });
    }
    if (mode === "context") {
      this.sendCommand("set_repeat_track", { enabled: false });
      return this.sendCommand("set_repeat_context", { enabled: true });
    }
    this.sendCommand("set_repeat_context", { enabled: false });
    return this.sendCommand("set_repeat_track", { enabled: true });
  }

  addToQueue(uri: string) {
    return this.sendCommand("add_to_queue", { uri });
  }

  activate() {
    return this.sendCommand("activate");
  }

  requestQueue(limit = 20) {
    return this.sendCommand("get_queue", { limit });
  }
}
