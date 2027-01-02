# Device and cloud-emulator testing

Read this before testing a UI or native flow on an emulator. `AGENTS.md` is the contract; this doc is the workflow.

Local Android builds stay off this machine unless the user explicitly asks for them. Limrun runs the Gradle build in its cloud sandbox and installs onto a cloud Android emulator. Production OTA signing keys are never needed for local development.

## Credentials

- Limrun uses a **development-only** API key. Store it only through the Limrun CLI (`npx -y lim set-api-key <dev-key>` or `npx -y lim login`); do not add it to `.env.local`, app config, GitHub Actions, release workflows, or any committed file.
- `.env.local` contains only the local-development flag below. It stays gitignored.
- Never copy production OTA private keys or release credentials into the emulator workflow.

## Native development build on Limrun

### 1. Prepare local-dev signing mode

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

The file contains `EXPO_LOCAL_DEV=1`. When set, `app.config.ts` omits `updates.codeSigningCertificate` and `updates.codeSigningMetadata` so a local debug build and Metro can exchange an unsigned development manifest. Limrun's folder sync includes `.env.local` even though Git ignores it.

**Never set `EXPO_LOCAL_DEV` in GitHub Actions, release builds, or production/dev-channel CI.** Without it, `app.config.ts` keeps the committed production certificate and `main` key ID for OTA verification.

Without this flag the debug client embeds the production key ID, and `expo start --dev-client` answers HTTP 500 with `Must specify --private-key-path argument to sign development manifest`. Adding the flag to `.env.local` only is not enough after the native build already exists: rebuild the dev client so the embedded signing metadata is removed.

### 2. Build, install, and stream

```bash
npx -y lim run android
```

Pass `android` explicitly: for an Expo folder the Limrun CLI defaults the generic `lim run` form to iOS. The command prepares a Gradle sandbox, restores the repo disk snapshot when available, runs Expo prebuild/dependency install when native inputs changed, builds the debug development client, creates an emulator, installs the APK, and prints a signed console stream URL.

To use an emulator already open in the console:

```bash
npx -y lim android list
npx -y lim run android --id <android-instance-id>
```

If attachment returns `HTTP 400 emulator returned HTTP 404`, the instance expired. Rerun without `--id` so Limrun creates a fresh emulator after a successful build.

### 3. Connect Metro through the Limrun ADB tunnel

`expo-dev-client` is installed so the debug app requests the Expo Router manifest instead of React Native's missing `/index.bundle`. Keep Metro running while testing:

```bash
npx -y lim android connect --id <android-instance-id> --detach --json
# Read address.port and pid from the JSON; connect and reverse the port:
adb connect 127.0.0.1:<port>
adb -s 127.0.0.1:<port> reverse tcp:8081 tcp:8081

pnpm exec expo start --dev-client --port 8081 --localhost
```

Open the app through the development-client URL in a second terminal:

```bash
npx -y lim android open-url \
  'numaspace://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081' \
  --id <android-instance-id>
```

If using the dev variant, use `numaspace-dev://`. `pnpm exec expo start` should log `env: load .env.local` and `env: export EXPO_LOCAL_DEV`.

Dev builds use a generated `M.D.YY.HHMM` IST version written to `app.profiles.json` `dev.version` by `scripts/dev-version.cjs` in Dev Build and Android E2E before prebuild. When that field is empty during local work, `app.config.ts` falls back to the current IST timestamp; production versioning stays on `package.json`.

On first open, tap **Continue** on the development-client sheet and close the next menu. The floating **Tools** gear can overlap top-right header actions; screenshot first and use `lim android tap <x> <y>` near the action's left edge when `tap-element` hits the gear. This overlay exists only in debug development clients, not release APKs.

### 4. Run flows and inspect

```bash
npx -y lim android screenshot path/to/shot.png --id <android-instance-id>
npx -y lim android element-tree --id <android-instance-id>
npx -y lim android tap-element --text "Add apps" --id <android-instance-id>
npx -y lim android type "Chrome Tools" --id <android-instance-id>
adb -s 127.0.0.1:<port> shell input swipe 650 900 80 900 300
```

Use the emulator tunnel for raw input/gesture checks and force-stop/relaunch persistence checks (`adb shell am force-stop com.numaspace.launcher`).

## Contributor previews

