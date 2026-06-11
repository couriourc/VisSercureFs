import { useCallback, useEffect, useState } from "react";
import { getPreferences, setPreferences } from "@/lib/api";
import { applyTheme, watchSystemTheme } from "@/lib/theme";
import type { AppPreferences, ThemeMode, UiMode } from "@/types/preferences";

export function usePreferences() {
  const [prefs, setPrefs] = useState<AppPreferences | null>(null);

  const refresh = useCallback(async () => {
    const p = await getPreferences();
    setPrefs(p);
    applyTheme(p.theme);
    return p;
  }, []);

  useEffect(() => {
    refresh().catch(console.error);
  }, [refresh]);

  useEffect(() => {
    if (!prefs || prefs.theme !== "system") return;
    return watchSystemTheme(() => applyTheme("system"));
  }, [prefs?.theme]);

  const updateTheme = async (theme: ThemeMode) => {
    const p = await setPreferences({ theme });
    setPrefs(p);
    applyTheme(p.theme);
  };

  const updateTrayMode = async (trayMode: boolean) => {
    const p = await setPreferences({ trayMode });
    setPrefs(p);
  };

  const updateUiMode = async (uiMode: UiMode) => {
    const p = await setPreferences({ uiMode });
    setPrefs(p);
  };

  return { prefs, refresh, updateTheme, updateTrayMode, updateUiMode };
}
