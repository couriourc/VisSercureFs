import type { ThemeMode } from "@/types/preferences";

export function applyTheme(theme: ThemeMode) {
  const root = document.documentElement;
  let dark = false;
  if (theme === "dark") {
    dark = true;
  } else if (theme === "system") {
    dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  root.classList.toggle("dark", dark);
}

export function watchSystemTheme(onChange: (dark: boolean) => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = (e: MediaQueryListEvent) => onChange(e.matches);
  mq.addEventListener("change", handler);
  return () => mq.removeEventListener("change", handler);
}
