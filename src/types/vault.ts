export interface VaultRecord {
  id: string;
  name: string;
  storagePath: string;
  mountPoint: string;
  format: string;
  mounted: boolean;
  createdAt: string;
}

export interface SystemStatus {
  securefsVersion: string;
  winfspStatus: string;
  securefsPath?: string;
  setupComplete?: boolean;
}
