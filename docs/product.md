# Product behavior

Read this before changing Home, workspaces, settings, the all-apps gate, or the update banner. `AGENTS.md` is the contract; this doc is the detail.

## Home

Welcome introduces pinned apps and workspaces with a small example. **Continue** appears after a short fade, immediately with reduced motion or when returning from setup. Home shows swipe hints above Phone and Camera while the launcher is not the default.

**Continue** opens the layout and theme choices. **Starter workspaces** followed by **Review workspaces** groups installed launcher apps by their declared Android category into non-empty **Social**, **Work**, and **Entertainment** workspaces, each suggesting up to five alphabetical apps so users can add more later; Home apps stay empty, and unmatched apps remain in All apps. The next screen is an editable review with **Home apps** in one card and all workspaces together in a **Workspaces** card, each with a compact app summary; tapping opens its editor, where names, icons, apps, and workspace removal live. Draft edits are local until **Create my Home** is tapped; Back discards them. **Start from scratch** followed by **Create empty Home** completes setup without creating content. If an install already has saved layout keys, setup is treated as complete so existing users never see first-run choices again.

When setup is complete and Home has no saved apps and no workspaces, Home shows **Add apps**, **New workspace**, and **Import layout** as tiles where the first workspace row would appear. The helpers disappear as soon as any Home app or workspace is saved; adding more later remains available in Options on the All apps screen. Options describes a workspace as a folder of apps shown on Home. Settings labels leaving the app under `CHANGE HOME SCREEN`, not `LEAVE WORKSPACE`.

Options has a `LAYOUT` card with **Export layout** and **Import layout**. Export writes a fixed `numa-space-layout.json` file in the app cache and opens the system share sheet; the file contains a versioned JSON envelope with Home apps, workspaces and their apps, pinned shortcut metadata, sort orders, arrangement order, and optional app labels. It excludes settings, theme, onboarding state, and the installed-app cache. Import reads a shared file, previews the matched and missing app counts, workspaces, and replacement warning, then atomically replaces Home apps, workspaces, sort orders, shortcut metadata, and setup state; theme and other settings stay untouched. Apps not installed on the receiving device stay hidden in the UI and appear if installed later, matching the existing unavailable-item model; malformed entries are skipped and an empty or invalid file is rejected with an honest message. The same import screen is available from the first-run **Choose a layout** screen so a new device can import before setup, and as the empty-Home tile.

Pressing Android Home closes pushed screens and returns to the workspace page. Returning from an app with Back preserves the open workspace folder. When Android resumes the app, the underlying Home pager realigns to the workspace page even if a swipe was interrupted before settling.

Home shows the user's created workspace folders as compact tiles in a grid (`2` columns for up to 4 workspaces, `3` columns above 4) alongside default Home apps listed normally underneath. Tiles use monochrome glyphs by default; Settings can opt into the current theme's accent. The Home header shows the clock and a localized weekday/day/month date below it on the left, and the current battery percentage on the right beside the sort/Done control, with a pulsing bolt while charging. The clock keeps its clock/alarms action, while the date is a separate accessible target that opens the calendar when a calendar app is available; it does nothing gracefully when none is installed and requests no calendar permissions. The date is always visible (no Settings toggle) and refreshes on foreground, Home focus, and native date/time/timezone/locale broadcasts without polling. Tapping a workspace opens its dedicated folder screen (`/workspace/folder`) with a monochrome Back icon button, native back support, and a `+` icon button to add apps. Editing/deleting workspaces lives in `Options` (and via long-pressing a folder tile on Home).

Black is the default regardless of the phone appearance. Setup and Settings offer Black, White and Midnight. The selection applies immediately and persists independently of setup edits. The optional Home prompt is a compact single-row banner with **Set** and **×** (labelled **Not now**); each preview simulates the default role in memory without changing Android settings.

Android conversation bubbles stay visible over Home because the system status bar remains requested visible. The bar is transparent with opposite-tinted icons that blend into the theme background, so Home keeps its status-bar-free look without suppressing bubbles.

