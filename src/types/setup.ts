export interface SetupStatus {
  setupComplete: boolean;
  winfspInstalled: boolean;
  securefsInstalled: boolean;
  securefsPath?: string;
  winfspDetail: string;
  securefsDetail: string;
  bundledWinfspAvailable: boolean;
  bundledSecurefsAvailable: boolean;
  bundledWinfspPath?: string;
  bundledSecurefsPath?: string;
  toolsDir: string;
}
