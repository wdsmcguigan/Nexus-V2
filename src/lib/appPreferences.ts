/**
 * App-global preferences — settings that apply across all workspaces.
 * Stored in a separate localStorage key so they survive workspace switches.
 */

import * as React from "react";
import type { PanelColorPrefs } from "@/data/types";

export interface AppPreferences {
  /** Whether OS-level desktop notifications fire on new mail. */
  notificationsEnabled: boolean;
  /** Seconds before an outbound message is actually sent (0 = instant). */
  undoSendSeconds: 0 | 5 | 10 | 20 | 30;
  /** Milliseconds after opening a message before it is marked read. -1 = never. */
  markReadAfterMs: -1 | 0 | 1000 | 3000 | 10000;
  /** Whether toolbar buttons show icon-only or icon + text label. */
  buttonLabels: "icons" | "text";
  /** Google Cloud Translate API key for the message Translate action. */
  translateApiKey: string;
  /** Per-account toggle for Google Contacts sync. Key is account ID. */
  contactsSyncEnabled: Record<string, boolean>;
  /** Per-account toggle for Google Calendar sync. Key is account ID. */
  calendarSyncEnabled: Record<string, boolean>;
  /** Last calendar the user wrote a new event to. Used to default the
   * calendar picker on the next New Event modal open. */
  lastUsedCalendarLocalId?: string;
  /** Panel color identity preferences (defaults + body-tint level). */
  panelColors: PanelColorPrefs;
  /** Navigation panel display prefs — persisted so label/tag sort and
   * visibility honor spatial memory across launches. */
  navPrefs: {
    showLabels: boolean;
    showTags: boolean;
    labelSort: string;
    tagSort: string;
  };
}

const DEFAULTS: AppPreferences = {
  notificationsEnabled: true,
  undoSendSeconds: 5,
  markReadAfterMs: 1000,
  buttonLabels: "icons",
  translateApiKey: "",
  contactsSyncEnabled: {},
  calendarSyncEnabled: {},
  panelColors: { colors: {}, moduleColors: {}, bodyTintLevel: "L2" },
  navPrefs: { showLabels: true, showTags: true, labelSort: "manual", tagSort: "count-desc" },
};

const STORAGE_KEY = "nexus_app_prefs_v1";

let _cache: AppPreferences | null = null;

// ─── Subscription machinery ───────────────────────────────────────────────────

const _listeners = new Set<() => void>();

/**
 * Subscribe to app-preferences changes. The callback fires after every
 * successful `saveAppPreferences` call. Returns an unsubscribe function.
 */
export function subscribeAppPreferences(cb: () => void): () => void {
  _listeners.add(cb);
  return () => { _listeners.delete(cb); };
}

/**
 * React hook that returns a version counter that increments on every
 * `saveAppPreferences` call. Use as a render dependency to react to pref edits.
 */
export function useAppPreferencesVersion(): number {
  return React.useSyncExternalStore(
    subscribeAppPreferences,
    () => _prefsVersion,
  );
}

let _prefsVersion = 0;

export function getAppPreferences(): AppPreferences {
  if (_cache) return _cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      _cache = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<AppPreferences>) };
      return _cache;
    }
  } catch {
    // ignore parse errors
  }
  _cache = { ...DEFAULTS };
  return _cache;
}

export function saveAppPreferences(updates: Partial<AppPreferences>): void {
  const current = getAppPreferences();
  _cache = { ...current, ...updates };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(_cache));
  } catch {
    // quota exceeded — silently ignore
  }
  _prefsVersion += 1;
  _listeners.forEach((cb) => cb());
}

/** Invalidate the in-memory cache (useful after external storage changes). */
export function reloadAppPreferences(): void {
  _cache = null;
}
