# Nexus Development Plan — July–December 2026

**Drafted:** 2026-07-07
**Companion docs:** `docs/roadmap.md` (shipped work) · `docs/known-gaps.md` (canonical gap register) · `docs/substrate-design.md` (module platform) · this file (forward sequencing).

When an item ships: update `roadmap.md`, **delete** the closed row from `known-gaps.md`, and check the box here. This plan proposes sequencing and scope; it is not a contract — re-cut it when priorities move.

---

## 0. Current state (verified 2026-07-07)

**Health:** `pnpm typecheck` clean · `pnpm lint` zero warnings · `pnpm test` 510/510 pass · `cargo check` compiles (13 minor dead-code warnings) · Playwright installed, 6 specs, **not gated in CI**.

**Shipped through:** EP-0…EP-7 (data model, filtering, kanban/table, FTS, contacts, Tauri shell, Gmail sync, E2EE relay, multi-provider, rules/templates, settings parity), EP-11…EP-14 (calendar foundation → standalone provider-independent calendar), plus the **module substrate**: `Tasks`, `Notes`, `Timekit` (clock/timer/tracker/alarms), and an `AI` tracer-bullet module are all merged to `main`. **All four panel-migration gaps** (parameterized launch, panel color, global shortcut, detachable windows) are **closed** — so migrating existing panels onto the module API is unblocked.

**In progress:** EP-8 iOS (29 Swift files, 15 screens, parity unmeasured).

**What this plan does NOT re-do:** it does not "build a second module" (Timekit already is the 3rd/4th). The substrate's *next* step per `substrate-design.md` §11.4/§11.8 is **panel-as-module migration** + hardening, which Month 3 takes on.

### The four active threads, and why they're ordered this way

1. **Correctness debt** (from the 2026-07-06 audit) must be paid before more features stack on the mutation/relay paths. → Month 1.
2. **Performance at scale** must land before iOS parity bakes load-everything patterns into Swift too. → Month 2.
3. **Sync trust** (conflicts are silent last-write-wins today) is the biggest product-trust gap for a multi-device E2EE app, and iOS needs the protocol-level work before parity finishes. → Month 4, after a cheap iOS parity *audit* in Month 3 de-risks Month 5.
4. **Ship-ability** (signed/notarized/auto-updating beta, iOS TestFlight) is the endpoint. → Months 5–6.

```
        Jul        Aug        Sep        Oct        Nov        Dec
Correct ████
Perf              ████······ (benchmarks re-run monthly)
Substrate                    ████······ (migrations continue opportunistically)
Sync trust                              ████
iOS       audit prep ········ audit(Sep) ········ ████
Release                                                    ████
```

---

## Month 1 — July: Hardening & debt paydown

**Theme:** close every critical finding from the 2026-07-06 audit and lock in regression coverage, so later months build on solid ground. Nothing here is user-visible; all of it is load-bearing.

### Week 1 — Relay & crypto correctness
- [ ] **1.1 — Relay enrollment brute-force fix.** `relay-server/src/routes.rs:~205` — the `attempts >= 10` guard is dead code because nothing ever increments `attempts` (verified: inserted as `0`, only read). Add `UPDATE enroll_sessions SET attempts = attempts + 1 WHERE code_hash = ?1` *before* the check; return `429` once over the limit. Lengthen `generate_enrollment_code()` (`crypto.rs:51`) from 6 numeric digits (~20 bits) to 8–10 base32 chars (~40–50 bits). Update `docs/security-model.md` §Device enrollment and the iOS pairing UI note.
  - **Verify:** unit test that the 11th fetch returns 429 and deletes the row; two-device enrollment still works end-to-end on a local relay.
- [ ] **1.2 — Relay + crypto unit tests** (audit: `routes.rs` has *zero* tests). Add `#[cfg(test)]` to `relay-server/src/routes.rs` covering: enrollment insert→fetch happy path, TTL expiry deletes the row, attempts lockout, one-time-use delete, base64 decode errors, mutation push/pull round-trip. Add `#[cfg(test)]` to `src-tauri/src/crypto.rs`: encrypt→decrypt round-trip, `derive_code_key` determinism, `code_hash` stability, tamper-detection (flipped ciphertext byte fails AEAD).
  - **Verify:** `cargo test -p nexus-relay && cargo test -p nexus` green; new tests fail if the 1.1 fix is reverted.

