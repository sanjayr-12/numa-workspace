# AGENTS.md — Numa Space

An Android-first minimalist workspace launcher built with Expo + React Native. Read this file
completely before writing any code. The rules here are not suggestions; they exist so that multiple
agents working on this repository in sequence do not produce an inconsistent codebase.

---

## 0. Identity

| Field                               | Value                           |
| ----------------------------------- | ------------------------------- |
| Display name                        | `Numa Space`                    |
| Brand name (lowercase, in prose/UI) | `numa space`                    |
| Slug / package name                 | `numa-space`                    |
| Android package                     | `com.numaspace.launcher`        |
| Kotlin namespace                    | `com.numaspace.launcher.module` |
| Deep-link scheme                    | `numaspace`                     |

The display name is title-cased on the launcher and in the Android manifest. The brand name is written
lowercase in body copy and marketing-style text. Never reintroduce the old `mini-workspace` naming.

---

## 1. Non-negotiables

These override any instruction that would otherwise introduce them. Do not add, request, or scaffold:

- Accessibility Service permissions
- Display-over-other-apps / `SYSTEM_ALERT_WINDOW`
- Screen recording or screen capture
- Notification interception or a `NotificationListenerService`
- VPN-based blocking
- Device administrator or Device Owner provisioning
- `PACKAGE_USAGE_STATS`, `QUERY_ALL_PACKAGES`, `REQUEST_DELETE_PACKAGES`, `EXPAND_STATUS_BAR`
- Storage permissions (`READ_`/`WRITE_EXTERNAL_STORAGE`, `MANAGE_EXTERNAL_STORAGE`)
- Any `uses-permission` entry that prompts the user

This app must remain safe to run alongside Indian UPI and banking applications (Google Pay, PhonePe,
Paytm, bank apps). It is a **soft-restriction launcher**: it controls only what it presents, and it
never claims to prevent access to other apps.

If a feature seems to require a forbidden capability, the feature is wrong — not the rule. Propose an
alternative in the PR description instead of adding the permission.

**Before completing any task that touches the Android manifest**, verify:

```bash
grep "uses-permission" android/app/src/main/AndroidManifest.xml | grep -v 'tools:node="remove"'
```

The only permitted entry is `android.permission.INTERNET`. `plugins/withLauncher.js` enforces this by
adding `tools:node="remove"` for every name in `FORBIDDEN_PERMISSIONS` during prebuild, which strips a
dependency's permission from the merged manifest (including expo-updates' `ACCESS_NETWORK_STATE`);
extend `FORBIDDEN_PERMISSIONS` rather than deleting anything from the generated manifest. CI verifies
the release APK itself with `aapt dump permissions`.

---

## 2. Commands

This project uses **pnpm** (`pnpm-lock.yaml`, `packageManager` pinned in `package.json`). Do not run
`npm install` or `yarn add` — they will create a second lockfile and break CI.

```bash
pnpm install                 # install from the lockfile
pnpm exec expo install <pkg>   # ALWAYS use this, never `pnpm add` for Expo packages —
                               # it resolves the SDK-compatible version
pnpm exec expo start           # dev server
pnpm exec tsc --noEmit         # typecheck
pnpm exec expo lint            # lint
pnpm dlx expo-doctor            # dependency/config diagnostics (not a local binary)
pnpm exec expo install --fix   # fix incompatible versions
pnpm exec expo config --type public  # inspect the resolved app config
pnpm exec expo prebuild -p android --clean --no-install  # regenerate android/ from config plugins
pnpm exec prettier --write .   # format
pnpm exec prettier --check .   # verify formatting
```

### Pre-commit hook

Husky runs on every commit (`.husky/pre-commit`): `lint-staged` formats and auto-fixes the staged
files, then `tsc --noEmit` typechecks the whole project. Never add Gradle, `expo run:android`, or a
bundle export to the hook — they take far longer than a commit should.

### Do NOT run native builds

**Never run `expo run:android`, `gradlew`, or any Gradle task.** The developer's machine cannot
handle Gradle builds. Native compilation is the developer's job, on their own schedule.

What you may run: TypeScript typecheck, ESLint, `expo config`, `expo prebuild` (config generation only,
always with `--no-install`), and unit tests. If a change can only be validated by building, say so
explicitly in your final message and stop — do not attempt the build.

