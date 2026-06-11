export interface TrayActionPayload {
  action: "create" | "import" | "mount";
  vaultId?: string;
}
