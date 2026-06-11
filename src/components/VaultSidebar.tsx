import { useState } from "react";
import {
  KeyRound,
  Link2,
  Loader2,
  Plus,
  Trash2,
  Unplug,
} from "lucide-react";
import type { VaultRecord } from "@/types/vault";
import {
  mountVault,
  refreshMountState,
  removeVault,
  unmountVault,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface VaultSidebarProps {
  vaults: VaultRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChanged: () => void;
  onVaultUpdated?: (vault: VaultRecord) => void;
  onCreateClick: () => void;
  onImportClick: () => void;
}

export function VaultSidebar({
  vaults,
  selectedId,
  onSelect,
  onChanged,
  onVaultUpdated,
  onCreateClick,
  onImportClick,
}: VaultSidebarProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [mountDialogId, setMountDialogId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const run = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setError(null);
    setStatusMsg(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyId(null);
      setStatusMsg(null);
    }
  };

  const handleUnmount = async (vault: VaultRecord) => {
    setBusyId(vault.id);
    setError(null);
    setStatusMsg("正在卸载，请稍候…");
    try {
      const updated = await unmountVault(vault.id);
      setStatusMsg(null);
      onVaultUpdated?.(updated);
    } catch (e) {
      setError(String(e));
      setStatusMsg(null);
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  const handleMount = async (vault: VaultRecord) => {
    if (!password) {
      setError("请输入密码");
      return;
    }
    setBusyId(vault.id);
    setError(null);
    setStatusMsg("正在挂载，请稍候…");
    try {
      const updated = await mountVault(vault.id, password);
      setMountDialogId(null);
      setPassword("");
      setStatusMsg(null);
      onVaultUpdated?.(updated);
    } catch (e) {
      setError(String(e));
      setStatusMsg(null);
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r bg-card/50">
      <div className="flex items-center justify-between border-b px-4 py-4">
        <h2 className="text-sm font-semibold">加密卷</h2>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={onImportClick}>
            导入
          </Button>
          <Button size="sm" variant="outline" onClick={onCreateClick}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {statusMsg && !error && (
        <p className="border-b px-4 py-2 text-xs text-muted-foreground">
          {statusMsg}
        </p>
      )}
      {error && (
        <p className="border-b px-4 py-2 text-xs text-destructive">{error}</p>
      )}

      <ul className="flex-1 overflow-y-auto p-2">
        {vaults.length === 0 && (
          <li className="px-2 py-6 text-center text-xs text-muted-foreground">
            暂无卷，点击「新建」创建 securefs 卷
          </li>
        )}
        {vaults.map((vault) => (
          <li key={vault.id} className="mb-1">
            <button
              type="button"
              onClick={() => onSelect(vault.id)}
              className={cn(
                "w-full rounded-lg px-3 py-2.5 text-left transition-colors",
                selectedId === vault.id
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-accent",
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    vault.mounted ? "bg-emerald-400" : "bg-muted-foreground/50",
                  )}
                />
                <span className="truncate text-sm font-medium">{vault.name}</span>
              </div>
              <p
                className={cn(
                  "mt-1 truncate text-xs",
                  selectedId === vault.id
                    ? "text-primary-foreground/80"
                    : "text-muted-foreground",
                )}
              >
                {vault.mountPoint}
              </p>
            </button>

            {selectedId === vault.id && (
              <div className="mt-1 flex flex-wrap gap-1 px-1 pb-2">
                {vault.mounted ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busyId === vault.id}
                    onClick={() => handleUnmount(vault)}
                  >
                    {busyId === vault.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Unplug className="h-3 w-3" />
                    )}
                    卸载
                  </Button>
                ) : (
                  <Dialog
                    open={mountDialogId === vault.id}
                    onOpenChange={(open) =>
                      setMountDialogId(open ? vault.id : null)
                    }
                  >
                    <DialogTrigger asChild>
                      <Button size="sm" variant="secondary">
                        <KeyRound className="h-3 w-3" />
                        挂载
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>挂载 {vault.name}</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-3">
                        <div>
                          <Label htmlFor="mount-pass">密码</Label>
                          <Input
                            id="mount-pass"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleMount(vault);
                            }}
                          />
                        </div>
                        <Button
                          className="w-full"
                          disabled={busyId === vault.id}
                          onClick={() => handleMount(vault)}
                        >
                          {busyId === vault.id && (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          )}
                          确认挂载
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyId === vault.id}
                  onClick={() =>
                    run(vault.id, async () => {
                      await refreshMountState(vault.id);
                    })
                  }
                >
                  <Link2 className="h-3 w-3" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  disabled={busyId === vault.id || vault.mounted}
                  onClick={() => {
                    if (!window.confirm(`删除卷配置「${vault.name}」？（不删除磁盘文件）`))
                      return;
                    run(vault.id, async () => {
                      await removeVault(vault.id);
                    });
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}