The installed-app index is hydrated from the last successful snapshot before the first frame, so a process restart or low-memory kill never shows empty workspaces or `0 apps` while packages resolve. A new or changed app list replaces the snapshot only when the native scan returns a non-empty result; empty or failed scans leave the cached apps visible and recover through the native package callbacks or the next foreground.

App shortcuts can be pinned as separate items alongside apps. In an app's options sheet, the plus button beside a shortcut pins it to Home or to the current workspace; the same sheet launches, removes, and exposes app info for pinned shortcuts. Pinned shortcuts can be reordered with apps in Home arrange mode and workspace folder arrange mode, and disappear with a stale parent app through the same unavailable-item flow as apps. Workspace editing only computes unavailable items once the installed-app index is ready, and treats a pinned shortcut as unavailable when either its parent app or its shortcut metadata is missing.

The app options sheet also offers `Add to Home` and `Add to workspace`. `Add to Home` is marked `Added to Home` when the app is already there; `Add to workspace` opens a bottom-sheet workspace chooser showing each workspace's app count and an `Added` check where the app already exists. Choosing a workspace adds the app immediately, and `New workspace` creates one with the app pre-included.

Long-pressing a blank area of Home enters arrange mode: every workspace tile and home app row shakes, and each can be dragged within its own section. Arrange mode is a dedicated absolute-positioned view, not the normal grid/list: the dragged tile or row follows the pointer on the UI thread and the others spring into their new slots. Arrange mode scrolls when the workspace grid and Home apps overflow, and disables scrolling only while an item is being dragged. Drags activate only after the movement threshold, so taps never stop the shake; cancelled drags restore the pre-drag order, and a new drag supersedes any in-flight settle animation. Workspaces reorder only inside the workspace grid; home apps reorder only inside the app list, so the two surfaces never mix. The Home sort button opens a sheet with separate `Apps` and `Workspaces` tabs, each with its own persisted sort order; the sheet's `Arrange home` row is the accessible entry point. Tap `Done` or press Back to leave.

Workspace folders reuse the same UI-thread arrange mode. Enter it by long-pressing a blank area of the folder or choosing `Arrange apps` in the folder sort sheet; press and hold a row, then drag within the folder to reorder, and tap `Done` or press Back to leave. Normal folder browsing stays in the clipped `FlatList`; arrange mode swaps to an absolute, non-clipped list inside a scrolling viewport, so long folders scroll normally and auto-scroll continuously near the viewport edges while dragging. Long-pressing a row while browsing still selects its options button rather than starting a drag.

Two deliberate paths leave the Home surface:

| Gesture                      | Result                                                                   |
| ---------------------------- | ------------------------------------------------------------------------ |
| Swipe up (on Home)           | `openSearch()` — opens default search / Google Search                    |
| Swipe left (to right screen) | `ChallengeGate` inline → unlocks All Apps inline; header links `Options` |
| Phone / Camera buttons       | `openDialer()` / `openCamera()` — always available, never gated          |

## The all-apps gate

**The gate is the app's friction model, enabled explicitly.** All Apps opens directly by default (`disableFriction: true`). A user who wants the gate can enable friction in Settings immediately; turning friction off again requires solving the same generated challenge in a modal, and the `Enable friction` switch stays on until that challenge is solved.

Rules that must not regress:

- Workspace lists scroll **vertically** inside a **horizontal** pager. Keeping the axes independent is what stops the two gestures from fighting; do not make the pager vertical.
- Scrollable lists and views share the global themed scrollbar (`src/components/scrollbar.tsx` / `ThemedScrollView`). `FlatList`-backed lists pass the full data array and rely on fixed-row `getItemLayout`, `removeClippedSubviews`, and bounded render windows; do not slice data into pages, because that breaks scrollbar proportionality and drag range and causes content-size jumps while scrolling.
- Questions are **generated, never hardcoded** (`src/features/challenge/challenge.ts`). A wrong answer issues a _new_ question rather than locking the user out — this is a speed bump, not a security control.
- To add a puzzle type, add a generator to `CHALLENGE_GENERATORS`. Do not add branching to the screen; it consumes `Challenge` only.
- The gate and the unlocked All Apps panel live inline on the gated pager screen (`index.tsx`) and re-lock whenever returning to Home, pressing Home, or backgrounding — never as a directly linkable `/all-apps` route. When `disableFriction` is on (the default), the panel renders without the gate.
- All Apps search is transient: selecting an app clears the query immediately, and leaving the launcher clears it as well, so returning from a launched app always shows the full list instead of a stale search.
- `Options` (Add apps to Home, New workspace, Settings) stays reachable from the gated screen header without solving the puzzle so Settings and leaving the launcher are never gated.