After `pnpm install`, use `pnpm run app:web` for a localhost browser preview or `pnpm run app:expo`
for Expo Go. Run one at a time or pass a separate `--port`. On desktop, the browser preview wraps
a 400 × 844 phone shell (scaled to fit the viewport) with status-bar and gesture-pill chrome
outside the app area, and moves **Home**, **All apps**, **Options**, and **Back** into
an external control rail (or a compact bar below the frame on smaller windows). Drag left or right
across the screen with a mouse to switch between Home and All apps. Resize below 440 to check
narrow layouts. Test both onboarding paths, switch theme, add apps, and reload at the same origin
to check persistence. Blocked browser storage lasts only for the current page.

Both previews simulate the installed catalog, shortcuts, battery and default Home role. Launch
actions return without opening apps. Use a native device to validate Android lifecycle recovery,
system gestures, the Home role, real icons and OTA updates. Jest tests still live in `__tests__/`
and mirror the source tree, including `features/preview/`.

## Expo Go demo flow on Limrun

Expo Go runs the same UI against demo fixtures and enables the shared preview controls. This is where to verify starter-template generation when the cloud emulator's installed apps lack category metadata.

1. Install the SDK 58 Expo Go APK on the emulator. On an existing emulator whose role lacks catalog read access, fetch the signed URL without printing it and install by URL:

   ```bash
   npx -y lim asset list --name appstore/Expo-Go-58.0.5.apk --include-app-store --download-url --json > /tmp/expo-go-asset.json
   URL=$(node -e 'const j=require("/tmp/expo-go-asset.json"); process.stdout.write((Array.isArray(j) ? j[0] : j).signedDownloadUrl)')
   npx -y lim android install "$URL" --id <android-instance-id>
   ```

2. Stop the dev-client server, then start the Expo Go server:

   ```bash
   pnpm run app:expo --port 8081 --localhost
   npx -y lim android open-url 'exp://127.0.0.1:8081' --id <android-instance-id>
   ```

3. Close the initial Expo Go developer sheet and complete setup on first launch. Options shows the `EXPO GO PREVIEW` card only in Expo Go:
   - **Clear Home and workspaces** returns Home empty with the manual helpers and must stay empty after force-stop and reopen.
   - **Reset demo data** restores the five demo workspaces and demo Home apps.
   - **Preview first-run setup** opens Welcome → Set up Home with starter matches generated from demo categories; edit workspace name/icon/apps and Home apps, apply, and verify the resulting Home and persistence after restart.

## End-to-end checklist

- Select Midnight after Continue, finish setup, then force-stop and reopen. Change the phone appearance and verify the saved theme remains. Check White and Black in Settings. Expo Go simulates the default role until reload.
- Fresh installs including Expo Go show Welcome. Continue appears after the fade and immediately with reduced motion or on Back from setup. Check Home swipe hints and Phone/Camera.
- Fresh setup: starter unavailable message when no categories match, manual path shows Add apps/New workspace helpers.
- Saving one Home app or one workspace hides both helpers immediately.
- Workspace creation asks for a name/icon, opens the folder, allows adding an app, and lists it in Options with the app count.
- Force-stop/reopen preserves Home apps, workspaces, and setup completion.
- Web and Expo Go: clear survives reload; reset restores fixtures; starter review edits remain local until apply; applied layout replaces demo data and survives restart.
- Export/import layout: from Options export the demo layout (web downloads `numa-space-layout.json`; Expo Go opens the share sheet), clear Home and workspaces, import the saved file, and verify Home apps, workspaces, per-workspace apps, shortcut metadata, and sort orders return; apply from the empty-Home **Import layout** tile and from the first-run **Choose a layout** import stage. Try an invalid file and a newer-version file (each shows an error and leaves the layout untouched), and a file containing missing packages (apps hidden, counts and preview explain the missing count). Force-stop and reopen to confirm persistence; theme and settings remain unchanged. On a rebuilt APK, exercise the system picker and share sheet directly.
- Options copy describes a workspace as a folder shown on Home; Settings heading is `CHANGE HOME SCREEN`.

## Cleanup

- Stop Metro with `Ctrl+C` (or terminate its managed background task) so port 8081 is free.
- The detached ADB tunnel is printed with its PID by `lim android connect --json`; terminate that PID when done and remove the port reverse if reconnecting.
- Delete only Limrun instances you created when finished, or let them expire: `npx -y lim gradle delete <id>` and `npx -y lim android delete <id>`. Never delete an emulator the user is actively using.
- `lim run` also installs agent skills under `.agents/skills/` and `.claude/skills/`. They are tool-generated; do not commit unrelated generated skills unless intentional.

