import { useCallback, useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Loader2 } from "lucide-react";
import { getSetupStatus, getSystemStatus, listVaults } from "@/lib/api";
import type { TrayActionPayload } from "@/types/tray";
import { SetupWizard } from "@/components/SetupWizard";
import { SettingsDialog } from "@/components/SettingsDialog";
import { FloatingPanelView } from "@/components/FloatingPanelView";
import { FullModeView } from "@/components/FullModeView";
import { useWindowLayout } from "@/hooks/useWindowLayout";
import type { FloatPanel } from "@/components/FloatInlinePanels";
import type { SystemStatus, VaultRecord } from "@/types/vault";
import { CreateVaultDialog } from "@/components/CreateVaultDialog";
import { ImportVaultDialog } from "@/components/ImportVaultDialog";
import { usePreferences } from "@/hooks/usePreferences";

function App() {
  const [vaults, setVaults] = useState<VaultRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [setupReady, setSetupReady] = useState<boolean | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [trayMountVaultId, setTrayMountVaultId] = useState<string | null>(null);
  const [floatPanel, setFloatPanel] = useState<FloatPanel>("list");
  const {
    prefs,
    updateTheme,
    updateTrayMode,
    updateUiMode,
  } = usePreferences();

  const { layoutReady, displayMode } = useWindowLayout(
    setupReady,
    prefs?.uiMode,
  );

  const selected = useMemo(
    () => vaults.find((v) => v.id === selectedId) ?? null,
    [vaults, selectedId],
  );

  const refresh = useCallback(async () => {
    const [v, s] = await Promise.all([listVaults(), getSystemStatus()]);
    setVaults(v);
    setStatus(s);
    if (!selectedId && v.length > 0) setSelectedId(v[0].id);
  }, [selectedId]);

  const applyVaultUpdate = useCallback((record: VaultRecord) => {
    setVaults((prev) =>
      prev.map((v) => (v.id === record.id ? record : v)),
    );
  }, []);

  useEffect(() => {
    getSetupStatus()
      .then((s) => setSetupReady(s.setupComplete))
      .catch(() => setSetupReady(false));
  }, []);

  useEffect(() => {
    if (setupReady) refresh().catch(console.error);
  }, [refresh, setupReady]);

  useEffect(() => {
    if (!setupReady) return;

    const unsubs: Array<() => void> = [];

    listen<TrayActionPayload>("tray-action", (event) => {
      const { action, vaultId } = event.payload;
      if (action === "create") {
        setFloatPanel("create");
      } else if (action === "import") {
        setFloatPanel("import");
      } else if (action === "mount" && vaultId) {
        setSelectedId(vaultId);
        setTrayMountVaultId(vaultId);
      }
    }).then((unlisten) => unsubs.push(unlisten));

    listen("vaults-changed", () => {
      refresh().catch(console.error);
    }).then((unlisten) => unsubs.push(unlisten));

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [setupReady, refresh]);

  if (setupReady === null) {
    return (
      <div className="flex h-screen items-center justify-center text-muted-foreground">
        正在检测环境…
      </div>
    );
  }

  if (!setupReady) {
    return <SetupWizard onComplete={() => setSetupReady(true)} />;
  }

  if (!layoutReady) {
    return (
      <div
        className={
          displayMode === "full"
            ? "flex h-screen items-center justify-center gap-2 text-sm text-muted-foreground"
            : "flex h-full items-center justify-center gap-2 text-xs text-muted-foreground"
        }
      >
        <Loader2 className="h-4 w-4 animate-spin" />
        切换界面…
      </div>
    );
  }

  const isSimple = displayMode !== "full";

  return (
    <div className={isSimple ? "h-full min-h-0" : "h-screen"}>
      {isSimple ? (
        <FloatingPanelView
          vaults={vaults}
          panel={floatPanel}
          onPanelChange={setFloatPanel}
          mountRequestId={trayMountVaultId}
          prefs={prefs}
          onChanged={refresh}
          onVaultUpdated={applyVaultUpdate}
          onThemeChange={updateTheme}
          onTrayModeChange={updateTrayMode}
          onUiModeChange={updateUiMode}
          onMountRequestHandled={() => setTrayMountVaultId(null)}
        />
      ) : (
        <FullModeView
          vaults={vaults}
          selectedId={selectedId}
          selected={selected}
          status={status}
          onSelect={setSelectedId}
          onChanged={refresh}
          onVaultUpdated={applyVaultUpdate}
          onCreateClick={() => setCreateOpen(true)}
          onImportClick={() => setImportOpen(true)}
          onSettingsClick={() => setSettingsOpen(true)}
        />
      )}

      {!isSimple && (
        <>
          <CreateVaultDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            onCreated={refresh}
          />
          <ImportVaultDialog
            open={importOpen}
            onOpenChange={setImportOpen}
            onImported={refresh}
          />
          <SettingsDialog
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            prefs={prefs}
            onThemeChange={updateTheme}
            onTrayModeChange={updateTrayMode}
            onUiModeChange={updateUiMode}
          />
        </>
      )}
    </div>
  );
}

export default App;
