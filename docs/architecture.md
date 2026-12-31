# Architecture

Read this before adding files, changing layering, persistence, routing, or dependencies. `AGENTS.md` is the contract; this doc is the detail.

## Directory structure

The layout is fixed. Do not invent top-level directories. Do not move files between layers without updating this doc.

```
app.config.ts                 Expo config (dynamic). NOT app.json — it was deleted deliberately.
                              Production by default; APP_VARIANT=dev builds the side-by-side
                              Numa Space Dev app (com.numaspace.launcher.dev, slug numa-space-dev).
plugins/withLauncher.js       Config plugin: <queries>, HOME intent, launcher attributes, permission stripping.
modules/numa-space/           Local Expo Module (Kotlin). The only place native code lives.
src/
  app/                        expo-router routes ONLY. Screens are thin — no native calls, no business logic.
  features/
    apps/                     Installed-app index: native module wrapper, context provider, demo native-module stand-in.
    workspaces/               Domain: types, persistence repository, hooks.
    challenge/                Generated arithmetic gate and its gate/modal UI.
    updates/                  Update checks, version resolution, bundled release notes.
    demo/                     Expo Go-only fixtures and gating; unreachable in release builds.
  components/                 Shared, reusable UI. Only constants and hooks. No screen-specific components.
  constants/                  Static tokens, icons, sort, launcher item keys, and release-note types/generated data.
  hooks/                      Cross-cutting hooks (theme, color scheme, keyboard, gestures, app icon store).
assets/                       Images, monochrome workspace icons, bundled Open Sans fonts. Referenced via @/assets/*.
docs/                         Harness knowledge base. Linked from AGENTS.md.
__tests__/                    Jest tests mirroring src/; never shipped in the app bundle.
```

## Where does a new file go?

| Kind of code                   | Location                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------- |
| A new screen                   | `src/app/<route>.tsx` (must be a route; see Routing)                         |
| Reusable UI used by 2+ screens | `src/components/<name>.tsx`                                                  |
| UI used by exactly one screen  | Keep it local to that screen's file, or `src/features/<feature>/components/` |
| Business logic / data access   | `src/features/<feature>/`                                                    |
| Domain types                   | `src/features/<feature>/types.ts`                                            |
| Native Android code            | `modules/numa-space/android/`                                                |
| Manifest/native config changes | `plugins/withLauncher.js`                                                    |
| Unit tests                     | `__tests__/` mirroring `src/` (`__tests__/<area>/<name>.test.ts(x)`)         |

## Tests

- Unit tests live in the root `__tests__/` directory and mirror the `src/` layout. Jest configures `roots: ['<rootDir>/__tests__']`, so tests placed anywhere else are not discovered.
- Import the code under test through `@/` or `@modules/` aliases; keep test files out of `src/`, `modules/`, and `plugins/`.
- Name actual tests `*.test.ts` / `*.test.tsx`. Shared helpers or fixtures, if needed, go under `__tests__/helpers/` without the test suffix.
- Tests run with `pnpm test` (`pnpm exec jest --ci` in CI) using `jest-expo` and `@testing-library/react-native`. Native Kotlin behavior is not covered by Jest; verify it with a rebuild and device check.

## Layering and dependency direction

Dependencies flow **one way only**:

```
src/app/  →  src/features/**  →  modules/numa-space
   ↓              ↓
src/components/  src/constants, src/hooks
```

- `src/app/**` may import from `features`, `components`, `constants`, `hooks`.
- `src/features/**` may import from `constants`, `hooks`, and the native module. **Never** from `src/app/`.
- `src/components/**` may import from `constants` and `hooks`. **Never** from `features` or `src/app/`.
  A shared component receives data through props; it does not reach into a feature's state.
- `src/constants/**` and `src/hooks/**` import from neither.

Never import a route file from anywhere. Routes are entry points, not modules.

## State and persistence

