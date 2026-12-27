---
name: page-qa-framework
description: >-
  2-Track / 5-Lens / 6-UI-State / S1-S3 Page Testing & UI/UX QA Framework for Joyful-Fermi
  (governed by D:\Obsidian\dndtools35\01-Architecture\Page-Testing-and-QA-Framework.md):
  scope escalation rules, Track A automated probes, Track B human/Carbon UX lenses, and Standard Finding Card format.
---

# Page Testing & UI/UX QA Framework

Single source of truth: `D:\Obsidian\dndtools35\01-Architecture\Page-Testing-and-QA-Framework.md` (alongside `Calm Sheet Design Language.md` and `UI-UX Design System and Do-Dont Master Guide.md`).

## 1. Scope Selection & Auto-Escalation (`S1 / S2 / S3`)

| Scale | When | Required Verification |
| :--- | :--- | :--- |
| **`S1` (`<1s` + 2m)** | Single **leaf** card, chip, or localized CSS tweak | Local `verify_and_sync.js` (Track A static) + Track B **`L2 / L3 / L4` (`375px` included)** on the changed component. **Auto-escalate to `S2`** if `ui_components.js`, `design_tokens.css`, `ui_shared.js`, or `hub.html` is touched. |
| **`S2` (~5m)** | Flow, modal, dropdown, Crafter brick, or shared component | `verify_and_sync.js` + applicable **`A1–A6`** Playwright probes + full Track B **`L1–L5`** + *Create -> View -> Use -> `F5` Reload -> Undo/Remove* cycle & cross-path parity. |
| **`S3` (Pre-`main`)** | Multi-module feature, engine change, or release gate | Full `powershell -ExecutionPolicy Bypass -File tools/check_all.ps1` + all Track A **`A1–A6`** / **`K1–K5`** probes (`L8`) across **`00_empty_new_hero_lvl1.json`**, **`06_stress_gish_v3_lvl17.json`**, and **`07_scope_subsystems_companion_lvl12.json`** + **`L9` Rule Master E2E** capability check. |

## 2. Track A Commands (Zero-Noise Automation)

```powershell
$node = "C:\Users\tarum\AppData\Local\ms-playwright-go\1.57.0\node.exe"
& $node tools/verify_and_sync.js          # Static gates + CSS token dictionary (A4)
powershell -File tools/ui_smoke/run.ps1   # Full Docker Playwright suite incl. L8 (A1-A6)
```

## 3. Track B Protocol (2 Contexts · `L1–L5` · 6 UI States)

Identify context first (**Tabletop Play** `Play`/`Spine`/`Hub` -> 2s scan + 1 click vs **Authoring** `Build`/`Prep`/`Gear`/`Rule Crafter`/`Modals` -> guidance + Poka-Yoke + preview/copy), then verify across all **6 UI states**: `Empty`, `Loading (CLS < 0.05)`, `Error`, `Extreme`, `Partial`, and `Mode/Entity Scope` (`Hero/Companion`, `Wild Shape Meld`, `Total Defense`, `CoW` isolation).

- **`L1` Mental Model & 3s Hierarchy:** `0` duplicate field entry, `0` raw JSON keys (`btype`, `condKind`, `varKey`), max `1` filled primary CTA/card.
- **`L2` System Status & Computed Truth:** Action feedback (`Use`/`Save`/`Cast`/discharge) visible at source & target; SSOT RAW parity.
- **`L3` 6 UI States Stress:** Covered across all states above, single-item `Partial` grids balanced.
- **`L4` Visual Craft, A11y & 3 Themes (`slate`/`obsidian`/`midnight`):** `>=4.5:1` primary / `>=3:1` secondary contrast, visible `>=2px` `:focus-visible`, non-color cues, `#f59e0b` strictly `✦`, `{40, 36, 32, 24}px` height scale.
- **`L5` Flow, Poka-Yoke, Persistence & Parity:** Reversible actions (`un-pin`, `undo`), structured typo-proof inputs, `F5` CoW persistence, dirty-close guard, cross-entry & mobile parity, `0` Classic/V2 remnants.

## 4. Standard Finding Card Output

Every Carbon / UX audit finding MUST use this compact format:

```text
[Bağlam: Masa Başı | İnşa] · [Lens: L1–L5] · [Durum: Normal | Empty | Loading | Error | Extreme | Partial | Scope] · [Görünüm/Tema: 1440 | 1280-3Col | 1366 | 768 | 375 · slate | obsidian | midnight] · [Önem: P0 | P1 | P2]
- Gözlem: <concrete visual / flow defect>
- Kök İlke: <violated universal invariant>
- Ray A'ya Taşınabilir mi?: <Yes (prob/<=90s budget/0% flake) | No (human UX criterion)>
```
