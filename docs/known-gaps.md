# Known Gaps

**Single canonical register of what is broken, partial, stubbed, mis-tagged, or planned-but-not-shipped.**

Read this before claiming a feature is "done". When you ship a fix, **delete the row**. When you discover a new gap, **add a row**. This file is the SLA between code reality and documentation reality.

This document supersedes the ad-hoc "Confirmed Planned Gaps" section that used to live in `roadmap.md`; `roadmap.md` now links here instead of duplicating.

Last verified against source: 2026-06-19.

---

## Severity legend

| | Meaning |
|---|---|
| 🔴 | **Broken or incorrect** — code/docs claim something that is not true. Fix soon. |
| 🟡 | **Stubbed** — declared, named, or shipped behind a UI, but the implementation is incomplete or fake. |
| 🟠 | **Planned** — acknowledged future work, not yet started. |
| 🟢 | **Drift** — documentation lagged code; fixed in the current pass but listed for traceability. |

Effort tag: **S** (≤ 1 day) / **M** (1-5 days) / **L** (≥ 1 week).

---

## 🔴 Broken or incorrect

> Added 2026-07-07 from the audit recorded in `docs/roadmap-2026-H2-plan.md` (Month 1). All three verified against source, not sub-agent hearsay.

| # | Item | Where | What's wrong | Definition of done | Effort |
|---|---|---|---|---|---|
| 33 | **Relay enrollment rate-limit is dead code** | `relay-server/src/routes.rs:~163` (insert) + `:~210` (check) | `attempts` is inserted as `0` and **never incremented** — the `if attempts >= 10` guard in `fetch_enroll_session` can never fire. `docs/security-model.md` §Device enrollment documents "max 10 attempts" as a real protection; it does not exist. Combined with a 6-digit code (`crypto.rs:51`, ~20 bits) and 10-min TTL, an on-path attacker can brute-force the enrollment code and decrypt the vault key during an active window. | `UPDATE enroll_sessions SET attempts = attempts + 1` before the check; return 429 once over; add a test that the 11th fetch is rejected. Lengthen `generate_enrollment_code()` to 8–10 base32 chars (~40–50 bits). Update `security-model.md`. | S |
| 34 | **`apply_mutation` is not atomic (log vs. projection can diverge)** | `src-tauri/src/db/queries.rs:1242-1248` | `apply_mutation` INSERTs the `mutations` log row, then calls `apply_mutation_to_tables` as a **separate, unguarded** step. If the table-apply errors, the mutation is durably logged but never applied → the log and derived state diverge permanently (and it replays wrong on rehydrate). The entire 3464-line `queries.rs` contains exactly **one** `unchecked_transaction`. | Wrap log-insert + table-apply in one transaction; commit only on success. | M |
| 35 | **Multi-statement & read-modify-write mutation arms lack transactions** | `src-tauri/src/db/queries.rs` — `SET_CUSTOM_FIELD_VALUE`/`CLEAR_CUSTOM_FIELD_VALUE` (`:1403`, `:1422`), `UPDATE_FLAG`/`COMPLETE_FLAG` (`:1616`, `:1632`), and any `DELETE_*`/`REORDER_*` arm touching ≥2 tables | Read → JSON-merge → write with no transaction loses concurrent updates (the desktop+iOS multi-device case); the read also swallows failure via `unwrap_or_else(|_| "{}")`, silently resurrecting a blank object if the row is missing. Multi-table deletes/reorders can leave orphaned rows on mid-arm failure. | Wrap each such arm in `self.conn.unchecked_transaction()` … `commit()`; propagate the read error instead of defaulting to `{}`. | M–S |

---

## 🟡 Stubbed implementations (claimed shipped or named, actually partial)

| # | Item | Where | What's wrong | Definition of done | Effort |
|---|---|---|---|---|---|
| 9 | **EP-8 iOS parity** | `/ios/` (29 Swift files) | EP-8 is "in progress". Desktop has 57 IPC commands and 15 UI feature areas; iOS has 15 UI screens but no claim of feature parity has been verified. `MutationEngine.swift` exists but coverage vs `src/state/mutations.ts:applyMutation()` is unmeasured. | Produce a parity audit: list every desktop feature and which iOS screen (if any) covers it. Currently captured at a high level in `docs/epic-8-checklist.md`. | L |

---

## 🟠 Planned gaps (acknowledged, scheduled)

