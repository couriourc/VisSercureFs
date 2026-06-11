import { Settings } from "lucide-react";
import type { SystemStatus, VaultRecord } from "@/types/vault";
import { VaultSidebar } from "@/components/VaultSidebar";
import { VaultInfoPanel } from "@/components/VaultInfoPanel";
import { Button } from "@/components/ui/button";

interface FullModeViewProps {
  vaults: VaultRecord[];
  selectedId: string | null;
  selected: VaultRecord | null;
  status: SystemStatus | null;
  onSelect: (id: string) => void;
  onChanged: () => void;
  onVaultUpdated?: (vault: VaultRecord) => void;
  onCreateClick: () => void;
  onImportClick: () => void;
  onSettingsClick: () => void;
}

export function FullModeView({
  vaults,
  selectedId,
  selected,
  status,
  onSelect,
  onChanged,
  onVaultUpdated,
  onCreateClick,
  onImportClick,
  onSettingsClick,
}: FullModeViewProps) {
  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <header className="flex items-center justify-between border-b bg-card px-6 py-3">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="" className="h-8 w-8 rounded-lg" />
          <div>
            <h1 className="text-lg font-semibold">Vis SecureFS</h1>
            <p className="text-xs text-muted-foreground">加密卷挂载与管理</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right text-xs text-muted-foreground">
            <p>securefs: {status?.securefsVersion ?? "检测中…"}</p>
            <p className="max-w-md truncate">{status?.winfspStatus}</p>
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label="设置"
            onClick={onSettingsClick}
          >
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <VaultSidebar
          vaults={vaults}
          selectedId={selectedId}
          onSelect={onSelect}
          onChanged={onChanged}
          onVaultUpdated={onVaultUpdated}
          onCreateClick={onCreateClick}
          onImportClick={onImportClick}
        />

        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto p-6">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center text-muted-foreground">
              请选择或创建一个加密卷
            </div>
          ) : (
            <VaultInfoPanel vault={selected} />
          )}
        </main>
      </div>
    </div>
  );
}