### Do NOT write to git

**Never run `git commit`, `git push`, `git tag`, `git reset`, `git rebase`, `git checkout --`, or any
other command that writes repository or remote state.** The developer commits and pushes. Read-only
inspection (`git status`, `git log`, `git diff`, `git show`) is fine.

When a change is ready, report what changed and supply a one-line, all-lowercase commit message for
the developer to use. Never stage or commit it yourself.

### Release management and CI/CD

Releases are tag-triggered. Ordinary pushes to `main` do not build or deploy anything.

- **Do not bump `package.json` `version` for individual fixes or features.** Add one
  `.release/<slug>.md` declaration with `bump: patch | minor | major` and an optional `type`
  (`feat`, `fix`, `perf`, `refactor`, `docs`, `chore`, `test`). The release script computes the
  next version from all accumulated declarations; the highest bump wins.
- Docs, tests, chores, and internal refactors with no user-visible behaviour do **not** get a
  declaration and do not contribute to a release.
- `pnpm release:status` is read-only. `pnpm release:prepare` bumps `package.json`, writes
  `CHANGELOG.md` and `release-notes/vX.Y.Z.md`, consumes the declarations, and prints the exact git
  commands. It never commits, tags, pushes, or publishes.
- The developer commits and pushes the release commit to `main`, then pushes the `vX.Y.Z` tag. The
  tag is the only deployment trigger. CI verifies the tag version matches `package.json`
  (`app.config.ts` derives Android `versionCode` from `package.json`).
- A tag with native changes builds the APK, publishes it to R2, and attaches it to a GitHub Release
  using `release-notes/vX.Y.Z.md` as the body. A JS-only tag on an existing runtime publishes a
  signed OTA only. `workflow_dispatch` remains an explicit forced `native`/`ota` rebuild path.
- OTA-only tags keep their notes in `CHANGELOG.md` and do not create an APK-less GitHub Release;
  `releases/latest` must keep pointing at a real APK for the in-app update banner.
- `release:prepare --tag` exists for an explicitly requested local tag. The agent must never run
  `git tag`, commit, or push on its own.

### OTA updates

The app uses `expo-updates` against the self-hosted Cloudflare Worker configured in
`app.config.ts` (`updates.url`). Do not switch to EAS Update or add an `expo.dev` project ID.

- `runtimeVersion` policy is `fingerprint`. Never hardcode a runtime version string. The CI
  `detect` job computes the fingerprint with `@expo/fingerprint`, and `build-native` fails if the
  fingerprint embedded by Gradle does not match.
- `certs/certificate.pem` is public and must be committed. `private-key.pem`, `ota-keys/`, and any
  other private key stay out of Git. The private key goes only in the `OTA_SIGNING_PRIVATE_KEY`
  GitHub secret.
- Keep `codeSigningMetadata` (`keyid: main`, `alg: rsa-v1_5-sha256`) aligned with
  `r2-ota-publish`'s `ota-signing-key-id`.
- The fingerprint does not hash certificate contents. Rotating the signing key requires shipping a
  new APK; do not replace the certificate and publish OTA to an existing runtime.
- Use the pinned `sanjayr-12/app-infra` actions from `.github/workflows/release-build.yml`; do not
  write a second upload or signing path.
- `build-native` and `build-ota` must not receive R2 or signing secrets; only `publish-native` and
  `publish-ota` do.
- A JS-only release tag on an existing native runtime publishes OTA only; it does not rebuild the
  APK. The OTA carries the new `package.json` version while the installed binary keeps its native
  version. Force an APK with `build_mode: native` when a release needs a new binary.

Commit messages are Conventional Commits. Ordinary feature/fix commits carry **no version number**.
The release commit is `chore(release): X.Y.Z`.

- A user-facing feature/fix adds a `.release/*.md` declaration and uses `feat:` / `fix:`.
- A change with no user-visible effect (docs/tests/chore/refactor) gets no declaration and no release.
- If the user explicitly asks to prepare a release, run `pnpm release:prepare`, report the resulting
  version and release notes, and print the commit/tag commands. Do not create the tag unless
  explicitly requested; never commit, push, or publish.

---

## 3. Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed.
Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections
   to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

This project is **Expo SDK 58 / React Native 0.88 / expo-router**. Confirm versions from `package.json`
rather than assuming.

