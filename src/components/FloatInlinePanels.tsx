import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  enable as enableAutostart,
  disable as disableAutostart,
  isEnabled as isAutostartEnabled,
} from "@tauri-apps/plugin-autostart";
import { ArrowLeft, Loader2 } from "lucide-react";
import type { AppPreferences, ThemeMode, UiMode } from "@/types/preferences";
import { createVault, registerVault } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type FloatPanel = "list" | "create" | "import" | "settings";

interface PanelShellProps {
  title: string;
  onBack: () => void;
  children: ReactNode;
}

function PanelShell({ title, onBack, children }: PanelShellProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          onClick={onBack}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </Button>
        <h2 className="text-sm font-medium">{title}</h2>
      </div>
      {children}
    </div>
  );
}

export function FloatCreatePanel({
  onBack,
  onDone,
}: {
  onBack: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [storagePath, setStoragePath] = useState("");
  const [mountPoint, setMountPoint] = useState("V:");
  const [password, setPassword] = useState("");
  const [format, setFormat] = useState<"lite" | "full">("lite");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickStorage = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择存储目录",
    });
    if (selected && typeof selected === "string") {
      setStoragePath(selected);
      if (!name) {
        setName(selected.split(/[/\\]/).filter(Boolean).pop() ?? "Vault");
      }
    }
  };

  const submit = async () => {
    if (!name || !storagePath || !mountPoint || !password) {
      setError("请填写必填项");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await createVault({ name, storagePath, mountPoint, password, format });
      onDone();
      onBack();
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <PanelShell title="新建加密卷" onBack={onBack}>
      <div className="space-y-2 text-xs">
        <Input
          placeholder="名称"
          className="h-8 text-xs"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="flex gap-1">
          <Input
            placeholder="存储目录"
            className="h-8 text-xs"
            value={storagePath}
            onChange={(e) => setStoragePath(e.target.value)}
          />
          <Button variant="outline" size="sm" className="shrink-0" onClick={pickStorage}>
            浏览
          </Button>
        </div>
        <Input
          placeholder="挂载点，如 V:"
          className="h-8 text-xs"
          value={mountPoint}
          onChange={(e) => setMountPoint(e.target.value)}
        />
        <Input
          type="password"
          placeholder="密码"
          className="h-8 text-xs"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <select
          className="h-8 w-full rounded-md border bg-background px-2 text-xs"
          value={format}
          onChange={(e) => setFormat(e.target.value as "lite" | "full")}
        >
          <option value="lite">lite</option>
          <option value="full">full</option>
        </select>
        {error && <p className="text-destructive">{error}</p>}
        <Button size="sm" className="w-full" disabled={loading} onClick={submit}>
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          创建
        </Button>
      </div>
    </PanelShell>
  );
}

export function FloatImportPanel({
  onBack,
  onDone,
}: {
  onBack: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [storagePath, setStoragePath] = useState("");
  const [mountPoint, setMountPoint] = useState("V:");
  const [error, setError] = useState<string | null>(null);

  const pickStorage = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择已有卷目录",
    });
    if (selected && typeof selected === "string") {
      setStoragePath(selected);
      if (!name) {
        setName(selected.split(/[/\\]/).filter(Boolean).pop() ?? "Vault");
      }
    }
  };

  const submit = async () => {
    if (!name || !storagePath || !mountPoint) {
      setError("请填写必填项");
      return;
    }
    setError(null);
    try {
      await registerVault({ name, storagePath, mountPoint, format: "lite" });
      onDone();
      onBack();
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <PanelShell title="导入加密卷" onBack={onBack}>
      <div className="space-y-2 text-xs">
        <Input
          placeholder="名称"
          className="h-8 text-xs"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="flex gap-1">
          <Input
            placeholder="存储目录"
            className="h-8 text-xs"
            value={storagePath}
            onChange={(e) => setStoragePath(e.target.value)}
          />
          <Button variant="outline" size="sm" onClick={pickStorage}>
            浏览
          </Button>
        </div>
        <Input
          placeholder="挂载点"
          className="h-8 text-xs"
          value={mountPoint}
          onChange={(e) => setMountPoint(e.target.value)}
        />
        {error && <p className="text-destructive">{error}</p>}
        <Button size="sm" className="w-full" onClick={submit}>
          导入
        </Button>
      </div>
    </PanelShell>
  );
}

export function FloatSettingsPanel({
  prefs,
  onBack,
  onThemeChange,
  onTrayModeChange,
  onUiModeChange,
}: {
  prefs: AppPreferences | null;
  onBack: () => void;
  onThemeChange: (t: ThemeMode) => Promise<void>;
  onTrayModeChange: (v: boolean) => Promise<void>;
  onUiModeChange: (m: UiMode) => Promise<void>;
}) {
  const [autostart, setAutostart] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    isAutostartEnabled()
      .then(setAutostart)
      .catch(() => setAutostart(false));
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <PanelShell title="设置" onBack={onBack}>
      <div className="space-y-3 text-xs">
        <div>
          <Label className="text-xs text-muted-foreground">界面</Label>
          <div className="mt-1 flex gap-1">
            <Button
              size="sm"
              variant={prefs?.uiMode === "simple" ? "default" : "outline"}
              className="flex-1 text-xs"
              disabled={busy}
              onClick={() => run(() => onUiModeChange("simple"))}
            >
              浮窗
            </Button>
            <Button
              size="sm"
              variant={prefs?.uiMode === "full" ? "default" : "outline"}
              className="flex-1 text-xs"
              disabled={busy}
              onClick={() => run(() => onUiModeChange("full"))}
            >
              完整
            </Button>
          </div>
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">主题</Label>
          <div className="mt-1 flex gap-1">
            {(["light", "dark", "system"] as ThemeMode[]).map((t) => (
              <Button
                key={t}
                size="sm"
                variant={prefs?.theme === t ? "default" : "outline"}
                className="flex-1 text-xs"
                disabled={busy}
                onClick={() => run(() => onThemeChange(t))}
              >
                {t === "light" ? "浅" : t === "dark" ? "深" : "系统"}
              </Button>
            ))}
          </div>
        </div>

        <ToggleRow
          label="托盘模式"
          checked={prefs?.trayMode ?? true}
          disabled={busy}
          onToggle={() => run(() => onTrayModeChange(!prefs?.trayMode))}
        />
        <ToggleRow
          label="开机自启"
          checked={autostart}
          disabled={busy}
          onToggle={async () => {
            setBusy(true);
            try {
              if (autostart) {
                await disableAutostart();
                setAutostart(false);
              } else {
                await enableAutostart();
                setAutostart(true);
              }
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
    </PanelShell>
  );
}

function ToggleRow({
  label,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border px-2 py-1.5">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          "relative h-5 w-9 shrink-0 rounded-full transition-colors",
          checked ? "bg-primary" : "bg-muted",
          disabled && "opacity-50",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform",
            checked && "translate-x-4",
          )}
        />
      </button>
    </div>
  );
}
