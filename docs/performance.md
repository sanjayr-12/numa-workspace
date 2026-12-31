# Performance and battery

Read this before changing rendering, lists, persistence, native work, or anything that runs over time. `AGENTS.md` is the contract; this doc is the detail.

This is a launcher. It runs as the user's home screen, so a dropped frame is felt constantly, and a wasted wake-up costs battery on every charge cycle. These rules exist because each one was measurably broken at least once.

## Persistence and state

- The reducer in `workspace-provider.tsx` must stay **pure**. React invokes reducers more than once per dispatch (eagerly for bail-out, again in the render phase, twice in dev), so any I/O there multiplies. Persist in an effect, and only write the slices that changed.
- Dispatch actions must return the **same state object** when nothing changed, so React bails without a render, a write, or a context broadcast.
- Context `useMemo` deps are **slices**, never the whole state object. Depending on `state` guarantees the memo never hits, because the reducer replaces it on every action. Keep the workspace provider split into focused contexts (actions, settings, home, folders, shortcuts, bootstrap) so reordering apps or updating shortcuts does not re-render settings readers, the splash gate, or background screens.
- First-frame state may be read synchronously from `getItemSync` in a lazy initial state (workspace state and the installed-apps snapshot). Never do async/native I/O in an initializer, reducer, or component body; schedule it after the first frame with `requestAnimationFrame`. Read the settings version once in `readSettings()` (returning `needsInitialWrite`) and persist only the settings slice for a version migration; do not rewrite every workspace slice on launch.
- The installed-app snapshot paints Home and folders before the native scan answers. Empty or failed scans never overwrite it. The startup scan may retry at most twice (`250 ms`, `750 ms`) while no scan has succeeded; clear the one-shot timer on unmount and do not add polling.

## Native

- A sync `Function` is only for instant reads. Anything touching `PackageManager`, the filesystem, or a role is `AsyncFunction`.
- Never call several sync natives in a row for one screen. Expose one call returning a record (`getLauncherStatus`) and cache the result in JS so the UI can paint before the bridge answers.
- Bulk work (icon encode, package scan) runs on `appContext.backgroundCoroutineScope`. **Never** on `Queues.DEFAULT` — that is a single serial thread shared with launching, so bulk work there delays `startMainActivity`. Suspending bridge functions use `AsyncFunction(...) Coroutine { ... }` rather than `runBlocking`; cancellable scans check `ensureActive()`, retry after invalidation, and only cache results when their job is still current.
- Icons: `ICON_SIZE` stays 96, one bitmap per icon, no per-icon `mkdirs` (retry only after a failed write), buffered output streams. Writes are per-package locked and atomically committed from a temp file after `Bitmap.compress` succeeds; never truncate the final cache file in place. Never return bitmaps or base64 over the bridge. Greyscale must be composited through a Canvas layer; `Drawable.draw()` ignores a Paint argument. The JS icon store caches URIs and negative misses in one LRU-bounded map (400 keys); hits refresh insertion order, and missing or failed lookups stay cached until package invalidation or a full icon-cache clear, so remounts, scrolls, and variant switches do not re-request known misses.

## Lists and components

- Any `FlatList` with fixed-height rows needs `getItemLayout` and `removeClippedSubviews`, and must receive the full data array. Virtualization bounds rendered rows; slicing data into pages breaks scrollbar proportion and drag range and causes content-size jumps on `onEndReached`. Use an exact row `height`, not `minHeight`, or the layout cannot be predicted. When the list has a `ListHeaderComponent`, keep `getItemLayout` enabled and include the measured header height in the row offsets; never disable prediction just because a header exists. Lists that pass the shared scrollbar's native-driver `Animated.event` `onScroll` must render as `Animated.FlatList`; a plain `FlatList` throws the VirtualizedList native `onScroll` invariant and crashes on startup.
- `renderItem` is a `useCallback`. Inline arrows defeat cell identity for every visible row.
- `memo` shared leaf components that take primitives (`ScreenHeader`, `QuickAction`, `OptionRow`).
- Pass stable callbacks. An inline arrow to a memoized child makes the memo useless.
- A hook's subscribe function passed to `useSyncExternalStore` must have a stable identity, or React tears down and re-subscribes on every render.
- Do not mount a component that renders `null` when hidden. Gate it at the call site.
- Create gesture responders (`PanResponder`) synchronously during render (memoized) and read changing callbacks and metrics through refs. Creating one in `useEffect` and storing it in state commits a render with empty handlers followed immediately by a second render, on Home and every overflowing list.

## Battery

- Never add polling, `setInterval`, a repeating `setTimeout`, a foreground service, a wake lock, or a `UsageStats` listener. Package changes come from `LauncherApps.Callback`, which is a push. The update banner's foreground check is the only permitted exception: successful checks stay hourly, while failed GitHub release checks use a bounded exponential backoff starting at one minute and capped at one hour so an offline boot does not suppress recovery for an hour or spam every foreground. Keep one foreground-only timer, clear it on background/unmount, and abort in-flight requests on timeout (15 seconds) or unmount.
- The Home battery percentage reads the sticky `ACTION_BATTERY_CHANGED` broadcast once and pushes `onBatteryChanged` only when the percentage or charging state changes. Never poll the battery or add a timer for it.
- The Home date label refreshes from AppState foreground, Home focus, and native `onDateChanged` broadcasts (date/time/timezone/locale). Never add a timer or poll for it. Reuse one `Intl.DateTimeFormat` instance and invalidate it only on those environment events; skip the redundant initial Home focus refresh so mount does not format the already-initialized date twice.
- The charging bolt is one Reanimated opacity loop on the UI thread, created only while charging and Home page 0 is focused and active; cancel it on blur, background, or unmount. Never run it while not charging.
- One-shot timers must be cleared on unmount, and must not arm when there is no work to wait for.
- `expo-image` icons use `cachePolicy="memory"`. The file already lives in `cacheDir`; a disk policy makes Glide keep a second copy of every icon.
- The arrange-mode shake (Home and workspace folders) is one shared Reanimated value loop on the UI thread, created only while editing and stopped/reset on exit or while dragging. Never create one loop per tile or row. Arrangement drags activate after `minDistance`, snapshot/restore order on cancel, and guard settle completion with a drag token so rapid re-drags cannot be reset by a prior animation.
- Arrange mode keeps the tiles/rows absolute and shares one reorder state per section. The dragged item must follow the pointer on the UI thread and the others must spring, not jump through React state. Do not put the arrange list in a `FlatList`; clipping is what made the old drag disappear. Workspace folder browsing keeps a clipped `FlatList`; folder arrange mode swaps to a non-clipped scrolling viewport, activates drags after a short hold so native scrolling still works, and runs continuous UI-thread edge auto-scroll while a drag is near the viewport edge.
- The update banner checks on launch and app foreground, with one foreground-only timer that arms after each check: one hour after success, or the current failure backoff after a failed GitHub check (1m, 2m, 4m, … capped at 1h). The timer must be cleared on background/unmount; successful checks never run more often than hourly. Requests time out after 15 seconds and abort on unmount. OTA checks stay gated to the hourly cadence even during failure retries. This is the only permitted timer in the app.
