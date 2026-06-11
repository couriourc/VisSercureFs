import { invoke } from "@tauri-apps/api/core";
import type { AppPreferences, ThemeMode, UiMode } from "@/types/preferences";
import type { SetupStatus } from "@/types/setup";
import type { SystemStatus, VaultRecord } from "@/types/vault";

export async function getSystemStatus(): Promise<SystemStatus> {
  return invoke<SystemStatus>("get_system_status");
}

export async function getSetupStatus(): Promise<SetupStatus> {
  return invoke<SetupStatus>("get_setup_status");
}

export async function installBundledWinfsp(): Promise<string> {
  return invoke<string>("install_bundled_winfsp");
}

export async function installBundledSecurefs(): Promise<string> {
  return invoke<string>("install_bundled_securefs");
}

export async function runSetupAutoIntegrate(): Promise<SetupStatus> {
  return invoke<SetupStatus>("run_setup_auto_integrate");
}

export async function completeSetup(): Promise<SetupStatus> {
  return invoke<SetupStatus>("complete_setup");
}

export async function getPreferences(): Promise<AppPreferences> {
  return invoke<AppPreferences>("get_preferences");
}

export async function setPreferences(patch: {
  theme?: ThemeMode;
  trayMode?: boolean;
  uiMode?: UiMode;
}): Promise<AppPreferences> {
  return invoke<AppPreferences>("set_preferences", {
    theme: patch.theme,
    trayMode: patch.trayMode,
    uiMode: patch.uiMode,
  });
}

export async function showMainWindow(): Promise<void> {
  return invoke("show_main_window");
}

export async function listVaults(): Promise<VaultRecord[]> {
  return invoke<VaultRecord[]>("list_vaults");
}

export async function createVault(params: {
  name: string;
  storagePath: string;
  mountPoint: string;
  password: string;
  format: "lite" | "full";
}): Promise<VaultRecord> {
  return invoke("create_securefs_vault", {
    name: params.name,
    storagePath: params.storagePath,
    mountPoint: params.mountPoint,
    password: params.password,
    format: params.format,
  });
}

export async function registerVault(params: {
  name: string;
  storagePath: string;
  mountPoint: string;
  format: string;
}): Promise<VaultRecord> {
  return invoke("register_vault", { ...params });
}

export async function removeVault(id: string): Promise<void> {
  return invoke("remove_vault", { id });
}

export async function mountVault(
  id: string,
  password: string,
): Promise<VaultRecord> {
  return invoke("mount_securefs_vault", { id, password });
}

export async function unmountVault(id: string): Promise<VaultRecord> {
  return invoke("unmount_securefs_vault", { id });
}

export async function refreshMountState(id: string): Promise<VaultRecord> {
  return invoke("refresh_vault_mount_state", { id });
}

export async function changePassword(
  id: string,
  oldPassword: string,
  newPassword: string,
): Promise<void> {
  return invoke("change_vault_password", {
    id,
    oldPassword,
    newPassword,
  });
}

export async function openInExplorer(
  path: string,
  kind: "mount" | "storage" = "storage",
): Promise<void> {
  return invoke("open_in_explorer", { path, kind });
}
