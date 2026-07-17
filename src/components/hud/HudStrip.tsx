import * as Popover from "@radix-ui/react-popover";
import { Activity, CheckCircle } from "lucide-react";
import { useWorkspace } from "@/state/workspace";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";

/**
 * Activity indicator + dropdown — lives in the workspace top bar (chrome).
 * Previously a floating strip pinned bottom-right over the panel layer,
 * which covered panel content; now a chrome icon button with a popover.
 * Shows real sync progress from gmail:sync-progress Tauri events.
 */
export function HudStrip() {
  const isSyncing = useWorkspace((s) => s.isSyncing);
  const syncProgress = useWorkspace((s) => s.syncProgress);
  const lastSyncedAt = useWorkspace((s) => s.lastSyncedAt);

  const runningCount = isSyncing ? 1 : 0;

  return (
    <Popover.Root>
      <Tooltip label={isSyncing ? "Activity — syncing" : "Activity"}>
        <Popover.Trigger asChild>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label={`Activity — ${runningCount} running`}
          >
            <span className="relative inline-flex items-center justify-center">
              <Activity className={isSyncing ? "text-accent" : undefined} />
              {isSyncing && (
                <span
                  aria-hidden
                  className="absolute -right-1 -top-1 size-1.5 rounded-full bg-accent animate-hud-pulse"
                />
              )}
            </span>
          </Button>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          className="z-50 w-[300px] rounded-md border border-border-default bg-surface-3 p-3 shadow-l2"
        >
          <div className="mb-2 flex items-baseline gap-2">
            <span className="font-sans text-caption text-text-secondary">Activity</span>
            <span className="font-mono text-mono-xs text-text-tertiary">
              · {runningCount} running
            </span>
          </div>
          <div className="space-y-2">
            {isSyncing && syncProgress ? (
              <ActivityRow
                label="Gmail sync"
                mono={
                  syncProgress.total > 0
                    ? `${syncProgress.fetched.toLocaleString()} / ${syncProgress.total.toLocaleString()}`
                    : "Starting…"
                }
                progress={
                  syncProgress.total > 0
                    ? syncProgress.fetched / syncProgress.total
                    : undefined
                }
                indeterminate={syncProgress.total === 0}
              />
            ) : isSyncing ? (
              <ActivityRow label="Gmail sync" mono="Starting…" indeterminate />
            ) : lastSyncedAt ? (
              <div className="flex items-center gap-1.5 text-small text-text-tertiary">
                <CheckCircle size={11} className="shrink-0 text-success" />
                <span>Synced {formatRelativeTime(lastSyncedAt)}</span>
              </div>
            ) : (
              <p className="text-small text-text-muted">No sync activity</p>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function ActivityRow({
  label,
  mono,
  progress,
  indeterminate,
}: {
  label: string;
  mono: string;
  progress?: number;
  indeterminate?: boolean;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-small text-text-secondary">{label}</span>
        <span className="shrink-0 font-mono text-mono-xs text-text-tertiary">{mono}</span>
      </div>
      <div className="h-1 overflow-hidden rounded-xs bg-surface-inset">
        {indeterminate ? (
          <div
            className="h-full w-1/3 animate-panel-progress"
            style={{
              background:
                "linear-gradient(90deg, transparent, var(--color-accent), transparent)",
            }}
          />
        ) : (
          <div
            className="h-full bg-accent transition-[width] duration-base ease-out"
            style={{ width: `${(progress ?? 0) * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 10) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}
