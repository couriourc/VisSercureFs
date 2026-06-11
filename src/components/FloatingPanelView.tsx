import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  FolderOpen,
  KeyRound,
  Loader2,
  Minus,
  Plus,
  Settings,
  Unplug,
} from "lucide-react";
import type { AppPreferences, ThemeMode, UiMode } from "@/types/preferences";
import type { VaultRecord } from "@/types/vault";
import { mountVault, openInExplorer, unmountVault } from "@/lib/api";
import {
  FloatCreatePanel,
  FloatImportPanel,
  FloatSettingsPanel,
  type FloatPanel,
} from "@/components/FloatInlinePanels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface FloatingPanelViewProps {
  vaults: VaultRecord[];
  panel: FloatPanel;
  onPanelChange: (panel: FloatPanel) => void;
  mountRequestId?: string | null;
  prefs: AppPreferences | null;
  onChanged: () => void;
  onVaultUpdated?: (vault: VaultRecord) => void;
  onThemeChange: (theme: ThemeMode) => Promise<void>;
  onTrayModeChange: (enabled: boolean) => Promise<void>;
  onUiModeChange: (mode: UiMode) => Promise<void>;
  onMountRequestHandled?: () => void;
}

function VaultRow({
  vault,
  expanded,
  autoMount,
  onToggle,
  onChanged,
  onVaultUpdated,
  onAutoMountHandled,
}: {
  vault: VaultRecord;
  expanded: boolean;
  autoMount?: boolean;
  onToggle: () => void;
  onChanged: () => void;
  onVaultUpdated?: (vault: VaultRecord) => void;
  onAutoMountHandled?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [mounting, setMounting] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!expanded) {
      setMounting(false);
      setPassword("");
      setError(null);
      return;
    }
    if (vault.mounted) {
      setMounting(false);
      setPassword("");
      setError(null);
      return;
    }
    if (autoMount && !vault.mounted) {
      setMounting(true);
      onAutoMountHandled?.();
    }
  }, [expanded, autoMount, vault.mounted, onAutoMountHandled]);

  const handleMount = async () => {
    if (!password) {
      setError("请输入密码");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await mountVault(vault.id, password);
      setMounting(false);
      setPassword("");
      onVaultUpdated?.(updated);
    } catch (e) {
      setError(String(e));
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleUnmount = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await unmountVault(vault.id);
      onVaultUpdated?.(updated);
    } catch (e) {
      setError(String(e));
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border bg-background/80 p-2.5">
      <button
        type="button"
        className="flex w-full items-center gap-2 text-left"
        onClick={onToggle}
      >
        <span
          className={cn(
            "h-2 w-2 shrink-0 rounded-full",
            vault.mounted ? "bg-emerald-500" : "bg-muted-foreground/40",
          )}
        />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {vault.name}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {vault.mountPoint}
        </span>
      </button>

      {expanded && (
        <div className="mt-2 space-y-2 border-t pt-2">
          {vault.mounted ? (
            <div className="flex gap-1.5">
              <Button
                size="sm"
                className="flex-1 gap-1 text-xs"
                onClick={() => openInExplorer(vault.mountPoint, "mount")}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                打开
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1 gap-1 text-xs"
                disabled={busy}
                onClick={handleUnmount}
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Unplug className="h-3.5 w-3.5" />
                )}
                卸载
              </Button>
            </div>
          ) : mounting ? (
            <div className="space-y-2">
              <Input
                type="password"
                placeholder="输入密码"
                className="h-8 text-xs"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleMount();
                }}
              />
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  className="flex-1 text-xs"
                  disabled={busy}
                  onClick={handleMount}
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  挂载
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs"
                  onClick={() => {
                    setMounting(false);
                    setPassword("");
                    setError(null);
                  }}
                >
                  取消
                </Button>
              </div>
            </div>
          ) : (
            <Button
              size="sm"
              className="w-full gap-1.5 text-xs"
              disabled={busy}
              onClick={() => setMounting(true)}
            >
              <KeyRound className="h-3.5 w-3.5" />
              挂载
            </Button>
          )}
          {error && (
            <p className="text-xs leading-snug text-destructive">{error}</p>
          )}
        </div>
      )}
    </div>
  );
}

export function FloatingPanelView({
  vaults,
  panel,
  onPanelChange,
  mountRequestId,
  prefs,
  onChanged,
  onVaultUpdated,
  onThemeChange,
  onTrayModeChange,
  onUiModeChange,
  onMountRequestHandled,
}: FloatingPanelViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingMountId, setPendingMountId] = useState<string | null>(null);

  useEffect(() => {
    if (!mountRequestId) return;
    onPanelChange("list");
    setExpandedId(mountRequestId);
    setPendingMountId(mountRequestId);
    onMountRequestHandled?.();
  }, [mountRequestId, onMountRequestHandled, onPanelChange]);

  useEffect(() => {
    if (vaults.length > 0 && !expandedId) {
      setExpandedId(vaults[0].id);
    }
  }, [vaults, expandedId]);

  const hideWindow = () => getCurrentWindow().hide();

  return (
    <div className="box-border flex h-full min-h-0 w-full max-w-full flex-col p-1">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border/50 bg-card shadow-xl shadow-black/25">
        <div className="flex shrink-0 items-center gap-1 border-b bg-muted/40 px-1 py-1">
          <div
            className="flex min-w-0 flex-1 items-center gap-1.5 px-1"
            data-tauri-drag-region
          >
            <img src="/logo.png" alt="" className="h-5 w-5 rounded-md" />
            <span className="truncate text-xs font-medium">Vis SecureFS</span>
          </div>
          {panel === "list" && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 shrink-0"
              onClick={() => onPanelChange("settings")}
            >
              <Settings className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 shrink-0"
            onClick={hideWindow}
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-3">
          {panel === "create" && (
            <FloatCreatePanel
              onBack={() => onPanelChange("list")}
              onDone={onChanged}
            />
          )}
          {panel === "import" && (
            <FloatImportPanel
              onBack={() => onPanelChange("list")}
              onDone={onChanged}
            />
          )}
          {panel === "settings" && (
            <FloatSettingsPanel
              prefs={prefs}
              onBack={() => onPanelChange("list")}
              onThemeChange={onThemeChange}
              onTrayModeChange={onTrayModeChange}
              onUiModeChange={onUiModeChange}
            />
          )}
          {panel === "list" && (
            <>
              {vaults.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-4 text-center">
                  <p className="text-sm text-muted-foreground">暂无加密卷</p>
                  <Button
                    size="sm"
                    className="gap-1.5"
                    onClick={() => onPanelChange("create")}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新建
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {vaults.map((vault) => (
                    <VaultRow
                      key={vault.id}
                      vault={vault}
                      expanded={expandedId === vault.id}
                      autoMount={pendingMountId === vault.id}
                      onToggle={() =>
                        setExpandedId((id) =>
                          id === vault.id ? null : vault.id,
                        )
                      }
                  onChanged={onChanged}
                  onVaultUpdated={onVaultUpdated}
                  onAutoMountHandled={() => setPendingMountId(null)}
                    />
                  ))}
                  <div className="flex gap-1 pt-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="flex-1 gap-1 text-xs"
                      onClick={() => onPanelChange("create")}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      新建
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="flex-1 text-xs"
                      onClick={() => onPanelChange("import")}
                    >
                      导入
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
