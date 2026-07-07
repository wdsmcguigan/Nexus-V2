# Agent Handoff — Operating at Full Capability on Nexus-V2

**Written:** 2026-07-07, by the outgoing Claude Fable 5 sessions, for every agent that follows (Opus, Sonnet, or otherwise).
**Purpose:** `CLAUDE.md` tells you *what the rules are*. This document tells you *how to think* — the judgment layer, verification discipline, and failure patterns that were learned across the sessions that built this project. Model capability differences are mostly compensable with process; this file is that process, made explicit.

**How to use this:** read §1–§3 at the start of any non-trivial session. §8 is a copy-paste prompt addendum the maintainer can inject into any agent's context. §5 is a list of real incidents — each one is a class of mistake that *will* recur unless you check for it.

**Companion — the generic doctrine:** this file is the *project-specific* layer. The *model-agnostic* Fable 5 operating doctrine (verification gates, failure-mode enumeration, adversarial self-review, subagent orchestration, reporting standards) lives in the **Fable 5 Handbook** at `/Volumes/WDSM_Jebediah/VIBECODING/FABLE 5/fable5-handbook/` (7 chapters + prompt addendums), and is auto-loadable in any session as the **`fable5-doctrine` skill** (`~/.claude/skills/fable5-doctrine`). Load that skill at the start of substantive work; read this file for everything Nexus-specific. The two do not overlap: the handbook says *how to operate*; this file says *what is true here*.

---

## 1. Read order (the first ten minutes of any session)

1. **`CLAUDE.md`** — invariants, gotchas, commands. Loaded automatically; actually read the Key Patterns and Known Gotchas sections, don't skim them.
2. **`docs/known-gaps.md`** — the single canonical register of what is broken, stubbed, or planned. **Never assume a feature is "done" because an epic checklist or roadmap says shipped.** The register is maintained by deletion: a fixed row is removed in the same PR that fixes it, so what's listed is live.
3. **`docs/roadmap-2026-H2-plan.md`** — the sequenced July–December 2026 plan (36 tasks, week-level, acceptance criteria). The *ordering* is the load-bearing part: correctness → performance → panel migration → sync trust → iOS → release. Before starting new work, check whether it's already sequenced there — and whether something earlier in the sequence should block it.
4. **Session memory** (`MEMORY.md` index, auto-loaded) — point-in-time observations. Verify any file:line or behavioral claim from memory against current source before acting on it.
5. **For the specific area you're touching**, the relevant deep doc from the map in §7.

---

## 2. Current state (verified 2026-07-07)