## Android E2E in GitHub Actions

[Android E2E](../.github/workflows/android-e2e.yml) runs alongside Verify on pull requests to
`dev` and `main`. It builds the dev variant in release mode for x86_64, checks the APK identity
and permissions, and installs it on a disposable offline AOSP emulator. This exercises the
embedded bundle without Metro, Expo Go, or a downloaded OTA. The test job uses no release
credentials, Limrun account, or Maestro Cloud. Only the emulator receives the fixture APK
and Home role changes. Never run the device script against a personal device.

- **smoke** runs on API 35 for PRs. It checks fresh launch, setup, a cold restart, both Home
  shortcuts, All apps, Options, Settings, and swipe-up search. ADB verifies that the fixture
  actually receives the external search intent. Back must return to a responsive Home that opens and cancels the workspace editor.
  The runner also checks Android `gfxinfo framestats` before and after this interaction.
  It fails separately for missing completion data and a stalled frame timestamp. A newer
  frame proves rendering progressed, but cannot confirm the pixels or rule out a brief stall.
  The frame-timestamp parser is covered by `node --test scripts/e2e/latest-frame.test.mjs` in CI.
- **full** runs nightly at 21:23 UTC on APIs 33 and 35. It adds Home app selection and removal,
  workspace editing, starter draft discard and apply, friction rejection and cancellation,
  package removal and reinstall while searching, and the Android Home button. The fixture
  supplies a launcher activity with a known label and social category.
- **historical-crash** is a manual negative control on API 35. It rebuilds `d146507` using the
  old lockfile and expects the Welcome flow to fail with the missing registry exception and
  Gesture Handler attachment frame. A timeout, unrelated crash, or successful launch fails
  the probe. The failed Maestro case in that probe's JUnit report is intentional.

After the workflow reaches the default branch, select **Actions → Android E2E → Run workflow**
to choose any suite. Run the historical probe and the current smoke suite before promoting
`Android E2E (API 35)` to a required check. Review 10–20 consecutive PR runs for reliability
and duration first. Do not retry app failures into a passing result.

Validate flow edits without a device using Maestro CLI 2.14.0 and
`maestro check-syntax .maestro/*/*.yaml`. Keep shared steps under `.maestro/shared`.
The runner checks app crash and ANR records after each flow and retains JUnit reports,
failed-flow screenshots, frame statistics and UI/power diagnostics, and filtered crash diagnostics for five days.
Inspect the workflow log for build or boot failures. APKs, raw device logs, and Maestro debug
directories are excluded from the upload.

This suite does not certify the shipped ARM64 binary, an upgrade from an older installation,
signed OTA delivery, or frame-level rendering. Keep those checks separate from the PR job.

## Bombadil web UI exploration

