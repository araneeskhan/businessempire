export interface PlayUpdateInfo {
  installedVersionCode: number;
  availableVersionCode: number;
  available: boolean;
  flexibleAllowed: boolean;
  installStatus: number;
}
export interface PlayUpdateEvent { installStatus: number; bytesDownloaded: number; totalBytes: number }
export interface PlayUpdateAdapter {
  check(): Promise<PlayUpdateInfo | null>;
  start(): Promise<'accepted' | 'cancelled' | 'ready' | 'unavailable'>;
  complete(): Promise<void>;
  openStore(): Promise<void>;
  subscribe(listener: (event: PlayUpdateEvent) => void): () => void;
}
export const INSTALL_STATUS = { pending: 1, downloading: 2, installing: 3, installed: 4, failed: 5, cancelled: 6, downloaded: 11 } as const;