---

## 4. Directory structure

The layout is fixed. Do not invent top-level directories. Do not move files between layers without
updating this document.

```
app.config.ts                 Expo config (dynamic). NOT app.json — it was deleted deliberately.
plugins/withLauncher.js       Config plugin: <queries>, HOME intent, launcher attributes, permission stripping.
modules/numa-space/   Local Expo Module (Kotlin). The only place native code lives.
src/
  app/                        expo-router routes ONLY. Screens are thin — no native calls, no business logic.
  features/
    apps/                     Installed-app index: native module wrapper, icon store, context provider.
    workspaces/               Domain: types, persistence repository, hooks.
    challenge/                Generated arithmetic gate for the all-apps drawer.
    now-playing/              Media playback watcher and the opt-in Home wave.
  components/                 Shared, reusable UI. No screen-specific components.
  constants/                  theme.ts (colors, spacing, fonts, metrics), sort.ts, ui-icons.ts, workspace-icons.ts.
  hooks/                      Cross-cutting hooks (theme, color scheme, keyboard, pagination, gestures).
assets/                       Images, monochrome workspace icons. Referenced via @/assets/*.
```

### Where does a new file go?

| Kind of code                   | Location                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------- |
| A new screen                   | `src/app/<route>.tsx` (must be a route; see §8)                              |
| Reusable UI used by 2+ screens | `src/components/<name>.tsx`                                                  |
| UI used by exactly one screen  | Keep it local to that screen's file, or `src/features/<feature>/components/` |
| Business logic / data access   | `src/features/<feature>/`                                                    |
| Domain types                   | `src/features/<feature>/types.ts`                                            |
| Native Android code            | `modules/numa-space/android/`                                                |
| Manifest/native config changes | `plugins/withLauncher.js`                                                    |

---

## 5. Layering and dependency direction

Dependencies flow **one way only**:

```
src/app/  →  src/features/**  →  modules/numa-space
   ↓              ↓
src/components/  src/constants, src/hooks
```

Enforced rules:

- `src/app/**` may import from `features`, `components`, `constants`, `hooks`.
- `src/features/**` may import from `constants`, `hooks`, and the native module. **Never** from `src/app/`.
- `src/components/**` may import from `constants` and `hooks`. **Never** from `features` or `src/app/`.
  A shared component receives data through props; it does not reach into a feature's state.
- `src/constants/**` and `src/hooks/**` import from neither.

Never import a route file from anywhere. Routes are entry points, not modules.

---

## 6. Native module rules

All Android-specific capability lives in `modules/numa-space/`. Do not add a second native
module, and do not add a third-party native library without discussing it first.

- **Kotlin** lives in `modules/numa-space/android/src/main/java/com/numaspace/launcher/module/`.
- **TypeScript interface** lives in `modules/numa-space/src/`. Every public function must be
  declared in `WorkspaceLauncherModule.ts` and typed in `WorkspaceLauncher.types.ts`.
- **Web stub is mandatory.** `WorkspaceLauncherModule.web.ts` must implement every function with a safe
  no-op (`[]`, `{}`, `false`). Without it, web builds and typecheck break.
- Sync vs async: use `Function` only for instant, non-blocking reads (`getLauncherStatus`). Anything
  that touches `PackageManager`, the filesystem, or another app's icon must be `AsyncFunction`.
- A sync `Function` blocks the JS thread. Never call several in a row for one screen — expose a single
  call returning a record (`getLauncherStatus`) instead, and read it after the first frame rather than
  in a `useState` initializer, so it cannot delay a navigation transition.
- Never return icon bitmaps or base64 over the bridge. Icons are written as PNG files to
  `cacheDir/app-icons-v2/` and returned as `file://` URIs. Preserve this — it is what keeps the
  launcher's cold start fast. The `v2` suffix exists because the first greyscale renderer cached
  coloured icons under the greyscale key; do not reuse the old directory.
- Native code changes require a rebuild and are **not** picked up by Fast Refresh. Note this in your
  final message rather than attempting a build.
- Do not edit `android/` by hand. It is generated and gitignored. All native configuration changes go
  through `plugins/withLauncher.js` or `app.config.ts`.
