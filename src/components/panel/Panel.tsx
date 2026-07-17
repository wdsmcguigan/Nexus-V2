import * as React from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PanelType } from "@/design-system/tokens";
import { useWorkspace, getDockviewApi } from "@/state/workspace";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";

interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Stable id for focus-tracking. */
  panelId: string;
  type: PanelType;
  /** When true, the panel renders as an icon rail while collapsed
   *  (workspace `collapsedPanels`) and can be restored by clicking it. */
  collapsible?: boolean;
  /** Show inline progress bar at the bottom of the header. */
  loading?: boolean;
  /** Show panel-link strip on the inside-left of the header. */
  linkColor?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  /** Slot for panel header. Receives `focused` boolean via context. */
  header?: React.ReactNode;
  /** Whether this is a docked or floating panel (affects shadow). */
  floating?: boolean;
  children: React.ReactNode;
}

/**
 * Panel container — see spec §4.2.
 * Applies data-panel-focused for Contextual Ghosting.
 */
export function Panel({
  panelId,
  type,
  collapsible,
  loading,
  linkColor,
  header,
  floating,
  className,
  children,
  ...props
}: PanelProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const collapsed = useWorkspace((s) => collapsible === true && s.collapsedPanels[panelId] !== undefined);
  const togglePanelCollapsed = useWorkspace((s) => s.togglePanelCollapsed);
  const activePanelId = useWorkspace((s) => s.activePanelId);
  const setActivePanel = useWorkspace((s) => s.setActivePanel);
  const isFocused = activePanelId === panelId;

  const handleFocusCapture = React.useCallback(() => {
    if (activePanelId !== panelId) setActivePanel(panelId);
  }, [activePanelId, panelId, setActivePanel]);

  const handleMouseDownCapture = React.useCallback(() => {
    if (activePanelId !== panelId) setActivePanel(panelId);
  }, [activePanelId, panelId, setActivePanel]);

  // Collapsed: the panel is an icon rail — one button that restores it.
  if (collapsed) {
    const railLabel = type.charAt(0).toUpperCase() + type.slice(1);
    return (
      <section
        role="region"
        aria-label={railLabel}
        data-panel-id={panelId}
        data-panel-type={type}
        data-panel-collapsed
        className={cn(
          "group relative flex h-full flex-col overflow-hidden bg-surface-1 rounded-md",
          floating ? "shadow-l2 border border-border-default" : "shadow-l1",
          className,
        )}
      >
        <button
          type="button"
          aria-label={`Expand ${railLabel} panel`}
          aria-expanded={false}
          onClick={() => togglePanelCollapsed(panelId)}
          className={cn(
            "flex h-full w-full flex-col items-center gap-2.5 pt-2.5",
            "text-text-tertiary transition-colors duration-fast ease-out",
            "hover:bg-surface-2 hover:text-text-primary",
            "focus-visible:outline-none focus-visible:shadow-focus",
          )}
        >
          <PanelLeftOpen size={13} className="shrink-0" />
          <span className="[writing-mode:vertical-rl] text-caption font-medium uppercase tracking-[0.06em]">
            {railLabel}
          </span>
        </button>
      </section>
    );
  }

  return (
    <section
      ref={ref}
      role="region"
      aria-label={typeof header === "string" ? header : undefined}
      data-panel-focused={isFocused}
      data-panel-id={panelId}
      data-panel-type={type}
      tabIndex={-1}
      onFocusCapture={handleFocusCapture}
      onMouseDownCapture={handleMouseDownCapture}
      className={cn(
        "group relative flex h-full flex-col overflow-hidden bg-surface-1",
        "rounded-md",
        floating ? "shadow-l2 border border-border-default" : "shadow-l1",
        // contain helps Container Queries scope cleanly
        "[contain:layout_paint] [container-type:inline-size]",
        className,
      )}
      {...props}
    >
      {header && (
        <div className="relative shrink-0">
          {linkColor && (
            <span
              aria-hidden
              className="absolute left-0 top-0 h-full w-[3px]"
              style={{ backgroundColor: `var(--color-link-${linkColor})` }}
            />
          )}
          {header}
          {loading && (
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-px left-0 right-0 h-0.5 overflow-hidden"
            >
              <div
                className="h-full w-1/3 animate-panel-progress"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, var(--color-accent), transparent)",
                }}
              />
            </div>
          )}
        </div>
      )}
      <div className="panel-body flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

/**
 * Header action that collapses a docked panel to its icon rail. Renders
 * nothing in pop-out windows (no dockview there) — the collapse concept
 * only exists in the docked layout.
 */
export function PanelCollapseButton({ panelId }: { panelId: string }) {
  const togglePanelCollapsed = useWorkspace((s) => s.togglePanelCollapsed);
  if (!getDockviewApi()?.getPanel(panelId)) return null;
  return (
    <Tooltip label="Collapse panel">
      <Button
        variant="ghost"
        size="sm"
        iconOnly
        aria-label="Collapse panel"
        onClick={() => togglePanelCollapsed(panelId)}
      >
        <PanelLeftClose />
      </Button>
    </Tooltip>
  );
}