- **Persistence** is `expo-sqlite/kv-store`, accessed only through `src/features/workspaces/repository.ts`. No other file may import the store directly.
- Storage keys are namespaced and versioned: `mw.<entity>.v1`. Bump the suffix on a breaking shape change.
- Prefer the **synchronous** getters (`getItemSync`) for anything needed to paint the first frame. A launcher must never show an empty grid while awaiting storage.
- **Workspace app identity is the package name**, never a `ComponentName`. A workspace must survive an app update that moves its launcher activity. Resolve the activity at launch time.
- Home and workspace item lists hold launcher item keys: a plain package name for an app, or `shortcut:<packageName>:<shortcutId>` for a pinned app shortcut. Shortcut label snapshots live in `mw.shortcutItems.v1` and are pruned when no list references them. Shortcut identity is the package name plus the platform shortcut id, never a `ComponentName`.
- UI state is local React state plus context with `useReducer`. **Do not add a state management library** (Redux, Zustand, Jotai, MobX). The state is a small JSON blob; context is sufficient. `WorkspaceProvider` exposes focused contexts/hooks — stable actions, settings, home data, workspace folders, shortcut metadata, and bootstrap (`onboarded`/`hasContent`) — so screens and providers subscribe only to the slices they need instead of re-rendering on every workspace change.
- Keep derived state derived. Do not store what can be computed (e.g. folder counts or filtered lists).
- `Settings` carries a `version` migration. When a default changes, bump `SETTINGS_VERSION` in `repository.ts` so existing installs adopt it once; otherwise a persisted old default is indistinguishable from a deliberate user choice. `readSettings()` returns both the settings and `needsInitialWrite` from the single version read; the provider's initial migration write touches only the settings slice, while later writes persist only changed slices.
- Home apps (`mw.homeApps.v1`, sort `mw.homeSort.v1`) and workspace folders (`mw.workspaces.v1`, grid sort `mw.homeWorkspaceSort.v1`) are stored separately; each workspace carries a monochrome `WorkspaceIconId` defaulting to `folder` and a `SortOrder` defaulting to `custom` (dragging an item switches back to `custom`). Reordering merges the visible order into the persisted array so keys hidden by temporary unavailability keep their slots, and shortcut pruning stays scoped to intentional removals; workspace reorders reject duplicate IDs.
- The last successful installed-app scan is cached under `mw.installedApps.v1` in `repository.ts`. Each entry may carry an optional `applicationCategory` mapped from Android's `ApplicationInfo.category` on API 26+; legacy snapshots without it remain valid, and refreshed scans replace them when only the category changed. `AppsProvider` reads the snapshot synchronously for the first frame and writes only non-empty results; an empty or failed scan must never clear the snapshot or hide the user's apps. Overlapping scans use a monotonic request generation so older results cannot overwrite newer ones, and backgrounded full refreshes remain distinct from partial package invalidations.
- First-run completion lives under `mw.setup.v1`. An explicit boolean wins; if the key is absent, any saved Home or workspace layout key marks setup complete so upgrades do not replay onboarding, while a virgin install reads incomplete. The provider exposes `setupComplete` through bootstrap. `completeManualSetup` changes only that flag; `applySetup` validates a complete layout snapshot (unique keys and workspace IDs, trimmed non-empty names, valid icons and sorts) and replaces Home, workspaces, sort orders, shortcut metadata, and setup state in one reducer transition. Persistence stays in the provider effect and writes only changed slices.
- Expo Go uses `mw.demoInitialized.v1` to distinguish a first demo run from an intentionally cleared preview. Default fixtures seed only before the marker exists; the provider writes the initial layout and marker after the first frame. Demo clear/reset actions guard on `isDemoMode`, use the same atomic layout replacement, and no-op outside Expo Go.
- The first-run and preview screens live under `src/features/workspaces/`; `/starter` is a thin route with a setup-complete redirect. The searchable installed-app checklist is a controlled `src/components/installed-app-list.tsx` shared by `/picker` and starter editors, keeping selection and persistence with each owning screen and honoring the component layering rule.

## Routing

- Every file in `src/app/` is a route. `_layout.tsx` defines a navigator.
- The root navigator uses Expo Router's JS stack with `detachInactiveScreens={false}` and `animation: 'none'`. On Android, native-stack fragment replacement blanks the outgoing route for a frame on replace and pop because its React content unmounts before the next screen attaches. The JS stack keeps the route swap atomic without adding motion.
- Route files contain **no** business logic and **no** direct native module calls. They compose components and call hooks from `src/features/`.
- This is a launcher, not a multi-tab app. **Do not add `NativeTabs`, a tab bar, a drawer, or an app drawer.** The Home screen is a single surface by design.
- Navigation import: `Link`, `router`, `useLocalSearchParams` from `expo-router`.
- `typedRoutes` is enabled — run `pnpm exec tsc --noEmit` after adding or renaming a route, because route types are generated.

## Dependencies

- Install Expo-ecosystem packages with `pnpm exec expo install`.
- **Do not add a dependency** for something the platform or an existing dependency already does. Before adding one, state in your final message what it replaces and why the built-in option was insufficient.
- Current deliberate choices: `expo-sqlite` (persistence), `expo-image` (icon rendering), `expo-router` (navigation), `expo-updates` (self-hosted OTA), `expo-dev-client` (debug development builds for cloud-emulator and Metro testing; see `docs/testing.md`), `expo-application` (installed version), `expo-linking` (release page), `expo-font` (embeds and loads the bundled Open Sans files without a remote font service), and the SDK-matched `react-native-reanimated` (4.7.1), `react-native-gesture-handler` (3.3.0), and `react-native-worklets` (0.13.0) for the Home and workspace folder arrange drag. There is no state library, no icon pack, no UI kit.
- Keep `react-native-reanimated`, `react-native-gesture-handler`, and `react-native-worklets` pinned to the versions `pnpm exec expo install` resolves for the installed Expo SDK, so Expo Go and the native APK run the same native copies.
- If you remove the last usage of a dependency, remove it from `package.json` in the same change.