- **Expo Go demo data** exists so UI and flow work can be previewed without a native build. It is
  injected in exactly two places: `src/features/apps/launcher.ts` (falls back to
  `src/features/apps/demo-module.ts`) and `src/features/workspaces/repository.ts` (seeds
  `DEMO_WORKSPACES` / `DEMO_HOME_APPS` whenever Expo Go storage holds nothing yet — virgin keys or
  parsed-empty arrays, so a pre-demo launch cannot block seeding forever; deleting everything in the
  preview reseeds on next launch, which is accepted). It is gated in `src/constants/demo.ts` by
  `__DEV__ && (isRunningInExpoGo() || StoreClient) && WorkspaceLauncherModule == null`, so it is
  unreachable in a dev client and in any release. Never move it into the Kotlin module or the web
  stub, and never gate it on an `EXPO_PUBLIC_*` variable.

---

## 7. State and persistence

- **Persistence** is `expo-sqlite/kv-store`, accessed only through `src/features/workspaces/repository.ts`.
  No other file may import the store directly.
- Storage keys are namespaced and versioned: `mw.<entity>.v1`. Bump the suffix on a breaking shape change.
- Prefer the **synchronous** getters (`getItemSync`) for anything needed to paint the first frame.
  A launcher must never show an empty grid while awaiting storage.
- **Workspace app identity is the package name**, never a `ComponentName`. A workspace must survive an
  app update that moves its launcher activity. Resolve the activity at launch time.
- UI state is local React state plus context with `useReducer`. **Do not add a state management
  library** (Redux, Zustand, Jotai, MobX). The state is a small JSON blob; context is sufficient.
- Keep derived state derived. Do not store what can be computed (e.g. folder counts or filtered lists).
- `Settings` carries a `version` migration. When a default changes, bump `SETTINGS_VERSION` in
  `repository.ts` so existing installs adopt it once; otherwise a persisted old default is
  indistinguishable from a deliberate user choice.
- Home apps (`mw.homeApps.v1`, sort `mw.homeSort.v1`) and workspace folders (`mw.workspaces.v1`) are
  stored separately; each workspace carries a monochrome `WorkspaceIconId` defaulting to `folder`
  and a `SortOrder` defaulting to `custom` (dragging an item switches back to `custom`).

### Settings shape

| Field             | Default | Meaning                                                                                     |
| ----------------- | ------- | ------------------------------------------------------------------------------------------- |
| `showIcons`       | `false` | Off means apps render as names only and **no** icon is requested over the bridge.           |
| `greyscaleIcons`  | `true`  | Only meaningful when `showIcons` is on.                                                     |
| `disableFriction` | `false` | Off keeps the gate; turning it on requires the challenge and opens All Apps directly.       |
| `nowPlaying`      | `false` | Opt-in Home wave while media plays; off keeps the playback callback and animation inactive. |

Icons are opt-in. Do not make them the default, and do not fetch them for screens that only show
names — the picker is text-only for exactly this reason.

### Leaving the workspace

Settings must always offer a way out (`Change home screen` → `openHomeSettings`). A user who sets
this app as their launcher and wants to switch back has no other route, so this section must not be
removed or hidden behind a condition. The Kotlin side tries the Home picker, then Default apps, then
all of Settings.

---

## 7a. Home screen, workspace folders, and the all-apps gate

Home shows the user's created workspace folders as a monochrome grid (`2` columns for up to 4
workspaces, `3` columns above 4) alongside default Home apps listed normally underneath. Tapping a
workspace opens its dedicated folder screen (`/workspace/folder`) with a monochrome Back icon
button, native back support, and a `+` icon button to add apps. Editing/deleting workspaces lives in
`Options` (and via long-pressing a folder tile on Home).

Long-pressing a blank area of Home enters arrange mode: every workspace tile and home app row
shakes, and each can be dragged within its own section. Arrange mode is a dedicated absolute-positioned
view, not the normal grid/list: the dragged tile or row follows the pointer on the UI thread and the
others spring into their new slots. Workspaces reorder only inside the workspace grid; home apps
reorder only inside the app list, so the two surfaces never mix. The sort sheet's `Arrange home` row
is the accessible entry point. Tap `Done` or press Back to leave.

Home also shows one update banner when a newer version exists. A pending OTA offers `Restart`
(`Updates.reloadAsync`) so the launcher never needs a manual force-stop. A newer native release
offers `Download`, which opens that release's APK in the system browser; Android's installer asks
for the install. The app does not request the install-packages permission.

