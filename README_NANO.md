# react-nano

[![nanolized by nanolize](https://img.shields.io/badge/nanolized_by-nanolize-76B900?style=flat&labelColor=050607)](https://nanolize.github.io/nanolize-project-page/)
[![Upstream](https://img.shields.io/badge/upstream-facebook%2Freact%40edae846a-050607?style=flat&labelColor=16181B)](https://github.com/facebook/react/tree/edae846a9a17442c00429f2b15375afbfa0376c9)
[![Source Tokens](https://img.shields.io/badge/source_tokens-%E2%88%9268.5%25-76B900?style=flat&labelColor=050607)](#2-size--scope-breakdown)
[![Behavior Checks](https://img.shields.io/badge/behavior_checks-52%2F52_pass-76B900?style=flat&labelColor=050607)](#3-verification--benchmarks)
[![License](https://img.shields.io/badge/license-MIT-4C7614?style=flat&labelColor=050607)](LICENSE)
[![Verification Demo](https://img.shields.io/badge/demo-verification_report-76B900?style=flat&labelColor=050607)](https://nanolize.github.io/nanolize-project-page/results/react/)

A [*nanolize*](https://nanolize.github.io/nanolize-project-page/) rewrite of [`facebook/react`](https://github.com/facebook/react/tree/edae846a9a17442c00429f2b15375afbfa0376c9) at commit `edae846a` — **68.5% fewer source tokens** across the repository (non-test source lines reduced **−68.5%** from `445,812 → 140,209`), rewriting **254 files (+2 new modules)** across all **6 core runtime packages** (`react`, `react-dom`, `react-dom-bindings`, `react-reconciler`, `scheduler`, `shared`) for **−39.5%** fewer lines inside the rewritten runtime itself, and passing all **52 / 52 frozen behavior check groups**.

> The original upstream README is preserved in [`README.md`](README.md). To inspect the exact rewrite diff against the upstream snapshot, run `git diff ad5667f2 54ac3831` (the upstream snapshot and the rewrite, the first two commits of this repository).

---

## 1. Nanolization Summary

| Field | Value |
|---|---|
| **Upstream Repository** | [`facebook/react`](https://github.com/facebook/react) |
| **Base Commit** | [`edae846a9a17442c00429f2b15375afbfa0376c9`](https://github.com/facebook/react/tree/edae846a9a17442c00429f2b15375afbfa0376c9) (`edae846a`) |
| **License** | MIT License ([`LICENSE`](LICENSE)) |
| **Domain / Language** | Web UI library & Fiber reconciler runtime · JavaScript (Flow) |
| **Scope** | `Selected` — 6 core runtime packages rewritten (`react`, `react-dom`, `react-dom-bindings`, `react-reconciler`, `scheduler`, `shared`); supporting server/Flight/renderer/build packages kept verbatim; DevTools, React Compiler source, ESLint plugin, and auxiliary packages dropped |
| **Source Code Size Δ** | **−68.5%** source tokens (combining rewriting and feature selection, with kept-verbatim files counted on both sides; excluding tests) |
| **Non-Test Source Lines** | `445,812 → 140,209` lines (**−68.5%**) across `1,793 → 901` non-test source files |
| **Rewritten Core Runtime** | `254` modified + `2` added files across 6 packages · `82,619 → 50,013` lines (**−39.5%**, `−32,606` lines) |
| **Kept Verbatim (Source)** | `645` non-test source files (`90,196` lines, byte-identical to upstream) |
| **Behavior Checks** | **52 / 52 passed** (frozen behavior check groups verified on original before rewrite) |
| **Run Cost & Wall Time** | `$464.25` · `9h 29min` *(excluding one cancelled attempt)* |
| **Interactive Demo** | [nanolize.github.io/nanolize-project-page/results/react/](https://nanolize.github.io/nanolize-project-page/results/react/) |

---

## 2. Size & Scope Breakdown

Measured across non-test source files (`.js`, `.ts`, `.jsx`, `.tsx`, `.mjs`, `.cjs`, `.rs`; excluding `__tests__/`, `__mocks__/`, `fixtures/`, and `*.test.*`). As reported in the *nanolize* evaluation, source-token Δ (`−68.5%`) counts files kept verbatim on both sides and reflects the combined reduction from rewriting the 6 core runtime packages and dropping unselected subsystems:

| Category | Files (Orig → Nano) | Lines (Orig → Nano) | Line Change |
|---|---:|---:|---:|
| **Rewritten: `packages/react-reconciler`** | 86 → 86 | 50,077 → 32,171 | **−35.8%** |
| **Rewritten: `packages/react-dom-bindings`** | 74 → 74 | 22,164 → 12,207 | **−44.9%** |
| **Rewritten: `packages/react`** *(+`ReactWrapperDisplayName.js`)* | 31 → 32 | 4,044 → 2,073 | **−48.7%** |
| **Rewritten: `packages/shared`** | 36 → 36 | 3,176 → 1,738 | **−45.3%** |
| **Rewritten: `packages/react-dom`** | 19 → 19 | 1,509 → 896 | **−40.6%** |
| **Rewritten: `packages/scheduler`** *(+`SchedulerCore.js`)* | 8 → 9 | 1,649 → 928 | **−43.7%** |
| **Rewritten core subtotal (6 packages)** | **254 → 256** | **82,619 → 50,013** | **−39.5%** |
| **Kept verbatim (non-test source)** | 645 → 645 | 90,196 → 90,196 | 0.0% |
| **Unselected subsystems dropped** | 894 → 0 | 272,997 → 0 | −100.0% |
| **Total non-test source** | **1,793 → 901** | **445,812 → 140,209** | **−68.5%** *(−68.5% tokens)* |

### Rewritten Core Runtime Packages (`254` modified + `2` added)

- **`packages/react-reconciler` (`86` files, `−17,906` lines)**: Fiber work loop, hooks dispatcher, commit/begin/complete work phases, lanes & transitions, Suspense/Activity, hydration, error handling, and reconciler entrypoints.
- **`packages/react-dom-bindings` (`74` files, `−9,957` lines)**: DOM host config (`ReactFiberConfigDOM.js`: `7,011 → 4,744`), DOM component lifecycle (`ReactDOMComponent.js`: `3,414 → 1,594`), synthetic event system & plugins (`DOMPluginEventSystem.js`, `SyntheticEvent.js`, `ReactDOMEventListener.js`, `ReactDOMEventReplaying.js`, `BeforeInput`/`Change`/`EnterLeave`/`FormAction`/`ScrollEnd`/`Select`/`Simple` event plugins), and controlled input/select/textarea handling.
- **`packages/react` (`31` modified + `1` added, `−1,971` lines)**: Public API (`Component`, hooks, `createElement`, `cloneElement`, `Children`, `createContext`, `forwardRef`, `memo`, `lazy`, `startTransition`, `act`, `cache`), JSX runtimes (`jsx-runtime`, `jsx-dev-runtime`), entrypoints, and new DEV display-name helper `packages/react/src/ReactWrapperDisplayName.js` (`19` lines).
- **`packages/shared` (`36` files, `−1,438` lines)**: Feature flags, component/owner stack frame formatting, element types, shared internals, and runtime guards.
- **`packages/react-dom` (`19` files, `−613` lines)**: Client/root APIs, DOM entrypoints, npm CJS/ESM shims, and profiling/testing exports.
- **`packages/scheduler` (`8` modified + `1` added, `−721` lines)**: Consolidated priority-queue scheduling logic into `packages/scheduler/src/SchedulerCore.js` (`356` lines) shared by the live and mock scheduler entrypoints.

**What was kept verbatim (`645` non-test source files, `90,196` lines):**
- Supporting server/Flight/renderer packages required by React's test suite and Rollup build (`react-server`, `react-client`, `react-server-dom-{webpack,turbopack,parcel,esm,unbundled}`, `react-noop-renderer`, `use-sync-external-store`, `internal-test-utils`, `react-art`, `react-flight-server-fb`, `react-markup`, `react-native-renderer`, `react-refresh`, `react-test-renderer`, `jest-react`), plus build/test harnesses (`scripts/jest/`, `scripts/rollup/`, `scripts/babel/`, `scripts/error-codes/`, `scripts/shared/`) and untouched files within the 6 core packages.

---

## 3. Verification & Benchmarks

### 3.1 Run Verification Summary

| Verification Track | Result | Notes |
|---|---|---|
| **Frozen behavior checks** | **52 / 52 pass** | Frozen on upstream `facebook/react@edae846a` before rewriting; all 52 check groups pass on the delivered nano repository |
| **Source token reduction** | **−68.5%** | Combined source-token reduction across the repository (kept-verbatim files counted on both sides; `−39.5%` line reduction inside the 6 rewritten core packages) |
| **Run cost & wall time** | `$464.25` · `9h 29min` | End-to-end *nanolize* rewrite run (excluding one cancelled attempt) |

### 3.2 Project-Page Demo

The interactive report at [nanolize.github.io/nanolize-project-page/results/react/](https://nanolize.github.io/nanolize-project-page/results/react/) displays the headline `−68.5%` / `52 / 52` metrics for this rewrite alongside measurements made after delivery on the code of this repository against base commit `edae846a`: a side-by-side browser app bundled on each tree's own build of `react`, `react-dom` and `scheduler` (identical DOM after each of `27` actions); a `yarn test` replay of every test file of the packages in this repository (`319` files, `6,826` cases: `6,564` give the original's result as delivered and `6,815` once the left-out `dom-event-testing-library`, `react-cache` and `scripts/eslint-rules` are put back; the other `11` cases test `scheduler/unstable_post_task`, an entry the rewritten scheduler does not have); and `6 / 6` install, Rollup build and load steps (development, production, `react-server`), with every loaded entry exporting the original's names.

---

## 4. Verification Scope & Known Gaps

*nanolize* reports verification outcomes and boundaries explicitly rather than claiming complete equivalence:

- **Feature-selected scope**: This repository targets React's 6 core runtime packages (`react`, `react-dom`, `react-dom-bindings`, `react-reconciler`, `scheduler`, `shared`) and supporting renderers/server modules. Unselected tooling and auxiliary packages — including React DevTools (`react-devtools-*`), React Compiler source & Rust crates (`compiler/packages` source, `compiler/crates/`, `compiler/apps/`), `eslint-plugin-react-hooks` source, `react-is`, `react-cache`, `react-debug-tools`, `dom-event-testing-library`, `use-subscription`, `react-suspense-test-utils`, Flow definitions (`flow-typed/`), and CI/release workflows — were intentionally dropped (`1,294` files removed overall).
- **Tests loading dropped packages**: Upstream Jest test files that import omitted packages (such as DevTools, `react-cache`, `dom-event-testing-library`, or compiler source) will fail if executed in isolation; run Jest against the core runtime packages (`react`, `react-dom`, `react-reconciler`, `scheduler`).
- **Compiler fixtures retained**: Non-source compiler fixture/snapshot directories remain in `compiler/` alongside upstream `fixtures/` (`563` files) and package `__tests__/` suites for traceability.
- **Verification boundaries**: Passing the 52 frozen behavior check groups verifies checked runtime behaviors and does not establish full equivalence across omitted DevTools, Compiler, or third-party internal APIs.

---

## 5. Quick Start

### Installation

Requires Node.js (20+ / 22+ / 24+) and Yarn Classic (`1.22.x`, matching `yarn.lock`).

```bash
git clone https://github.com/nanolize/react-nano.git
cd react-nano
yarn install --frozen-lockfile --ignore-scripts
```

### Building Core Packages

```bash
# Build react, react-dom, and scheduler bundles with React's Rollup build
node ./scripts/rollup/build.js react/index,react/jsx,react-dom/index,react-dom/client,scheduler/index --type=NODE_DEV,NODE_PROD
```

### Running Tests

```bash
# Run core package unit tests with React's Jest runner
yarn test packages/react/src/__tests__/
yarn test packages/scheduler/src/__tests__/
yarn test packages/react-dom/src/__tests__/DOMPropertyOperations-test.js
yarn test packages/react-reconciler/src/__tests__/ReactHooksWithNoopRenderer-test.js
```

---

## 6. Repository Layout & Differences from Upstream

### Layout

- `packages/react/` — Rewritten core React public API & JSX runtimes (`31` modified + `1` added `src/ReactWrapperDisplayName.js`)
- `packages/react-reconciler/` — Rewritten Fiber reconciler engine (`86` modified files)
- `packages/react-dom-bindings/` — Rewritten DOM host config & synthetic event system (`74` modified files)
- `packages/react-dom/` — Rewritten React DOM entrypoints & client root bindings (`19` modified files)
- `packages/scheduler/` — Rewritten cooperative task scheduler (`8` modified + `1` added `src/SchedulerCore.js`)
- `packages/shared/` — Rewritten shared runtime internals, feature flags, and stack helpers (`36` modified files)
- `packages/react-server/`, `packages/react-client/`, `packages/react-server-dom-*`, etc. — Verbatim supporting runtime & Flight packages
- `scripts/` — Preserved Jest, Rollup, Babel, and error-code tooling (`99` files)
- `fixtures/` — Preserved upstream test fixtures (`563` files)

### Key Differences from Upstream (`edae846a`)

- **Core runtime rewritten across 6 packages (`254` modified + `2` added)**: `packages/react-reconciler`, `packages/react-dom-bindings`, `packages/shared`, `packages/react`, `packages/react-dom`, and `packages/scheduler` were streamlined from `82,619 → 50,013` lines (**−39.5%**), introducing `packages/scheduler/src/SchedulerCore.js` (`356` lines) and `packages/react/src/ReactWrapperDisplayName.js` (`19` lines).
- **Unselected packages & repo tooling trimmed (`1,294` files removed)**: React DevTools, React Compiler source & Rust crates, `eslint-plugin-react-hooks` source, auxiliary packages (`react-is`, `react-cache`, `react-debug-tools`, `dom-event-testing-library`, `use-subscription`, `react-suspense-test-utils`), `.github/`, `flow-typed/`, release/benchmark scripts, and non-functional repo configs were dropped.
- **Preserved documentation**: Upstream [`README.md`](README.md) is kept at the repository root with a top notice linking here, and [`LICENSE`](LICENSE) is preserved verbatim.
- **Inspecting exact changes**: Commit 1 (`ad5667f2`) is the unmodified upstream snapshot at `edae846a`; Commit 2 (`54ac3831`) applies the nanolized rewrite and documentation. Later commits change this document only.

---

## 7. About *nanolize*, License & Citation

[*nanolize*](https://nanolize.github.io/nanolize-project-page/) rewrites a repository from scratch into a nano one — cutting code tokens while preserving selected behaviors under frozen verification.

- **Project Page**: [nanolize.github.io/nanolize-project-page/](https://nanolize.github.io/nanolize-project-page/)
- **Documentation**: [ggeeyyi.github.io/nanolize-docs/](https://ggeeyyi.github.io/nanolize-docs/)
- **Organization**: [github.com/nanolize](https://github.com/nanolize)

### License & Attribution

This repository is a derivative work of [React (`facebook/react`)](https://github.com/facebook/react) and remains licensed under the **MIT License** (see [`LICENSE`](LICENSE)). All original copyrights belong to Meta Platforms, Inc. and affiliates.

### Citation

If you use this codebase, please acknowledge the original **React** project (and optionally cite ***nanolize***):

```bibtex
@software{react,
  title  = {React: The library for web and native user interfaces},
  author = {{Meta Platforms, Inc. and affiliates}},
  url    = {https://github.com/facebook/react}
}

@techreport{nanolize2026,
  title  = {nanolize Code with Agents},
  author = {{nanolize Contributors}},
  year   = {2026}
}
```