### Week 2 — Transaction safety in the write path
- [ ] **1.3 — Wrap multi-table mutations in transactions.** `src-tauri/src/db/queries.rs` `apply_mutation()` — several arms touch 2–3 tables non-atomically (delete message + `message_labels` + `message_tags`; `REORDER_*` loops; sync commit of message+labels). A crash mid-arm orphans rows. Wrap each such arm in `self.conn.unchecked_transaction()?` … `tx.commit()?`. Audit each of the 74 arms; document which are single-statement (safe) vs multi (wrapped).
  - **Verify:** existing `queries.rs` test harness (`temp_vault()`) + new tests that force an error mid-arm and assert no partial state.
- [ ] **1.4 — Fix read-modify-write races.** `queries.rs:~1403` (`SET_CUSTOM_FIELD_VALUE`), `~1616` (`UPDATE_FLAG`/`COMPLETE_FLAG`) do read → JSON-merge → write unprotected; concurrent writes lose updates (the desktop+iOS case). Wrap the read-modify-write in a transaction so the read and write are atomic.
  - **Verify:** test applying two concurrent mutations to the same field/flag converges without a lost update.
- [ ] **1.5 — Stop swallowing migration errors.** `src-tauri/src/db/mod.rs:~108` — migration `execute_batch` calls are `let _ =`, hiding genuine failures (disk full, corrupt schema) behind the expected duplicate-column noise. Match on the error and ignore *only* the duplicate-column case; propagate the rest.
  - **Verify:** a deliberately malformed ALTER surfaces as an error, not a silent skip.

### Week 3 — Test infra + CI + code organization
- [ ] **1.6 — Gate Playwright e2e in CI.** Paste the ready job sketch from `e2e/README.md` into `.github/workflows/ci.yml` so the 6 specs (`smoke`, `tasks`, `tasks-from-email`, `notes`, `ai-summarize`, `timekit`) run on every PR (chromium+webkit against `vite preview`).
  - **Verify:** a PR that breaks a critical flow goes red.
- [ ] **1.7 — Split `src/state/mutations.ts` (1477 lines).** Extract the `applyMutation` switch into cohesive sub-modules imported back into the main file: `mutations/messageOps.ts`, `mutations/labelFolderOps.ts`, `mutations/metadataOps.ts`, `mutations/calendarOps.ts`. Keep `recordMutation`/`recordMutations`/provenance-envelope handling in the entry file. Pure mechanical move — the 41 existing `mutations.test.ts` cases are the safety net.
  - **Verify:** `pnpm test` unchanged pass count; no file over 800 lines.
- [ ] **1.8 — Clear the 13 `cargo check` warnings** (unused imports/vars, dead fields, deprecated `tauri_plugin_shell::open` → `tauri-plugin-opener`). Verify EP-14's "Rust unverified" note (`epic-14-checklist.md`) by running `cargo test -p nexus` against the calendar/recurrence code.

**Month 1 exit criteria:** zero open critical audit items · CI runs typecheck + lint + unit + e2e + `cargo test` (both crates) · no source file over 800 lines except the four scheduled for Month 6 · `docs/security-model.md` reflects the enrollment change.

---

## Month 2 — August: Performance & scale

**Theme:** make the architecture honest at 100k+ messages. Do this before iOS parity so the Swift `MutationEngine`/store mirror the fixed patterns, not the old ones.

### Week 1 — Measure first
- [ ] **2.1 — Benchmark harness.** Add a synthetic-vault generator (dev-only IPC or a `cargo` example) that seeds 100k messages / 500 labels / realistic custom-field spread. Record cold-start-to-interactive, list scroll frame time, filter latency, and memory in a new `docs/performance-baseline.md`. This is the scoreboard every later week re-runs.

