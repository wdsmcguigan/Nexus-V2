import { toast } from "sonner";
import { isTauri, syncAccountNow } from "@/storage/tauri";
import { localStore } from "@/storage/local";

/**
 * Manual "Refresh" — sync every connected account now. The backend emits
 * `vault:hydrate-needed` when each sync lands, so the UI updates itself;
 * this helper's job is kicking the syncs and surfacing failures.
 */
export async function refreshAllAccounts(): Promise<void> {
  if (!isTauri()) {
    toast("Sync is unavailable in web mode");
    return;
  }
  const accounts = Array.from(localStore.accounts.values());
  if (accounts.length === 0) {
    toast("No accounts connected yet");
    return;
  }
  const results = await Promise.allSettled(accounts.map((a) => syncAccountNow(a.id)));
  const failures = results
    .map((r, i) => (r.status === "rejected" ? (accounts[i]?.email ?? "account") : null))
    .filter((e): e is string => e !== null);
  if (failures.length > 0) {
    toast.error(`Sync failed for ${failures.join(", ")}`);
  } else {
    toast(accounts.length === 1 ? "Synced" : `Synced ${accounts.length} accounts`);
  }
}
