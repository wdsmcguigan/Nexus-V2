# Product

## Register

product

## Users

A single power user today (the developer/owner), expanding to privacy-conscious email power users on macOS. They live in the app for hours at a stretch, triaging high-volume inboxes (600+ messages, dozens of labels), and expect keyboard-first, multi-panel workflows. Context: desktop, long sessions, often dark rooms — dark theme is the primary design target.

## Product Purpose

Nexus is a local-first, privacy-focused email client (Tauri 2 + React). All mail lives in an encrypted local vault; sync is optional and E2EE. It unifies mail, contacts, calendar, tasks, and notes in a dockable panel workspace. Success = a user can triage, search, and organize a large mailbox faster than in Gmail's web UI, without their data leaving the machine.

## Brand Personality

Power tool, not consumer app. Three words: **dense, precise, calm**. The design optimizes for density without noise, keyboard primacy, spatial memory, and focused attention (Content-Aware Dimming — metadata recedes, content reads first). Confidence comes from restraint, not decoration.

## Anti-references

- **Generic SaaS dashboard** — card grids, gradient accents, hero metrics, template chrome.
- **Electron-app blandness** — default-shadcn styling with no point of view, uniform padding everywhere.
- Also avoid consumer-webmail softness drifting in (oversized rounded chips, playful pastels as structure rather than accent).

## Design Principles

1. **Every pixel earns its keep** — density is a feature; hierarchy prevents crowding.
2. **Keyboard primacy** — every state reachable, visible, and distinguishable without a mouse.
3. **Spatial memory** — panels, columns, chrome live in predictable places across sessions.
4. **Metadata recedes, content leads** — dim the scaffolding so the message reads first.
5. **Dark is designed, light is derived** — both themes must feel intentional, but dark is the reference.

## Accessibility & Inclusion

WCAG 2.1 AA: ≥4.5:1 body-text contrast, ≥3:1 large text/UI components, 2px solid accent focus ring on every interactive element, full keyboard reachability, `prefers-reduced-motion` honored. Canonical checklist lives in docs/UI-DESIGN-SYSTEM-SPEC.md §10.