The phone shortcut is exempt from every gate on purpose: emergency access must never require solving a puzzle. `openDialer` opens the default phone app's main entry point (the same screen as the system home phone icon) and falls back to `ACTION_DIAL`; it never places a call and needs no `CALL_PHONE` permission. Do not "upgrade" it to `ACTION_CALL`.

## Settings shape

| Field             | Default      | Meaning                                                                                                      |
| ----------------- | ------------ | ------------------------------------------------------------------------------------------------------------ |
| `theme`           | `dark`       | Black (`dark`), White (`light`), or Midnight (`midnight`), independent of Android appearance.                |
| `showIcons`       | `false`      | Off means apps render as names only and **no** icon is requested over the bridge.                            |
| `greyscaleIcons`  | `true`       | Only meaningful when `showIcons` is on.                                                                      |
| `iconStyle`       | `monochrome` | `monochrome` uses the primary text color for workspace glyphs; `accent` uses the theme accent.               |
| `disableFriction` | `true`       | True opens All Apps directly (default). Enabling friction is immediate; disabling it requires the challenge. |

Icons are opt-in. Do not make them the default, and do not fetch them for screens that only show names — the picker is text-only for exactly this reason. The picker keeps its confirm action (`Add N` / `Done`) in the top header so the keyboard can never cover it.

Settings ends with an `ABOUT` section showing the running version (the production release version or the generated dev build timestamp) and a `View changelog` row below it. The version reads the running app's Expo config version, so it follows OTA updates and never needs a code edit when a release is prepared. The changelog row opens a bottom sheet showing the bundled release notes for that exact running version (sections and bullet points generated from `release-notes/vX.Y.Z.md`); it is hidden when no note exists for the running version. Release notes are written for non-technical readers: describe visible changes in plain language, not implementation details.

## Leaving the workspace

Settings must always offer a way out (`Change home screen` → `openHomeSettings`). A user who sets this app as their launcher and wants to switch back has no other route, so this section must not be removed or hidden behind a condition. The Kotlin side tries the Home picker, then Default apps, then all of Settings.

## Update banner

Home shows one update banner when a newer version exists. A pending OTA offers `Restart` (`Updates.reloadAsync`) so the launcher never needs a manual force-stop. If the OTA still needs downloading, the banner reports download progress and then the restart state, and ignores repeat taps until the reload completes. A newer native release offers `Download`, which opens that release's APK in the system browser; Android's installer asks for the install. The app does not request the install-packages permission.

The banner checks `expo-updates` and the public GitHub release on launch and app foreground. Successful checks keep an hourly foreground-only cadence; a failed GitHub check does not lock out updates for an hour and instead retries on a bounded foreground backoff starting at one minute and capped at one hour while OTA checks remain hourly. The timer is cleared on background and unmount, in-flight requests time out after 15 seconds, and unmount aborts them; never run checks in the background. The APK action opens the GitHub APK asset in the system browser: the app intentionally has no `REQUEST_INSTALL_PACKAGES` permission, so Android's download manager and package installer own the download/install consent.

## Preview controls

Options begins with a `WEB PREVIEW` or `EXPO GO PREVIEW` card in the respective preview. **Clear Home and workspaces** leaves Home empty with the normal manual helpers and stays cleared across reloads. **Reset demo data** restores the default demo Home apps and workspaces. **Preview first-run setup** reopens the welcome and starter flow and applying its draft replaces the current demo layout. These controls are absent from Expo Dev Client, native dev builds, and releases.
