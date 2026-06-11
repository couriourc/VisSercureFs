export type ThemeMode = "light" | "dark" | "system";
export type UiMode = "simple" | "full";

export interface AppPreferences {
  theme: ThemeMode;
  trayMode: boolean;
  uiMode: UiMode;
}