When **Music waves** is enabled in Settings, Home page 0 shows a quiet native wave strip above the
Phone/Camera footer while a media player is playing. It is off by default, hidden in arrange mode and
on All Apps, and stops when playback pauses or stops, the app backgrounds, or the setting is disabled.
It reads no audio samples and no media metadata.

Two deliberate paths leave the Home surface:

| Gesture                      | Result                                                                   |
| ---------------------------- | ------------------------------------------------------------------------ |
| Swipe up (on Home)           | `openSearch()` — opens default search / Google Search                    |
| Swipe left (to right screen) | `ChallengeGate` inline → unlocks All Apps inline; header links `Options` |
| Phone / Camera buttons       | `openDialer()` / `openCamera()` — always available, never gated          |

**The gate is the whole point of the app's friction model.** Reaching the full app list requires
answering a generated arithmetic question. The user can opt out in Settings (`disableFriction`), but
turning it on requires solving the same generated challenge in a modal; turning friction back on is
immediate. The default stays friction-on, and disabling it is an explicit user choice, not a
regression. Rules that must not regress:

- Workspace lists scroll **vertically** inside a **horizontal** pager. Keeping the axes
  independent is what stops the two gestures from fighting; do not make the pager vertical.
- Scrollable lists and views share the global themed scrollbar (`src/components/scrollbar.tsx` /
  `ThemedScrollView`) and incremental pagination (`usePagination`) where long lists appear.
- Questions are **generated, never hardcoded** (`src/features/challenge/challenge.ts`). A wrong
  answer issues a _new_ question rather than locking the user out — this is a speed bump, not a
  security control.
- To add a puzzle type, add a generator to `CHALLENGE_GENERATORS`. Do not add branching to the
  screen; it consumes `Challenge` only.
- The gate and the unlocked All Apps panel live inline on the gated pager screen (`index.tsx`) and
  re-lock whenever returning to Home, pressing Home, or backgrounding — never as a directly
  linkable `/all-apps` route. When `disableFriction` is on, the panel renders without the gate.
- `Options` (Add apps to Home, New workspace, Settings) stays reachable from the gated screen header
  without solving the puzzle so Settings and leaving the launcher are never gated.

The phone shortcut is exempt from every gate on purpose: emergency access must never require
solving a puzzle. `openDialer` opens the default phone app's main entry point (the same screen as the
system home phone icon) and falls back to `ACTION_DIAL`; it never places a call and needs no
`CALL_PHONE` permission. Do not "upgrade" it to `ACTION_CALL`.

---

## 8. Routing rules

- Every file in `src/app/` is a route. `_layout.tsx` defines a navigator.
- Route files contain **no** business logic and **no** direct native module calls. They compose components
  and call hooks from `src/features/`.
- This is a launcher, not a multi-tab app. **Do not add `NativeTabs`, a tab bar, a drawer, or an app
  drawer.** The Home screen is a single surface by design.
- Navigation import: `Link`, `router`, `useLocalSearchParams` from `expo-router`.
- `typedRoutes` is enabled — run `pnpm exec tsc --noEmit` after adding or renaming a route, because route types
  are generated.

---

## 9. UI and styling rules

The product is defined by restraint. Treat visual additions as regressions unless justified.

- **Motion budget: opacity only outside arrange mode.** No entrance animations, no staggered grids, no
  parallax. Press feedback is an opacity change. The exceptions are in Home arrange mode (one shared
  native-driven shake rotation, stopped while dragging, plus the drag and settle motion of the item
  being rearranged and the items springing to make room) and the opt-in now-playing wave: a native
  Canvas strip that animates only while a media player is playing, only on Home page 0, and only when
  **Music waves** is enabled. The wave stops when playback pauses or stops, the setting is off, All
  Apps is shown, arrange mode starts, or the app backgrounds. Do not extend motion to any other screen
  or state.
- **No** badges, notification dots, widgets, dock, search bar on the home screen, gamification, streaks,
  celebratory toasts, or decorative illustrations.
- Colors and spacing come from `src/constants/theme.ts` (`Colors`, `Spacing`). **Never hardcode a hex
  value or a pixel spacing in a component** — add a token instead.