### Week 2 — Load path (biggest win)
- [ ] **2.2 — Paginated vault hydration.** `src-tauri/src/db/queries.rs` `build_hydrate_payload()` serializes *every* message to one JSON blob across IPC at startup. Return a recent window (~2k by `received_at`) + counts; add an on-demand backfill IPC (extend `get_messages_for_label`) for older/other slices. `src/storage/local.ts` + `useStore.ts` learn a "hydrated window" concept.
  - **Risk:** filters/kanban/search/FTS assume the full set is in memory. **Spike this in week 1** — if the blast radius is large, ship windowed *rendering* first (virtualizer already exists) and put windowed *hydration* behind a flag. Decision recorded in `performance-baseline.md`.
  - **Verify:** cold start < 2s on the 100k fixture; no filter/search regressions in unit + e2e.

### Week 3 — Render path & indexes
- [ ] **2.3 — Per-slice store versions.** `src/storage/useStore.ts` — the single global `localStore.version` bumps on every mutation, re-running every derived selector app-wide. Split into `versionsBy.{messages,labels,statuses,folders,contacts,…}`; each hook subscribes to only its slice.
  - **Verify:** a single tag-add re-renders the message list but not `useLabels`/`useAccounts` consumers (measure with a render counter in the harness).
- [ ] **2.4 — Incremental indexes.** `src/storage/query.ts:70` "no status" filter scans all messages every call → maintain a `messagesByNoStatus` set updated in insert/remove index helpers. Add per-label/folder **unread** count indexes (`useStore.ts` currently iterates whole label sets per sidebar render).
- [ ] **2.5 — SQLite hot-path indexes + batched sync inserts.** Add `idx_messages_vault_status_time ON messages(vault_id, status_id, received_at DESC)` (`schema.rs`) for kanban's time-sorted status groups. Batch sync-insert of messages+labels inside one transaction per fetch page (ties to 1.3).

