import { useEffect, useRef, useState } from "react";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { UiMode } from "@/types/preferences";

const FLOAT_WIDTH = 300;
const FLOAT_HEIGHT = 380;
const FLOAT_SIZE = new LogicalSize(FLOAT_WIDTH, FLOAT_HEIGHT);
const SETUP_SIZE = new LogicalSize(520, 560);
const FULL_SIZE = new LogicalSize(1280, 800);

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function useWindowLayout(
  setupReady: boolean | null,
  uiMode: UiMode | undefined,
) {
  const [layoutReady, setLayoutReady] = useState(true);
  const [displayMode, setDisplayMode] = useState<UiMode | undefined>(uiMode);
  const runId = useRef(0);

  useEffect(() => {
    const id = ++runId.current;
    const win = getCurrentWindow();
    const root = document.documentElement;

    const apply = async () => {
      setLayoutReady(false);

      if (setupReady === null || !setupReady) {
        root.classList.remove("float-window");
        await win.setAlwaysOnTop(false);
        await win.setDecorations(true);
        await win.setResizable(true);
        await win.setSize(SETUP_SIZE);
        await delay(16);
        await win.center();
        if (runId.current === id) {
          setDisplayMode(uiMode);
          setLayoutReady(true);
        }
        return;
      }

      if (uiMode === "full") {
        root.classList.remove("float-window");
        await win.setAlwaysOnTop(false);
        await delay(80);
        await win.setDecorations(true);
        await delay(40);
        await win.setResizable(true);
        await win.setSize(FULL_SIZE);
        await delay(40);
        await win.center();
        await win.show();
        await win.setFocus();
      } else {
        await win.setResizable(false);
        await win.setSize(FLOAT_SIZE);
        await delay(40);
        await win.setDecorations(false);
        await delay(40);
        await win.setAlwaysOnTop(true);
        root.classList.add("float-window");
        await win.show();
      }

      if (runId.current === id) {
        setDisplayMode(uiMode);
        setLayoutReady(true);
      }
    };

    apply().catch((e) => {
      console.error(e);
      if (runId.current === id) {
        setDisplayMode(uiMode);
        setLayoutReady(true);
      }
    });
  }, [setupReady, uiMode]);

  return { layoutReady, displayMode };
}
