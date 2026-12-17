# Native module

Read this before touching Kotlin, the Expo module, icons, native views, or anything that requires a rebuild. `AGENTS.md` is the contract; this doc is the detail.

All Android-specific capability lives in `modules/numa-space/`. Do not add a second native module, and do not add a third-party native library without discussing it first.

- **Kotlin** lives in `modules/numa-space/android/src/main/java/com/numaspace/launcher/module/`.
- **TypeScript interface** lives in `modules/numa-space/src/`. Every public function must be declared in `WorkspaceLauncherModule.ts` and typed in `WorkspaceLauncher.types.ts`.
- **Web stub is mandatory.** `WorkspaceLauncherModule.web.ts` must implement every function with a safe no-op (`[]`, `{}`, `false`). Without it, web builds and typecheck break.
- **Native views** use the same pattern: a Kotlin `ExpoView`, a TS wrapper with `requireNativeView`, a `.web.tsx` stub, and a `View(...)` registration in the module definition. `WorkspaceClockView` is the example.
- The installed-app scan unions `LauncherApps.getActivityList` with the `PackageManager` launcher-intent query, skips empty or failed results instead of caching them, and clears a failed in-flight job so the next request retries. `AppsProvider` persists the last non-empty result and shows it immediately after a process restart.
- Stack routes render directly; never gate touch delivery on draw or frame state. After each route change, `useRouteRefresh` calls the native `refreshWindow` helper to invalidate the window decor view across two frames. This is a fail-open visual refresh for the Android stack's stale-frame case, not a touch guard.
- Sync vs async: use `Function` only for instant, non-blocking reads (`getLauncherStatus`). Anything that touches `PackageManager`, the filesystem, or another app's icon must be `AsyncFunction`.
- A sync `Function` blocks the JS thread. Never call several in a row for one screen — expose a single call returning a record (`getLauncherStatus`) instead, and read it after the first frame rather than in a `useState` initializer, so it cannot delay a navigation transition.
- Never return icon bitmaps or base64 over the bridge. Icons are written as PNG files to `cacheDir/app-icons-v2/` and returned as `file://` URIs. Preserve this — it is what keeps the launcher's cold start fast. The `v2` suffix exists because the first greyscale renderer cached coloured icons under the greyscale key; do not reuse the old directory.
- Native code changes require a rebuild and are **not** picked up by Fast Refresh. Note this in your final message rather than attempting a build.
- Do not edit `android/` by hand. It is generated and gitignored. All native configuration changes go through `plugins/withLauncher.js` or `app.config.ts`.
- The launcher keeps the Android status bar hidden at three layers: the `expo-status-bar` plugin sets it hidden before JS starts, `<StatusBar hidden />` holds the React state, and the native module re-hides it on foreground, Home intent, and window-focus changes. The native guard exists because JS does not re-run on those events; do not remove it.
- The bottom system navigation bar must match the app surface: `plugins/withLauncher.js` sets `android:enforceNavigationBarContrast` false in `AppTheme`, and the native module clears the runtime contrast flag and syncs `isAppearanceLightNavigationBars` on foreground/focus and theme changes. Do not re-enable the contrast scrim or rely on the default nav bar color.

## Expo Go demo data

Expo Go demo data exists so UI and flow work can be previewed without a native build. It is injected in exactly two places: `src/features/apps/launcher.ts` (falls back to `src/features/apps/demo-module.ts`) and `src/features/workspaces/repository.ts` (seeds `DEMO_WORKSPACES` / `DEMO_HOME_APPS` whenever Expo Go storage holds nothing yet — virgin keys or parsed-empty arrays, so a pre-demo launch cannot block seeding forever; deleting everything in the preview reseeds on next launch, which is accepted). It is gated in `src/constants/demo.ts` by `__DEV__ && (isRunningInExpoGo() || StoreClient) && WorkspaceLauncherModule == null`, so it is unreachable in a dev client and in any release. Never move it into the Kotlin module or the web stub, and never gate it on an `EXPO_PUBLIC_*` variable.
