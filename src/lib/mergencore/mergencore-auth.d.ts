export interface MergenSession {
  uid: string;
  username: string;
  displayName?: string;
  email?: string;
  idToken?: string;
  refreshToken?: string;
  deviceId?: string;
  globalStatus?: string;
}

export interface MergenMountOptions {
  appId: string;
  appName: string;
  maxDevices?: number;
  polarity?: "obsidian" | "paper";
  label?: string;
  onSuccess?: (user: MergenSession) => void;
  onError?: (err: Error) => void;
}

export declare const MergenCore: {
  mountButton: (
    target: string | HTMLElement,
    options: MergenMountOptions,
  ) => HTMLButtonElement;
  openAuthModal: (options: MergenMountOptions) => void;
  restoreSession: (options?: {
    appId?: string;
  }) => Promise<MergenSession | null>;
};

export declare function mountButton(
  target: string | HTMLElement,
  options: MergenMountOptions,
): HTMLButtonElement;

export declare function restoreMergenSession(options?: {
  appId?: string;
}): Promise<MergenSession | null>;