[Bombadil](https://github.com/antithesishq/bombadil) drives the exported Expo web bundle in headless
Chrome and checks properties over random UI action sequences. It exercises the shared TS/JS screens,
state, routing, storage, and accessibility through React Native Web; native Kotlin, launcher role,
real intents, hardware buttons, native gestures, and Android frame behavior remain Maestro's job.
Because action sequences are random, this is an informational exploration rather than a required
check; it runs for 2m on pull requests and nightly/manually for 5m.

- Specs live in `scripts/e2e/bombadil/`: `state.ts` extracts app DOM and storage state, `actions.ts`
  defines app-scoped actions and helpers, `properties.ts` holds the invariants, and
  `specification.ts` exports them with Bombadil's defaults.
- Invariants cover persisted JSON shape and workspace IDs; friction gate never exposing All apps
  search while locked and All apps always showing either the gate or the list; theme selection and
  Settings switches (including accent workspace icons) matching storage; visible workspace counts matching storage (Options shows stored
  counts, Home shows available-app counts); onboarding completion/replay exclusivity; visible
  interactive controls having accessible names; and Bombadil's default uncaught-error,
  unhandled-rejection, console-error, and HTTP-error checks.
- Actions are scoped to `[data-testid="preview-app-viewport"]` plus app modal dialogs, excluding
  preview chrome. They cover onboarding completion, challenge solving, Settings and theme/switch
  changes, Home↔All apps mouse drags, viewport changes around 360/400/430 widths, scroll/input/
  back/forward/reload, and a recoverable settle action for loading states after reload.
- [Bombadil Web](../.github/workflows/bombadil.yml) runs on pull requests (2m informational),
  nightly, and by manual workflow dispatch (`time_limit`, default `5m`). It exports
  `expo export --platform web`, serves the output with
  [`serve-web.mjs`](../scripts/e2e/serve-web.mjs) and SPA fallback, runs pinned Bombadil 0.9.0 at
  400×844 in headless Chrome, uploads the trace/screenshots artifact for seven days, and always
  stops the server.
- Run locally with `pnpm bombadil:web` (1m default; pass `-- --time-limit=5m` or `--output=...`).
  Set `CHROME` to a Chrome/Chromium binary when one is not on `PATH`. `pnpm test:e2e-server` covers
  the static server, Android performance summary rules, and runner isolation on Linux.
- Inspect a violation with `pnpm exec bombadil browser inspect <trace>` and replay with
  `--reproduce`. Treat shared TS/JS failures as app bugs and fix the app. Only change a spec or
  property when it is genuinely wrong or behavior intentionally changed (follow the test integrity
  approval flow); turn confirmed bugs into deterministic Jest or Maestro regression tests.
  Bombadil is Chrome-only and cannot validate Android native rendering, lifecycle, or permissions.

## Test integrity baseline

`test-baseline.json` records SHA-256 hashes of verified test assets and gates: Jest tests under
`__tests__/`, Node test files (`*.test.mjs`), Maestro flows under `.maestro/`, the `scripts/e2e/`
harness (including Bombadil specs and local runners), CI/E2E workflows, `jest.config.js`, and
`scripts/test-integrity.mjs`. A listed file is locked because it has already passed.

- `pnpm test:integrity` checks that the working tree matches `test-baseline.json`; `pnpm verify`
  runs it after Jest.
- After adding or verifying tests, run `pnpm test:index` to update the baseline and commit
  `test-baseline.json`. New protected files are added freely.
- If a locked test or Maestro flow fails, treat it as an app regression: inspect logs and
  production code and fix the app. Do not edit assertions, flows, retries, timeouts, or shared
  helpers just to make it green.
- Only update a locked test when the source behavior or requirement intentionally changed, or
  independent evidence proves the test itself is wrong. Get explicit user approval first, then run
  `TEST_CHANGE_APPROVED=1 pnpm test:index`, commit the test and baseline together, and add the
  `test-change-approved` PR label. Adding or removing the label re-runs **Test Integrity**, so
  approval takes effect without another commit. `pnpm test:index` refuses existing locked changes
  without that environment variable.
- `.husky/pre-commit` runs `node scripts/test-integrity.mjs guard` against staged content and
  blocks unauthorized locked edits or unindexed new tests.
- The separate **Test Integrity** workflow ([`test-integrity.yml`](../.github/workflows/test-integrity.yml))
  compares pull requests against the base branch's `test-baseline.json`, so a PR cannot authorize
  its own test changes. It requires the `test-change-approved` label for changed/deleted locked
  files and always checks the working baseline is indexed. Push events run the freshness check
  only.
- The guard is a workflow control, not a security sandbox: `--no-verify` bypasses local hooks, and
  someone who can rewrite CI can bypass in-repo checks. Keep branch protection and review as the
  trust boundary.

Create the approval label once in the repository:

```bash
gh label create test-change-approved --color FBCA04 --description "Explicit approval to modify locked tests/flows"
```

## Home recovery and profiling (MCL-34)

The full suite assigns the Home role on the disposable emulator, creates a Learning folder
and verifies that tapping its app actually launches Aster Fixture. After a Home return and
a sleep/wake cycle, five rounds exercise Back to the folder, Home from the fixture, opening
and closing the folder, and Home from All apps. Each round requires visible state changes.
A changed launcher PID fails the warm run. The emulator has no secure keyguard.

Maestro can see a changed accessibility tree even when a device shows an old frame.
Inspect the failed flow's frame statistics and focus state alongside its JUnit result.
A passing flow cannot exclude compositor stalls or vendor-specific unlock problems.

For optional local measurements, install the [Flashlight CLI](https://github.com/bamlab/flashlight)
(tested with `0.21.0`) and Maestro 2.14.0 on the host. Connect only a disposable emulator with a standalone Numa
Space Dev APK, Aster Fixture, and Numa Space Dev selected as Home. Start from an empty
configured Home with friction off. Run `maestro test .maestro/shared/learning.yaml` once
to create the folder. Then run `pnpm perf:home`. This uses the same five-round flow for
three iterations with no retries or recording; set `PROFILE_ITERATIONS=10` for a longer local
stress run. Open the printed JSON path with
`flashlight report <path>`. Compare runs on the same device and build configuration.
Maestro startup and time in the fixture affect the measurements. Use them for diagnosis,
not as a universal pass threshold. Flashlight is optional and never bundled into the APK.

## Android performance profiling (Flashlight)

[Android Performance](../.github/workflows/performance.yml) runs independently of pull
requests, so it never appears in PR checks and never affects the required Android E2E/Maestro
gate or `notify-slack` PR readiness. It runs nightly at 22:47 UTC on `dev`
and through **Actions → Android Performance → Run workflow** (`iterations`, default `3`).
There are no pass/fail thresholds yet; treat the numbers as relative diagnostics for the
GitHub Actions emulator.

The workflow builds the same standalone dev release APK for x86_64 as Android E2E, boots an
isolated API 35 AOSP `pixel_6` emulator with `-gpu swiftshader`, keeps system animation scales
at 1, installs Aster Fixture plus a generated performance fixture pack spanning starter
categories, and selects Numa Space Dev as Home. It uses pinned Flashlight 0.21.0 and Maestro
2.14.0, and never bundles Flashlight into the APK or adds app permissions. The script
[`android-performance.sh`](../scripts/e2e/android-performance.sh) requires a GitHub-hosted
runner and kills the emulator on exit. Its Maestro scenarios live under
`scripts/e2e/performance/`, separate from the `.maestro/` suite validated by Android E2E.

- **startup** clears app state before each iteration and measures fresh launch, Welcome/Continue,
  starter layout review, and the first Home render.
- **home-recovery** seeds a Learning folder outside the measured window, then runs all five
  rounds of `.maestro/shared/resume-stress.yaml` on that same Home process. The local
  `profile-home.yaml` wrapper relaunches the app, which changes the PID during sampling and
  can make Flashlight 0.21.0 open a second reader on Android’s exclusive trace pipe.
- **ui-tour** seeds a multi-workspace Home with eight fixture apps, then exercises folder
  open/close, Home ↔ All Apps swipes, All Apps scrolling/search, Options and app picker,
  Settings, theme switching, icon-style toggle, and Settings scrolling.
- **arrange** opens Sort → Arrange home on the seeded Home, scrolls the arrange view, performs
  a reorder gesture, and exits. Seed flows run through `--beforeEachCommand`, so setup time is
  outside Flashlight's measurement window.

Each scenario runs `flashlight test --maxRetries 0 --iterationCount "$PERF_ITERATIONS"`. The
runner checks Android crash/ANR logs after every scenario. On failure it stops leftover
Maestro processes and tracing, collects screenshots/logcat/gfxinfo, and continues with the
next scenario while keeping the failure in the report. A separate step samples five
`adb shell am start -W` cold-start times for a supplemental median. It computes summary metrics with
[`summarize-performance.mjs`](../scripts/e2e/summarize-performance.mjs): iteration counts, CPU,
per-thread CPU (RenderThread, UI thread, JS thread), RAM, FPS average with p10/p50/p90 and the
share of samples below 30 fps, high-CPU time, runtime, and Flashlight's heuristic score. The
arrange flow uses short `waitToSettleTimeoutMs` values so Maestro does not spend its settle loop
comparing changing animation bounds, keeping the measured window on the interaction. The combined
static web report is generated with `flashlight report -o` as `report.html`/`report.js`.

- **Artifacts:** `performance-summary` (`summary.json`, 14 days) and `performance-report` (raw
  scenario JSON, static HTML report, summary Markdown, emulator log, failure screenshots and
  logs, 14 days). The job summary also includes the metrics table.
- **Emulator caveat:** CPU/RAM are measured by Flashlight's on-device profiler, but FPS and score
  reflect SwiftShader/KVM emulation, not a phone. Compare runs with the same AVD/GPU settings and
  do not use emulator scores as release thresholds. Real-device profiling remains separate.
- **Slack:** the default-branch Slack Alerts workflow posts a success report with key metrics and
  a link to the run/artifacts, and alerts on failures with failed scenario details when available.
  It uses only `SLACK_WEBHOOK_URL`; downloaded `summary.json` is untrusted PR data and is
  schema-checked and sanitized. The informational performance check, workflow completion, and
  Maestro scenarios are ignored by `notify-slack` PR readiness and never join the required
  Android E2E/Maestro gate.

Developer-only profiling remains available through `pnpm perf:home` as described above.