- Use `ThemedView` / `ThemedText` and `useTheme()` so light and dark mode work without per-screen logic.
- **Every screen uses `<Screen>` and `<ScreenHeader>` from `src/components/screen.tsx`.** The status-bar
  inset is applied in exactly one place — never call `useSafeAreaInsets().top` in a screen, and never
  hand-roll a header. Per-screen header padding is what caused titles to collide with the phone's
  status bar. Bottom insets are still per-screen (scroll content or footer), because only the screen
  knows what sits at the bottom.
- Icons are rendered with `expo-image` (installed app icons from `file://` URIs, workspace folder
  icons from bundled monochrome PNG templates with `tintColor`). Do not add an icon-font dependency
  or colorful workspace icons.
- Every interactive element needs an `accessibilityLabel` and a minimum 44×44 touch target.
- Empty states are a single quiet line of text. Never a doodle.

---

## 10. Code conventions

- TypeScript strict mode is on. Never use `any`; use `unknown` and narrow. No non-null `!` assertions on
  values that can legitimately be absent.
- Named exports for components and functions. `export default` is reserved for expo-router route files
  and the native module.
- File names are `kebab-case.tsx` / `kebab-case.ts`. Native Kotlin files are `PascalCase.kt`.
  Types in `types.ts` are `PascalCase`.
- One component per file. Split a file once it exceeds roughly 150 lines or serves two distinct purposes.
- **Comments are the exception, not the default.** Write none unless the code genuinely cannot speak
  for itself. A comment is allowed only to record a _why_ that is invisible from the code: a platform
  constraint, an OS/OEM quirk, a measured performance trap, an ordering requirement, a workaround, or
  an invariant another developer could silently break.
- **Never write comments that narrate the code** — no "this function returns", "this renders the list",
  "loop over the apps", no section banners, no step-by-step narration of obvious control flow, and no
  JSDoc that repeats the signature. If the name and the body already say it, delete the comment.
- Documentation links and tutorial pointers do not belong in source comments.
- A comment that is stale or contradicts the code is worse than none: delete it, or fix it in the same
  change.
- No `console.log` in committed code. Use `console.warn`/`console.error` only for genuine faults.
- Handle the failure path for every native call: an app can be uninstalled, a launcher activity can
  disappear, a role request can be declined. Render an honest state rather than crashing.
- Prefer `runCatching` in Kotlin over try/catch blocks that swallow detail silently.

---

## 11. Dependencies

- Install Expo-ecosystem packages with `pnpm exec expo install`.
- **Do not add a dependency** for something the platform or an existing dependency already does. Before
  adding one, state in your final message what it replaces and why the built-in option was insufficient.
- Current deliberate choices: `expo-sqlite` (persistence), `expo-image` (icon rendering),
  `expo-router` (navigation), `expo-updates` (self-hosted OTA), `expo-application` (installed
  version), `expo-linking` (release page), and the SDK-matched `react-native-reanimated` (4.7.1),
  `react-native-gesture-handler` (3.3.0), and `react-native-worklets` (0.13.0) for the Home arrange
  drag. There is no state library, no icon pack, no UI kit.
- Keep `react-native-reanimated`, `react-native-gesture-handler`, and `react-native-worklets` pinned
  to the versions `pnpm exec expo install` resolves for the installed Expo SDK, so Expo Go and the
  native APK run the same native copies.
- The update banner checks `expo-updates` and the public GitHub release on launch, app foreground,
  and one hourly foreground-only timer. The timer is cleared on background and unmount; never run
  it in the background or more often than hourly. The APK action opens the GitHub APK asset in the
  system browser: the app intentionally has no `REQUEST_INSTALL_PACKAGES` permission, so Android's
  download manager and package installer own the download/install consent.
- If you remove the last usage of a dependency, remove it from `package.json` in the same change.

---

## 12. Definition of done

A task is only complete when all of the following hold:

1. `pnpm exec tsc --noEmit` passes with no errors.
2. `pnpm exec expo lint` passes with no errors.
3. `pnpm exec prettier --check .` passes.
4. No forbidden permission was introduced (§1). If `android/` exists, verify with the grep in §1.
5. Every new native function has: a Kotlin implementation, a TypeScript declaration, and a web stub.
6. Layering rules in §5 are respected — no upward or sideways imports.
7. No hardcoded colors or spacing outside `constants/theme.ts`.
8. OTA changes keep `runtimeVersion` on the `fingerprint` policy, `updates.url` pointed at the
   self-hosted Worker, and the public certificate committed with the matching `keyid`.