| # | Item | Owner epic | Notes |
|---|---|---|---|
| 10 | Android shell | EP-8 follow-up | iOS first; Android after parity is reached. |
| 11 | Conflict resolution UI | EP-9 | Conflicts are currently silent last-write-wins via Lamport ordering. No user-visible conflict chips. Design draft: `docs/conflict-resolution-design.md`. |
| 12 | Encrypted FTS hardening | EP-10 | Move from at-rest encryption (SQLCipher of the whole `messages_fts` table) to true zero-knowledge encrypted index (e.g., blind index for subject/notes). |
| 13 | Sync state UI (per-folder progress, error surfacing) | EP-9 or later | `relay_state.last_error` is captured (`src-tauri/src/relay/mod.rs`) but no per-folder progress surface exists. |
| 14 | Sender reputation / spam panel | Future | Mentioned in `docs/notes/panels-brainstorm.md` only. |
| 29 | JMAP OAuth2 + PKCE flow | EP-6 follow-up | JMAP auth today is bearer-token only (user pastes an API token in `JmapFlow`). Add an OAuth2 + PKCE flow mirroring `start_outlook_oauth` so Fastmail / Stalwart users don't have to generate tokens manually. Provider impl in `src-tauri/src/providers/jmap.rs` is unchanged — only the onboarding + token refresh layer needs work. |
| 30 | Drag-out-to-detach gesture | Multi-window follow-up | De-dockable panels (`src/windows/`, `src-tauri/src/popout.rs`) detach via the per-tab **external-link button** and ⌘⇧N (composer). The spec's "drag a panel outside the workspace bounds to spawn a window" gesture (`docs/UI-DESIGN-SYSTEM-SPEC.md` §6.3.2) is **not** wired — the button covers the same intent more reliably. Re-docking a pop-out back into the main grid is also not yet supported (close it and re-open from the source). |
| 31 | Substrate runtime (enforcement layer) | Substrate follow-up / EP-modules | The module substrate ships the *contract* — `ModuleManifest`/`registerModule`, capability vocabulary, surface taxonomy + trust gating, namespaced storage (`src/modules/`). Deliberately deferred per design principle P6: capability **enforcement**, the third-party **sandbox runtime**, signing/marketplace, external module loading, and **live UI wiring** of contributed surfaces into dockview. See `docs/substrate-design.md` §7, §10. Build these only once a real second module proves the API. |
| 32 | Calendar grid vs. event-grouping timezone inconsistency | Calendar follow-up | `generateWeekDays`/`generateMonthCells` (`src/lib/calendarUtils.ts`) derive grid cells from `new Date(iso + "T00:00:00")` (**local** midnight → UTC), while event grouping in `WeekView`/`MonthView` uses `new Date(startTs).toISOString()` (**pure UTC**). These can disagree by a day for non-UTC viewers. Fixing it is a systemic local-day-vs-UTC-day model decision with high regression risk — surfaced during the 2026-06-19 hardening pass, intentionally not auto-fixed. |
| 36 | Gmail server-side filter import | EP-7 follow-up | The Gmail API exposes the user's server-side filters via `users.settings.filters.list` (`criteria` + `action` objects). Nexus's rules engine (EP-7) is entirely **local/internal** — it does not read or mirror Gmail's existing filters. No `users.settings.filters` call exists in `src-tauri/src/gmail/`. **Done** = a one-way importer that fetches Gmail filters, maps `criteria`/`action` to Nexus rule shape, and lets the user adopt them into the local rules engine. Label colors already sync this way (`src-tauri/src/gmail/label_map.rs`); filters are the analogous unbuilt piece. Two-way sync (push Nexus rules back to Gmail) is out of scope. |
| 37 | Gmail restricted-scope / CASA production gate | Compliance, pre-launch | Reading full message bodies puts Nexus in Gmail **restricted scopes**. Google caps unverified apps at **100 users / "Testing" mode**; going public requires a third-party **CASA** security assessment (~$15k–75k/yr). Not a code defect — a launch prerequisite to track. **Mitigating design:** Nexus is local-first (OAuth tokens and mail never reach a Nexus-operated server; the relay stores only ciphertext — see `docs/security-model.md`), which should qualify for the **lower CASA tier**. Action before any public launch >100 users: confirm current tier, document the local-first data-flow for the assessor, budget the audit. Also note Google's announced **2026 API quota overage billing** — local-sync architecture (already in place) is the mitigation. |

---

## 🟢 Documentation drift (fixed in this pass — listed for traceability)

| # | Item | Fix |
|---|---|---|
| 15 | `CLAUDE.md` said "44+ IPC commands" | Updated to **57** (verified against `src-tauri/src/lib.rs:invoke_handler!`). |
| 16 | `CLAUDE.md` said "MutationKind enum (45+ kinds)" | Updated to **72** (verified against `src/data/types.ts` enum block). |
| 17 | `CLAUDE.md` claimed EP-11 IPC `get_calendar_events` and `delete_calendar_event` | Neither exists. Hydration happens via `load_vault_data`; deletion uses the `DELETE_CALENDAR_EVENT` mutation kind. CLAUDE.md updated. |
| 18 | `src/data/types.ts:495` tagged calendar mutations as `// Calendar ops (EP-10)` | Re-tagged to EP-11 (EP-10 is conflict UI). |
| 19 | Missing `epic-6-checklist.md` | Created — with explicit JMAP/IDLE gap callouts. |
| 20 | Missing `epic-8-checklist.md` | Created — captures current iOS state as of 2026-05-28. |
| 21 | No `CONTRIBUTING.md` | Created. |
| 22 | No canonical IPC reference | Created `docs/ipc-api-reference.md`. |
| 23 | No canonical DB reference | Created `docs/database-reference.md`. |
| 24 | Security model scattered across `relay.md` / `user-guide.md` / `architecture.md` | Consolidated into `docs/security-model.md`. |
| 25 | No diagrams anywhere | Added mermaid diagrams to `CLAUDE.md`, `architecture.md`, `developer-guide.md`, `relay.md`. |
| 26 | `epic-{0,1,2,3,7,11,12,13}` list in CLAUDE.md "Where to Find Things" | Updated to include 4, 5, 6, 8. |
| 27 | Repository Layout block did not mention `src-tauri/src/providers/` or `smtp.rs` | Added. |

---

## Maintenance rule

When you submit a PR that fixes an item:
1. **Delete the row** from this file (don't strike-through, don't move to a "fixed" section — just delete).
2. If the fix changes documented behavior elsewhere, update that doc in the same PR.

When you discover a new gap:
1. Add a row to the appropriate severity section.
2. Cite the file path and line number — anonymous "TODO somewhere" entries get deleted on sight.
3. Define what "done" means in concrete, verifiable terms.
