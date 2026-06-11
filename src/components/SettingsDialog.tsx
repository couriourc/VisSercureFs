import { useEffect, useState } from "react";
import {
  enable as enableAutostart,
  disable as disableAutostart,
  isEnabled as isAutostartEnabled,
} from "@tauri-apps/plugin-autostart";
import { LayoutGrid, Loader2, Moon, Sun, Monitor, Sparkles } from "lucide-react";
import type { AppPreferences, ThemeMode, UiMode } from "@/types/preferences";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefs: AppPreferences | null;
  onThemeChange: (theme: ThemeMode) => Promise<void>;
  onTrayModeChange: (enabled: boolean) => Promise<void>;
  onUiModeChange: (mode: UiMode) => Promise<void>;
}

const UI_MODE_OPTIONS: { id: UiMode; label: string; icon: typeof Sparkles }[] = [
  { id: "simple", label: "浮窗", icon: Sparkles },
  { id: "full", label: "完整", icon: LayoutGrid },
];

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "浅色", icon: Sun },
  { id: "dark", label: "深色", icon: Moon },
  { id: "system", label: "跟随系统", icon: Monitor },
];

export function SettingsDialog({
  open,
  onOpenChange,
  prefs,
  onThemeChange,
  onTrayModeChange,
  onUiModeChange,
}: SettingsDialogProps) {
  const [autostart, setAutostart] = useState(false);
  const [loadingAutostart, setLoadingAutostart] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    isAutostartEnabled()
      .then(setAutostart)
      .catch(() => setAutostart(false));
  }, [open]);

  const toggleAutostart = async () => {
    setLoadingAutostart(true);
    try {
      if (autostart) {
        await disableAutostart();
        setAutostart(false);
      } else {
        await enableAutostart();
        setAutostart(true);
      }
    } finally {
      setLoadingAutostart(false);
    }
  };

  const handleTrayMode = async (checked: boolean) => {
    setBusy(true);
    try {
      await onTrayModeChange(checked);
    } finally {
      setBusy(false);
    }
  };

  const handleTheme = async (theme: ThemeMode) => {
    setBusy(true);
    try {
      await onThemeChange(theme);
    } finally {
      setBusy(false);
    }
  };

  const handleUiMode = async (mode: UiMode) => {
    setBusy(true);
    try {
      await onUiModeChange(mode);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>设置</DialogTitle>
          <DialogDescription>外观、托盘与启动选项</DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-2">
          <div className="space-y-3">
            <Label>界面模式</Label>
            <div className="flex gap-2">
              {UI_MODE_OPTIONS.map(({ id, label, icon: Icon }) => (
                <Button
                  key={id}
                  type="button"
                  variant={prefs?.uiMode === id ? "default" : "outline"}
                  size="sm"
                  disabled={busy || !prefs}
                  className="flex-1"
                  onClick={() => handleUiMode(id)}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              浮窗模式为小窗口置顶显示，可拖动，类似输入法悬浮窗
            </p>
          </div>

          <div className="space-y-3">
            <Label>主题</Label>
            <div className="flex gap-2">
              {THEME_OPTIONS.map(({ id, label, icon: Icon }) => (
                <Button
                  key={id}
                  type="button"
                  variant={prefs?.theme === id ? "default" : "outline"}
                  size="sm"
                  disabled={busy || !prefs}
                  className="flex-1"
                  onClick={() => handleTheme(id)}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">托盘模式</p>
              <p className="text-xs text-muted-foreground">
                关闭窗口时隐藏到系统托盘，挂载卷保持运行
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs?.trayMode ?? true}
              disabled={busy || !prefs}
              onClick={() => handleTrayMode(!prefs?.trayMode)}
              className={cn(
                "relative h-6 w-11 shrink-0 rounded-full transition-colors",
                prefs?.trayMode ? "bg-primary" : "bg-muted",
                (busy || !prefs) && "opacity-50",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
                  prefs?.trayMode && "translate-x-5",
                )}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">开机自启动</p>
              <p className="text-xs text-muted-foreground">
                登录 Windows 后自动启动 Vis SecureFS
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autostart}
              disabled={loadingAutostart}
              onClick={toggleAutostart}
              className={cn(
                "relative h-6 w-11 shrink-0 rounded-full transition-colors",
                autostart ? "bg-primary" : "bg-muted",
                loadingAutostart && "opacity-50",
              )}
            >
              {loadingAutostart ? (
                <Loader2 className="absolute inset-0 m-auto h-4 w-4 animate-spin text-primary-foreground" />
              ) : (
                <span
                  className={cn(
                    "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
                    autostart && "translate-x-5",
                  )}
                />
              )}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