9. If native code or config plugins changed, your final message states that a rebuild is required.

Report what you changed and what you could not verify. Do not claim a native change works if you did not
build it.

---

## 13. Performance rules

This is a launcher. It runs as the user's home screen, so a dropped frame is felt constantly, and a
wasted wake-up costs battery on every charge cycle. These rules exist because each one was measurably
broken at least once.

**Persistence and state**

- The reducer in `workspace-provider.tsx` must stay **pure**. React invokes reducers more than once per
  dispatch (eagerly for bail-out, again in the render phase, twice in dev), so any I/O there multiplies.
  Persist in an effect, and only write the slices that changed.
- Dispatch actions must return the **same state object** when nothing changed, so React bails without a
  render, a write, or a context broadcast.
- Context `useMemo` deps are **slices**, never the whole state object. Depending on `state` guarantees
  the memo never hits, because the reducer replaces it on every action.
- Never do I/O in a `useState` initializer, a reducer, or a component body. Read after the first frame
  with `requestAnimationFrame`.

**Native**

- A sync `Function` is only for instant reads. Anything touching `PackageManager`, the filesystem, or a
  role is `AsyncFunction`.
- Never call several sync natives in a row for one screen. Expose one call returning a record
  (`getLauncherStatus`) and cache the result in JS so the UI can paint before the bridge answers.
- Bulk work (icon encode, package scan) runs on `appContext.backgroundCoroutineScope`. **Never** on
  `Queues.DEFAULT` — that is a single serial thread shared with launching, so bulk work there delays
  `startMainActivity`.
- Icons: `ICON_SIZE` stays 96, one bitmap per icon, no per-icon `mkdirs`, buffered output streams.
  Never return bitmaps or base64 over the bridge. Greyscale must be composited through a Canvas
  layer; `Drawable.draw()` ignores a Paint argument.

**Lists and components**

- Any `FlatList` with fixed-height rows needs `getItemLayout` and `removeClippedSubviews`. Use an exact
  `height`, not `minHeight`, or the layout cannot be predicted.
- `renderItem` is a `useCallback`. Inline arrows defeat cell identity for every visible row.
- `memo` shared leaf components that take primitives (`ScreenHeader`, `QuickAction`, `OptionRow`).
- Pass stable callbacks. An inline arrow to a memoized child makes the memo useless.
- A hook's subscribe function passed to `useSyncExternalStore` must have a stable identity, or React
  tears down and re-subscribes on every render.
- Do not mount a component that renders `null` when hidden. Gate it at the call site.

**Battery**

- Never add polling, `setInterval`, a repeating `setTimeout`, a foreground service, a wake lock, or a
  `UsageStats` listener. Package changes come from `LauncherApps.Callback`, which is a push. The
  update banner's single hourly foreground check is the only permitted exception; clear it on
  background/unmount and never run it more often than hourly.
- Playback is detected with `AudioManager.registerAudioPlaybackCallback` (API 26, no permission), a
  push callback. Register it only while **Music waves** is enabled and Home is visible; unregister on
  disable, background, and unmount. The wave's native frame loop runs only while media is playing. Do
  not poll `isMusicActive()` or add a media-session/notification listener.
- One-shot timers must be cleared on unmount, and must not arm when there is no work to wait for.
- `expo-image` icons use `cachePolicy="memory"`. The file already lives in `cacheDir`; a disk policy
  makes Glide keep a second copy of every icon.
- The Home arrange-mode shake is one shared Reanimated value loop on the UI thread, created only while
  editing and stopped/reset on exit or while dragging. Never create one loop per tile or row.
- Arrange mode keeps the tiles/rows absolute and shares one reorder state per section. The dragged item
  must follow the pointer on the UI thread and the others must spring, not jump through React state.
  Do not put the arrange list in a `FlatList`; clipping is what made the old drag disappear.
- The update banner checks on launch, app foreground, and one hourly foreground-only timer. The
  timer must be cleared on background/unmount and never run more often than hourly. This is the only
  permitted polling in the app.
