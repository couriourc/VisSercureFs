/** 阻止 WebView 内刷新（Ctrl+R / F5 等），与 Rust prevent-default 插件互补 */
export function blockPageReload() {
  const handler = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (key === "f5") {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && key === "r") {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const blockMenu = (e: Event) => e.preventDefault();

  window.addEventListener("keydown", handler, { capture: true });
  window.addEventListener("contextmenu", blockMenu, { capture: true });

  return () => {
    window.removeEventListener("keydown", handler, { capture: true });
    window.removeEventListener("contextmenu", blockMenu, { capture: true });
  };
}
