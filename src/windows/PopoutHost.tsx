import * as React from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/Tooltip";
import { PopoutComposer } from "@/windows/PopoutComposer";
import { PopoutPanelHost } from "@/windows/PopoutPanelHost";
import {
  closePopoutWindow,
  emitPopoutClosed,
  emitPopoutGeometry,
  getWindowGeometry,
  type PopoutKind,
} from "@/storage/tauri";

/**
 * Root for every de-docked OS window. Provides the shared providers (theme is
 * already applied to <html> at store module-load), routes by pop-out `kind`,
 * wires ⌘W to close, and notifies the main window when this window closes so
 * it can untrack the detached panel.
 */
export function PopoutHost({ label }: { label: string }) {
  const kind = (label.split("-")[1] ?? "panel") as PopoutKind;

  // ⌘W / Ctrl+W closes the pop-out (not the whole app).
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "w") {
        e.preventDefault();
        void closePopoutWindow(label);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [label]);

  // Tell the main window when we close (OS chrome or ⌘W) so it untracks us.
  // cancelled-flag: under StrictMode double-mount, cleanup can run before the
  // async registration resolves — unregister in the continuation, not just
  // the cleanup, or one listener leaks per mount.
  React.useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    (async () => {
      const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
      const un = await getCurrentWebviewWindow().onCloseRequested(() => {
        void emitPopoutClosed(label);
      });
      if (cancelled) {
        un();
        return;
      }
      unlisten = un;
    })();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [label]);

  // Report geometry (debounced) on move/resize so the main window can persist
  // it for multi-monitor restore on next launch.
  React.useEffect(() => {
    let cancelled = false;
    let unMove: (() => void) | undefined;
    let unResize: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const report = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        const g = await getWindowGeometry(label).catch(() => null);
        if (g) await emitPopoutGeometry(label, g);
      }, 600);
    };
    (async () => {
      const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
      const w = getCurrentWebviewWindow();
      const move = await w.onMoved(report);
      if (cancelled) {
        move();
        return;
      }
      unMove = move;
      const resize = await w.onResized(report);
      if (cancelled) {
        resize();
        return;
      }
      unResize = resize;
      report(); // capture the initial placement once
    })();
    return () => {
      cancelled = true;
      unMove?.();
      unResize?.();
      if (timer) clearTimeout(timer);
    };
  }, [label]);

  return (
    <TooltipProvider delayDuration={600}>
      <div className="dv-theme-nexus h-screen w-screen bg-canvas text-text-primary">
        {kind === "composer" ? (
          <PopoutComposer label={label} />
        ) : (
          <PopoutPanelHost label={label} />
        )}
      </div>
      <Toaster position="bottom-right" theme="system" />
    </TooltipProvider>
  );
}