### Week 4 — Memory, bundle, timezone
- [ ] **2.6 — Drop MiniSearch in Tauri builds** (`src/storage/fts.ts`) — FTS5 is authoritative in native mode; MiniSearch duplicates the full-text index in JS memory (~50–100MB on large vaults). Keep it only for the web-dev path. Add Vite `manualChunks` for `@tiptap/*`, `luxon`, `ical.js`, `dockview`.
- [ ] **2.7 — Calendar timezone model decision** (known-gaps #32). `src/lib/calendarUtils.ts` derives grid cells from local-midnight while `WeekView`/`MonthView` group events by pure-UTC ISO — they disagree by a day for non-UTC viewers. Pick one model (recommend: local-day for grid + event bucketing, store instants in UTC), refactor, add regression tests for a UTC−8 and UTC+9 viewer around midnight boundaries.
  - **Verify:** delete known-gaps #32 row; tests cover DST transitions.

**Month 2 exit criteria:** `performance-baseline.md` shows < 2s cold start and < 16ms list interaction on the 100k fixture · memory down measurably after 2.6 · known-gaps #32 closed.

---

## Month 3 — September: Substrate — panel migration + iOS parity audit

**Theme:** now that the four migration gaps are closed, prove the "existing panel → module" path (substrate §11.8 platformization), and run the cheap iOS parity audit that de-risks Month 5. This month is deliberately lighter on new surface area — two migrations plus a doc-heavy audit.

### Weeks 1–2 — First panel migration: Contacts
- [ ] **3.1 — Migrate Contacts to a module** (`org.nexus.contacts`), following the Tasks/Notes/Timekit file map (`index.ts`/`model.ts`/`mutations.ts`/`reducer.ts`/`hooks.ts`/`links.ts`/panel components/`__tests__`). Contacts is the right first migration: self-contained, already has CRUD mutations, and is a natural links-graph hub (`references`/`tracks` edges to messages/events). Reuse the existing `ContactsPanel`/`ContactCard`/`ContactHoverCard` UI; the work is routing its writes through the module reducer + namespaced storage rather than the core store.
  - **Forces decisions:** `substrate-design.md` §12.4 (projection groups for the `contact` entity) and §12.9 (surface-type freeze). Resolve both in the doc as part of this task.
  - **Verify:** Contacts panel behaves identically live; new module e2e (`e2e/contacts.spec.ts`); hover card + vCard import/export still work.
- [ ] **3.2 — Module panel error boundary.** Wrap module surface rendering in `Workspace.tsx` / `surfaceRegistry` so a throwing module shows a fallback instead of taking down the workspace (audit finding). Needed before more panels become modules.
- [ ] **3.3 — Sweep for residual migration gaps** the Contacts migration exposes (the four known ones are closed; log any new ones in `known-gaps.md` with file:line + DoD).

### Weeks 3–4 — iOS parity audit (cheap, unblocks Month 5)
- [ ] **3.4 — Produce the iOS parity matrix** that known-gaps #9 and `epic-8-checklist.md` demand. For each of the 74 `MutationKind`s: does `ios/Nexus/Data/MutationEngine.swift` handle it? For each of the 15 desktop UI feature areas: which iOS screen covers it, partially or not at all? Prioritize **sync correctness** (mutation coverage) over UI polish in the ranking. Land the matrix in `epic-8-checklist.md`; downgrade known-gaps #9 from "unmeasured" to a concrete ranked gap list.
- [ ] **3.5 — Schema-drift guard** (`epic-8-checklist.md` open item): a `pnpm` script (or CI step) that fails when `ios/Nexus/Data/Schema.sql` diverges from the desktop ALTER blocks in `src-tauri/src/db/schema.rs`. Cheap insurance against silent vault-format skew.

**Month 3 exit criteria:** Contacts runs as a module with parity + an e2e · module error boundary in place · `substrate-design.md` §12.4/§12.9 resolved · iOS parity matrix merged with a ranked top-10 gap list · schema-drift guard in CI. **Month 5's scope is now known.**

---

## Month 4 — October: Sync trust — EP-9 conflicts + visibility

**Theme:** replace silent last-write-wins with visible, resolvable conflicts, and make sync state inspectable. Design already exists at `docs/conflict-resolution-design.md`; this month executes it. iOS picks up the protocol-level pieces in Month 5, so this must land first.

### Week 1 — Schema + detection (Rust)
- [ ] **4.1 — Conflict schema + detection.** Per the design draft: add `seen_lamport*` baseline columns (messages/rules/templates/event_templates/contacts/contact_groups) and the `conflicts` table + `idx_conflicts_unresolved`. In the inbound relay-apply path, for the "whole-object overwrite" and "free-text" mutation classes only (design table), compare incoming `lamport` against the local baseline; on conflict, insert into `conflicts` instead of applying silently. Idempotent/small-LWW classes skip the check (no user-visible cost).
  - **Verify:** Rust test that a concurrent rule/template/note edit produces a `conflicts` row; idempotent ops (read/archive/label) never do.

### Week 2 — Resolution flow (write path)
- [ ] **4.2 — Resolution mutation.** Resolving a conflict emits a fresh mutation (`device_id = this device`, `lamport = max(mine, theirs) + 1`) so all devices converge. Add `WF-CONFLICT-RESOLVE` handling and mark the `conflicts` row resolved. Wire undo (a resolution is itself an undoable mutation).

### Week 3 — UI
- [ ] **4.3 — Conflict UI.** `WSP-CONFLICT-CHIP` badge on affected rows/objects (add to `glossary.md` §4); a system-kind "Conflicts" view in the nav sidebar behaving like an inbox; a resolution sheet with side-by-side mine|theirs and **Keep mine / Keep theirs / Merge manually** (free-text editor pre-filled with both). First cut is chips + keep-mine/keep-theirs; manual-merge editor if the week allows. OT/CRDT for notes stays out of scope (design "out of scope for first cut").
  - **Verify:** e2e `e2e/conflicts.spec.ts` (web-mode with simulated pulled mutation); manual two-device test per the design's verification plan.

### Week 4 — Sync visibility + provider robustness
- [ ] **4.4 — Sync state UI** (known-gaps #13). Surface per-account/folder sync progress and `relay_state.last_error` (`src-tauri/src/relay/mod.rs` already captures it) in the StatusBar + a sync-detail popover. Delete known-gaps #13.
- [ ] **4.5 — Provider retry/backoff.** `gmail/sync.rs`, `providers/imap.rs`, `providers/jmap.rs` — wrap individual API calls in exponential backoff + jitter so a single transient 5xx/timeout doesn't fail the whole sync cycle. Distinguish retryable (5xx, timeout, 429) from fatal (401/403 → token refresh or surface).
- [ ] **4.6 — Relay adaptive polling + push snapshot.** `src-tauri/src/relay/mod.rs:48` fixed 30s → adaptive (30s when mutations pending, ~5min idle). Snapshot the pending mutation set before the async push loop so a mutation inserted mid-loop isn't skipped or mis-ordered (audit). Reduce VaultDb open/close churn in the sync loop where a single connection can safely span operations.

**Month 4 exit criteria:** a forced two-device concurrent edit produces a visible chip and a user-resolvable choice that converges · sync errors visible in UI · providers survive a transient 5xx · EP-9 + known-gaps #11/#13 rows deleted from `known-gaps.md`.

---

## Month 5 — November: EP-8 iOS parity push

**Theme:** close the ranked gaps from September's audit and get a syncing TestFlight beta. Scope is known because the audit (3.4) already ran.

### Weeks 1–3 — Close the top gaps
- [ ] **5.1 — Mutation coverage first.** Implement the missing `MutationKind` handlers in `ios/Nexus/Data/MutationEngine.swift` identified by the parity matrix — sync correctness beats UI parity, because a missing handler means silent divergence. Target: 74/74 kinds handled (or explicitly no-op'd with a reason).
- [ ] **5.2 — iOS conflict handling.** At minimum the protocol level from Month 4 (detection + convergence); the resolution UI can lag behind desktop if time is tight, but iOS must not silently drop conflicting edits.
- [ ] **5.3 — Close the top UI-parity gaps** from the matrix (likely: custom-field editing, kanban interactivity, calendar templates from EP-13) in priority order until the month's budget runs out. Whatever's left stays on the matrix as ranked, known gaps.

### Week 4 — Beta
- [ ] **5.4 — TestFlight beta** with relay sync against a real desktop vault. Run the full cross-device matrix from `epic-8-checklist.md` §Verification (every `MutationKind` family, both directions, < 30s convergence). Update `epic-8-checklist.md` with measured coverage; downgrade/close known-gaps #9.

**Month 5 exit criteria:** parity matrix shows measured coverage with no "unknown" cells · a real desktop+iPhone pair syncs daily without divergence for a week · TestFlight build in testers' hands · known-gaps #9 closed or reduced to a short ranked remainder.

---

## Month 6 — December: Release readiness + security review

**Theme:** make the desktop app distributable to outsiders and pass a security bar; scope EP-10 as design-only.

### Weeks 1–2 — Distributable desktop beta
- [ ] **6.1 — Signed + notarized builds + auto-update.** macOS code-signing + notarization in `tauri:build`; wire `tauri-plugin-updater` with a beta channel; opt-in crash reporting. Document the release process in a new `docs/release-process.md`.
  - **Verify:** an outsider can download, install (Gatekeeper-clean), receive an auto-update, and run.
- [ ] **6.2 — Split the remaining >1000-line files.** `SettingsPanel.tsx` (1996 → tab sub-components), `EmailComposerPanel.tsx` (1278 → RecipientFields/BodyEditor/AttachmentUploadZone), `NavigationPanel.tsx` (1087 → FolderTree/LabelTree/context menus), `EmailViewerPanel.tsx` (1085 → MessageHeader/EmailBody/AttachmentList/CalendarInvite). Mechanical extractions guarded by typecheck + e2e.

### Weeks 3–4 — Security + EP-10 design
- [ ] **6.3 — Security review pass.** Migrate `EmailViewerPanel` DOMPurify config from denylist to allowlist (tags + attrs); switch SQLCipher key PRAGMA to hex-key form (`db/mod.rs:25`); re-audit the IPC surface for path handling. If budget allows, commission an external review of the relay protocol (feeds EP-10).
- [ ] **6.4 — EP-10 encrypted-FTS: design + prototype only.** Write the design doc (blind-index approach for subject/notes, moving off whole-table SQLCipher toward zero-knowledge index) and a throwaway prototype. **Full implementation is a 2027 epic** — it's research-heavy and must not gate the beta.
- [ ] **6.5 — (Stretch) JMAP OAuth2 + PKCE** (known-gaps #29), mirroring `start_outlook_oauth`, so Fastmail/Stalwart users don't paste tokens. Drop first if the month runs hot.
- [ ] **6.6 — Docs refresh.** Update `roadmap.md` with H2 shipped work; delete all closed rows from `known-gaps.md`; refresh `CLAUDE.md` command/mutation counts.

**Month 6 exit criteria:** an outsider can install + auto-update + sync the signed desktop beta · security review items closed · EP-10 has an approved design doc · no source file over 800 lines · docs reconciled.

---

## Standing rules (every month, enforced in CI)

- `pnpm typecheck && pnpm lint && pnpm test` and `cargo test` (both crates) stay green; e2e gated in CI from July.
- New pure logic ships with Vitest **node** tests; new critical UI flows ship with a Playwright spec (`docs/testing-policy.md`). **No RTL/jsdom.**
- Every write goes through `recordMutation`/`recordMutations` — never direct store or IPC writes (CLAUDE.md).
- Fixed `known-gaps.md` rows are **deleted** in the same PR; new gaps get a row with file:line + a concrete DoD.
- No new source file crosses 800 lines.
- Substrate stays contract-only: capability **enforcement**, third-party sandbox runtime, signing, marketplace, and external module loading remain deferred (`substrate-design.md` §10) until a real third-party developer needs them.

## Risks & decision points

| Risk | Trigger to watch | Mitigation / decision |
|---|---|---|
| Paginated hydration (2.2) breaks full-set assumptions in filters/kanban/search/FTS | Spike results in Aug week 1 | Ship windowed *rendering* first; windowed *hydration* behind a flag; record decision in `performance-baseline.md` |
| iOS parity (Month 5) is bigger than one month | Sept audit ranked list looks deep | The Sept audit exists to find this early — swap Months 4↔5, or trim EP-9 to chips-only, so iOS gets more runway |
| EP-9 conflict UX is design-heavy | Oct week 3 slipping | Ship chips + keep-mine/keep-theirs first; manual-merge editor and OT/CRDT stay out of first cut (per design draft) |
| Notarization/signing setup friction (Apple certs, entitlements) | Dec week 1 | Start the Apple Developer paperwork in November as a background task so Dec is just wiring |
| Solo-maintainer bus factor on the relay protocol | ongoing | Month 1 tests + Month 6 external review; keep `docs/security-model.md` current |
| Contacts migration (3.1) reveals the module API can't express something an existing panel needs | Sept week 2 | That's the *point* of migrating Contacts first (smallest hub panel) — log the gap, decide build-now vs defer per §10, before touching Email/Calendar |

## Explicitly out of scope (2027 candidates)

Android shell (known-gaps #10) · full EP-10 encrypted-FTS implementation · third-party module sandbox runtime / signing / marketplace / external loading (`substrate-design.md` §10, §11.8) · Email & Calendar panel migrations (Contacts proves the path first; these follow once the API is confirmed) · OT/CRDT for concurrent note edits · drag-out-to-detach gesture (known-gaps #30 — the detach button covers the intent) · re-docking a popped-out panel · sender-reputation/spam panel (known-gaps #14) · Documents module (substrate §11.5) · sandboxed reader (§11.6) · full AI layer (§11.7).

## How to read effort tags

**S** ≤ 1 day · **M** 1–5 days · **L** ≥ 1 week. A "week" above assumes the recent one-theme-per-month cadence with AI-agent assistance; compress or stretch to your actual availability. The month boundaries are guide rails, not deadlines — the *ordering* is the load-bearing part, because each month removes a specific risk from the next.