- **Health:** `pnpm typecheck` clean · `pnpm lint` zero warnings · `pnpm test` 510/510 · `cargo check` compiles (13 minor warnings) · Playwright installed, 6 e2e specs (`smoke`, `tasks`, `tasks-from-email`, `notes`, `ai-summarize`, `timekit`), **not yet gated in CI**.
- **Shipped:** EP-0…EP-7, EP-9…EP-14 (through the standalone provider-independent calendar), plus the module substrate with four real modules merged to `main`: **Tasks, Notes, Timekit, AI tracer-bullet**. All four panel-migration gaps (parameterized launch, panel color, global shortcuts, detachable windows) are **closed** — panel-as-module migration (substrate §11.8) is unblocked.
- **In progress:** EP-8 iOS (29 Swift files, ~15 screens, parity **unmeasured** — the Month-3 audit in the H2 plan produces the parity matrix).
- **Three verified 🔴 bugs** (known-gaps #33/34/35, all confirmed against source, not sub-agent summaries): relay enrollment rate-limit is dead code (brute-forceable 6-digit code), `apply_mutation` logs and applies non-atomically, and read-modify-write mutation arms lose concurrent updates. These are Month 1 of the H2 plan and should be fixed **before** anything new stacks on the mutation/relay paths.
- **Docs drift note:** `CLAUDE.md`'s epic list ends at EP-13; EP-14 (standalone calendar) shipped since. When counts in `CLAUDE.md` (57 IPC commands, 74 MutationKinds, 31 tables) matter to your task, re-verify against `lib.rs` / `types.ts` / `schema.rs`.

---

## 3. The judgment layer — how to think about this codebase

These are not rules to memorize; they are the reasoning moves that prevented (or, when skipped, caused) real defects.

### 3.1 The mutation pipeline is the constitution

Every state change is an event in an append-only log, replayed into projections. This single fact generates most of the codebase's invariants:

- **One write path.** UI intent → `recordMutation()`/`recordMutations()` → optimistic store update → IPC `apply_mutation` → `mutations` table → (local-first FS side-effects) → relay drainer. Writing to the store, calling mutation IPC directly, or touching the DB from the frontend **breaks undo, breaks the relay queue, breaks sibling windows, and breaks iOS** — four failures from one shortcut. This applies to *everything*: rules, templates, event templates, module entities.
- **Reducers must be replay-deterministic.** No `Date.now()`, no randomness, no store reads inside a reducer. Timestamps are stamped **at record time in the helper**, never in the reducer (this exact bug exists as deferred item: Tasks priority/status edits don't bump `updatedAt`; Notes fixed it by stamping in helpers).
- **Compound operations must be atomic.** Task-from-email = task + link in one `recordMutations` call so one ⌘Z reverts both. If you ever emit two related mutations separately, you've created a half-undoable state.
- **Provenance flows in the payload envelope** (`src/state/provenance.ts`, `__nexusMeta` key, no DB column). AI/module-generated mutations carry `source:"ai"`/`"module"`. Known wart: `redoLastMutation` re-persists without provenance (redone AI mutation becomes `"user"`).

### 3.2 Every change has a six-surface blast radius

Before editing anything stateful, walk this checklist. Fable-level foresight on this project is mostly *this list, applied every time*:

1. **In-memory store / undo** — does the reducer handle it? Is there an inverse for undo?
2. **SQLite projection** — does `queries.rs` `apply_mutation` have an arm? Is it transactional? (See gaps #34/#35 — most arms currently are not.)
3. **Relay / other desktop devices** — does the mutation serialize, encrypt, and replay correctly on a peer?
4. **Sibling windows (pop-outs)** — every committed mutation is broadcast as `vault:mutation-applied`; siblings apply it via `applyRemoteMutation()` (pure reducer path, **never** `recordMutation` — that would re-persist and double undo). Will your change double-fire a side-effect (toast, chime, worker) in a pop-out? Side-effects belong only where the worker runs (main window, gated on `label === "main"`).
5. **iOS** — `ios/Nexus/Data/MutationEngine.swift` must handle the kind or divergence is *silent*. New MutationKind = an iOS parity-matrix entry, minimum.
6. **Local-first filesystem** — in `"local-first"` mode, folder/message mutations have FS side-effects with watcher-cookie suppression. Does your change need one? Would the watcher echo it back as a duplicate mutation?

If a proposed change only considered surfaces 1–2, it is not done being designed.

### 3.3 "Done" claims require the register, not the checklist

Epic checklists and roadmap say what was *attempted*; `known-gaps.md` says what is *actually true*. The project's own security doc documented an enrollment rate-limit that turned out to be dead code (#33). Treat all documentation — including this file — as claims to verify, with code as the only authority. When you find drift, fix the doc in the same PR or add a gap row; don't silently absorb the knowledge.

### 3.4 Substrate discipline: contract-only, build-on-demand

The module substrate (`docs/substrate-design.md`) deliberately defers capability *enforcement*, sandboxing, signing, marketplace, and external loading (§10) until a real third-party developer needs them. Do not "helpfully" build these. The next substrate step is **migrating existing panels** (Contacts first — H2 plan 3.1), which is intentionally chosen to *discover* API gaps cheaply. When a migration exposes a gap: log it in `known-gaps.md` with file:line + definition-of-done, then decide build-now vs. defer — don't just build.

### 3.5 Scope discipline is a feature of intelligence, not a limit on it

The strongest sessions on this project were surgical: every changed line traceable to the request, existing style matched, adjacent mess left alone (mentioned, not fixed). Over-building is the most common way a capable model produces net-negative work here. The CLAUDE.md "Think Before Coding / Simplicity First / Surgical Changes" rules are the maintainer's actual preference, confirmed repeatedly — treat them as hard constraints. When you see something out-of-scope worth fixing, say so or spawn a task chip; don't fold it into the diff.

---

## 4. Verification discipline

### 4.1 The gate

Nothing is "complete" until this passes, run fresh, output actually read:

```bash
pnpm typecheck && pnpm lint && pnpm test        # frontend
cargo check -p nexus && cargo test -p nexus     # Tauri backend (when Rust touched)
cargo check -p nexus-relay                      # relay (when relay touched)
pnpm e2e                                        # when a critical UI flow changed
```

State results plainly. If a step failed or was skipped, say that — a caveat recorded honestly ("merged on user instruction without live verification"; see §5.4) has repeatedly turned out to be load-bearing information later.

### 4.2 The sub-agent hearsay rule

Sub-agents (Explore, reviewers, workflow fleets) are for *finding* things, not for *establishing* things. Before asserting a finding as fact — especially a bug, a security claim, or a "this is dead code" claim — **verify it against the actual source yourself**, at the cited file:line. The three 🔴 bugs in known-gaps carry the annotation "verified against source, not sub-agent hearsay" because sub-agent audits also produced plausible-but-wrong findings that died on verification. Adversarially verify: try to *refute* the finding before you report it.

### 4.3 Live verification beats inference

The testing policy (`docs/testing-policy.md`) is uniform and deliberate: pure logic → Vitest **node** tests; critical UI flows → Playwright e2e; **no React Testing Library / jsdom, ever** (rejected because it can't exercise this app's dockview/drag/layout reality and would create a two-standard codebase). For Tauri-only behavior the web harness can't reach (OS windows, tray, FS watcher), verify via `pnpm tauri:dev` and *say what you exercised*. "Live-verified" must name the paths exercised — see §5.2 for why.

### 4.4 Trust boundaries of your own context

- **Memory files** are point-in-time; verify before asserting.
- **Docs** drift; code wins.
- **Your own summary of earlier context** can be wrong; re-open files instead of quoting your recollection of them when precision matters.

---

## 5. Failure patterns — real incidents, each a recurring class

1. **The uncommitted-artifact loss (2026-07-07).** A full-day audit produced `docs/roadmap-2026-H2-plan.md` + known-gaps updates — left uncommitted in a session worktree, unreferenced by any branch, one `worktree prune` away from gone. It was recovered by luck (this handoff session went looking). **Class:** work products that exist only in a worktree's working directory are not saved. **Rule:** before ending any session, commit doc/plan artifacts to the session branch, or explicitly tell the user they're uncommitted and where.
2. **"Live-verified" that exercised one of two paths.** The email-row right-click "Create task from this email" was recorded as live-verified — but only the ⌘K path had been exercised; the right-click path never fired (Radix `<ContextMenu.Trigger asChild>` around a component whose closed props silently dropped the injected `onContextMenu`). Found months later by e2e. **Class:** verification claims scoped narrower than they read. **Rule:** name what you exercised; test every *entry point* to a feature, not just one.
3. **Silent prop-drop via `asChild`.** Same incident, second lesson: Radix `asChild` composition + a component with a closed props interface = injected handlers vanish with no error. **Rule:** when wrapping a custom component in any `asChild` trigger, confirm it spreads unknown props (or use a `display: contents` wrapper).
4. **Merged without live verification, flagged honestly.** Detachable module panels are Tauri-only; the web e2e harness cannot cover the OS-window behavior. They were merged on the maintainer's instruction with that caveat *recorded in memory and the spec*. That caveat is the first place to look if pop-out module bugs surface. **Rule:** when you accept a verification gap, write it down where the next agent will find it.
5. **The macOS 15 crash.** Two layered causes (tao `MainThreadMarker` panics — patched via `Cargo.toml` tao patch — and an 8-byte stub `icon.icns` that made AppKit throw on a zero-size image). **Rules:** never remove the tao patch; never "clean up" the icons; if editing a cargo git-checkout dependency, delete `target/debug/.fingerprint/<crate>-<hash>` to force recompile (cargo hashes content, ignores mtimes).
6. **E0034 in `queries.rs`.** Adding `use rusqlite::OptionalExtension;` there collides with the local `OptionalExt` blanket impl. The file is ~3.5k lines; an import added by habit breaks the build.
7. **Recurring-event corruption.** Routing a recurring calendar instance through `UPDATE_CALENDAR_EVENT`'s timestamp-swap corrupts the series. The drag-eligibility rules in `WeekView`/`MonthView` (`CLAUDE.md` → "Drag-to-reschedule and recurring events") encode which instances may move and through which path (`editEventOccurrence`, never `rescheduleCalendarEvent`). Do not "simplify" them.
8. **`updateCalendarEvent` identifies by `externalId`,** not internal id — using the internal id *silently* fails to push to Google. **Class:** same-shaped identifiers with different referents. Check which id an IPC wants before calling it.
9. **Non-`Send` `VaultDb` across `.await`.** Holding `&VaultDb` across an await point fails to compile (at best) — the pattern is: pass `db_path: &str`, open a fresh `VaultDb::open()` after the awaits.

---

## 6. Session hygiene protocol

1. **Branching:** feature branches `claude/nexus-<topic>-<id>` (or harness-assigned worktree branches); never commit to `main` directly; merges to main happen deliberately with the gate green.
2. **Before ending a session:** (a) gate run + results stated; (b) artifacts committed to the session branch (see §5.1); (c) memory updated — one file per durable fact, `MEMORY.md` index line added, stale memories corrected or deleted; (d) `known-gaps.md` rows added/deleted to match reality; (e) unmerged branches and their state named in the final message.
3. **Specs and plans** for substrate/module work live in `docs/superpowers/{specs,plans}/YYYY-MM-DD-<topic>*` — follow the existing pattern; they've proven to be the effective handoff unit between sessions.
4. **Attribution:** commit trailers disabled per the maintainer's global settings — plain conventional-commit messages (`feat:`, `fix:`, `docs:`, …).
5. **Multi-agent work:** parallelize *exploration and review* freely; keep *writes* single-threaded per file area, or isolate with worktrees. Two-stage review per task + a whole-branch final review (the Timekit pattern: 22 task commits, each independently green) is the proven shape for large builds.

---

## 7. Documentation map

| Need | Read |
|---|---|
| Invariants, gotchas, commands, key patterns | `CLAUDE.md` |
| What's actually broken/stubbed (canonical) | `docs/known-gaps.md` |
| Forward plan, sequencing rationale, 36 tasks | `docs/roadmap-2026-H2-plan.md` |
| Shipped-work record | `docs/roadmap.md` |
| System design + "why" | `docs/architecture.md` |
| Module platform contract (substrate) | `docs/substrate-design.md` |
| How to build a module (worked example) | `docs/module-authoring.md` + `src/modules/tasks/` |
| Testing policy (node + Playwright, no RTL) | `docs/testing-policy.md` |
| IPC inventory (all commands) | `docs/ipc-api-reference.md` |
| DB schema + ERD | `docs/database-reference.md` |
| Security model (vault, relay, enrollment) | `docs/security-model.md` |
| Conflict-resolution design (EP-9, Month 4) | `docs/conflict-resolution-design.md` |
| Stable terminology / IDs | `docs/glossary.md` |
| Design tokens / UI system | `docs/UI-DESIGN-SYSTEM-SPEC.md` |
| Dev recipes, env setup | `docs/developer-guide.md` |
| Per-epic acceptance detail | `docs/epic-N-checklist.md` |
| Session-to-session specs/plans | `docs/superpowers/{specs,plans}/` |
| Cross-session memory | `~/.claude/projects/-Users-gypsyadmin-NEXUS-V2/memory/` |

Canonical code entry points: `src/data/types.ts` (all types + MutationKind) · `src/state/mutations.ts` (the write path) · `src-tauri/src/commands.rs` + `lib.rs` (IPC) · `src-tauri/src/db/{schema,queries}.rs` (persistence) · `src/storage/tauri.ts` (typed IPC wrappers) · `src/storage/useStore.ts` (read hooks) · `src/modules/` (substrate).

---

## 8. Prompt addendum (copy-paste for any successor agent)

The maintainer can append this block to `CLAUDE.md`, a rules file, or a session prompt. It distills the operating level this project expects.

```markdown
## Operating Protocol — Nexus-V2 (successor-agent addendum)

You are working on a codebase previously developed to a high standard. Match it by
following this protocol, which compensates for any capability gap with process:

1. GROUND TRUTH FIRST. Before non-trivial work: read docs/known-gaps.md (canonical
   register of what's broken — never assume "done" from checklists), check
   docs/roadmap-2026-H2-plan.md for sequencing (ordering is load-bearing:
   correctness → perf → panel migration → conflicts → iOS → release), and treat
   docs/memory as claims to verify against source, not facts.

2. ONE WRITE PATH. Every state change goes through recordMutation()/recordMutations()
   in src/state/mutations.ts. Never write to the store, call mutation IPC directly,
   or touch the DB from the frontend. Reducers stay replay-deterministic (no
   Date.now/randomness inside; stamp timestamps in record-time helpers). Related
   mutations are emitted atomically (one undo reverts all).

3. SIX-SURFACE BLAST RADIUS. Before any stateful change, walk: (1) store/undo/inverse,
   (2) SQLite arm in queries.rs (transactional?), (3) relay replay on peer devices,
   (4) sibling pop-out windows (applyRemoteMutation, no double side-effects; workers
   main-window-only), (5) iOS MutationEngine.swift coverage, (6) local-first FS
   side-effects + watcher cookies. A design that covered only 1–2 is incomplete.

4. VERIFY, DON'T INFER. Nothing is "complete" until `pnpm typecheck && pnpm lint &&
   pnpm test` (plus cargo check/test and e2e where relevant) has been RUN and READ.
   State results plainly, including failures and skips. "Verified" must name the
   exact paths exercised — test every entry point to a feature, not one. Sub-agent
   findings are leads, not facts: confirm at the cited file:line, and try to refute
   a finding before reporting it.

5. SURGICAL SCOPE. Every changed line traces to the request. Match existing style.
   Don't refactor adjacent code, don't add speculative flexibility, don't build
   deferred substrate machinery (capability enforcement, sandboxing, marketplace —
   substrate-design.md §10). Out-of-scope findings: mention or file, don't fold in.

6. SURFACE, DON'T ABSORB. State assumptions; present competing interpretations
   instead of picking silently; push back when a simpler approach exists; when you
   accept a verification gap or make a tradeoff, write it down where the next agent
   will find it (known-gaps.md row with file:line + definition-of-done, spec caveat,
   or memory file).

7. SESSION HYGIENE. Work on a feature branch; COMMIT doc/plan artifacts before the
   session ends (uncommitted worktree files have been lost before); update memory
   (one file per fact + MEMORY.md index; fix stale entries); keep known-gaps.md in
   sync (delete fixed rows in the fixing PR); name unmerged branches in your final
   message. No AI attribution trailers in commits.

8. KNOWN LANDMINES (do not relearn these): tao Cargo.toml patch and icon.icns are
   load-bearing (macOS 15 crash); no `use rusqlite::OptionalExtension` in queries.rs
   (E0034); VaultDb is not Send — pass db_path and reopen after awaits; recurring
   calendar instances never go through UPDATE_CALENDAR_EVENT (series corruption);
   updateCalendarEvent takes externalId, not internal id; EmailBody iframe uses
   contentDocument.write, not srcDoc; tag navigation uses "tag:<name>" pseudo-IDs;
   Radix asChild silently drops injected handlers on closed-prop components; no
   React Testing Library/jsdom ever — Vitest node + Playwright only.
```

---

*If you are the agent reading this: the bar is not "produce plausible code." The bar is "produce verified changes whose blast radius you walked in advance, whose caveats you wrote down, and whose artifacts survive your session." Everything above exists because a session either met that bar or taught us what happens when one doesn't.*
