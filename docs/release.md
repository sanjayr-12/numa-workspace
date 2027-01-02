# Release, dev builds, and OTA

Read this when preparing a release, changing the dev/prod workflows, or touching OTA. `AGENTS.md` is
the contract; this doc is the detail. The declaration format lives in `.release/README.md`.

## Branches and app variants

App identities live in `app.profiles.json`. Production keeps the `package.json` semantic version;
dev uses the `M.D.YY.HHMM` IST build timestamp described below.

- **`dev` is the base branch and GitHub default branch.** Feature and fix work lands on `dev`; never
  push untested work directly to `main`.
- **`dev` → `dev-build.yml`**: ordinary pushes to `dev` run CI only; they do **not** publish. When a
  group of changes is ready for device testing, trigger Dev Build explicitly with
  `pnpm release:dev` (or `workflow_dispatch` on `dev-build.yml`). It builds the separate **Numa
  Space Dev** app and uploads only to Cloudflare R2 (`app-slug: numa-space-dev`). It never creates
  a GitHub Release or a Git tag. The dev build uses `APP_VARIANT=dev`:
  - name `Numa Space Dev`, package `com.numaspace.launcher.dev`, slug `numa-space-dev`, scheme
    `numaspace-dev`, OTA URL `https://app-ota.sanjayr-bit22.workers.dev/numa-space-dev/manifest`
  - version `M.D.YY.HHMM` in IST (for example `1.1.27.2020`): generated when Dev Build starts,
    written to `app.profiles.json` `dev.version` before prebuild/export, and used for Android
    `versionName`, monotonic `versionCode`, APK filename, R2/OTA metadata, and the in-app version.
    Dev builds do not change `package.json`, `CHANGELOG.md`, or release notes.
  - installed side by side with production; it does not show production GitHub APK update prompts.
- **`main` → production**: `APP_VARIANT` unset (or `production`) keeps `Numa Space`
  (`com.numaspace.launcher`, slug `numa-space`, scheme `numaspace`) and the production OTA path.
- CI runs for pushes and pull requests targeting `dev` and `main`. Test dev builds on a phone from
  the app-infra R2 dashboard before merging to `main`.
- Local native builds/prebuilds for the dev variant need `APP_VARIANT=dev` (for example
  `APP_VARIANT=dev pnpm exec expo prebuild -p android --clean --no-install`). Run
  `node scripts/dev-version.cjs --write` first to pin a generated IST dev version in
  `app.profiles.json`; an empty `dev.version` falls back to the current timestamp. Production is the
  default when the variable is unset.

## Release trigger

Production releases are triggered when the `dev` → `main` release PR is merged with a normal merge
commit and its title is `chore(release): X.Y.Z`. GitHub appends the PR number to the merge commit
subject (`chore(release): X.Y.Z (#N)`), and Release Build accepts that form as well as the exact
subject. Release PRs use merge commits, not squash. Ordinary pushes to `main` deploy nothing.
Pushing an existing `vX.Y.Z` tag and `workflow_dispatch` remain explicit manual paths.

Dev releases are grouped and explicit, matching the production trigger model: land multiple fixes
on `dev`, then run `pnpm release:dev` when the group is ready to test on a phone. The command
requires a clean `dev` branch matching `origin/dev`, dispatches `dev-build.yml`, and prints how to
follow the run. Pass `--native` or `--ota` to force a path instead of auto-detecting against the
current dev runtime. Dev releases do not bump `package.json` or consume `.release/*.md`
declarations; those stay for production preparation.

To release:

1. Work and test on `dev`.
2. On `dev`, run `pnpm release:prepare` (after adding `.release/*.md` declarations). Commit the
   prepared version/changelog/notes on `dev` and push.
3. When ready for device testing, run `pnpm release:dev` and install the resulting **Numa Space
   Dev** build from R2. Fix any issues on `dev`, push, and trigger another dev release if needed.
4. Create or update the Linear project milestone `vX.Y.Z` for the included issues; leave issues In
   Review until the release is published.
5. Open a PR from `dev` to `main` titled `chore(release): X.Y.Z` and merge it with a normal merge
   commit. Keep the PR title as the default merge subject; do not squash release PRs.
6. Release Build verifies the commit subject version matches `package.json`, detects native vs
   JS-only OTA, and publishes. Move the milestone issues to Done once published.

## Ledger

- **Do not bump `package.json` `version` for individual fixes or features.** Add one `.release/<slug>.md` declaration with `bump: patch | minor | major` and an optional `type` (`feat`, `fix`, `perf`, `refactor`, `docs`, `chore`, `test`). The release script computes the next version from all accumulated declarations; the highest bump wins. An optional `version: X.Y.Z` pins an exact target (still validated as newer than the current version) when a version must be skipped.
- Docs, tests, chores, and internal refactors with no user-visible behaviour do **not** get a declaration and do not contribute to a release.
- Release note bodies are user-facing copy for non-technical readers: they appear in Settings → View changelog and as the GitHub Release body. Describe the visible change or benefit in one short plain sentence; avoid code names, file paths, APIs, and implementation terms. Internal-only changes get no note, and performance work only gets one when users can notice the difference. See `.release/README.md` for the style rules the release script enforces.
- Group shipped Linear issues by release with a project milestone named `vX.Y.Z` in the relevant project (the `Workspace` project for this repo). Create it when preparing the release, attach every issue covered by the consumed `.release` declarations, and leave them In Review until the release is published; move them to Done afterward. Linear's built-in Releases / Release Pipelines are CI/CD-driven and are not used for this manual workflow; project milestones provide the release grouping and filtering.
- `pnpm release:status` is read-only. `pnpm release:prepare` bumps `package.json`, writes `CHANGELOG.md` and `release-notes/vX.Y.Z.md`, regenerates `src/constants/release-notes.generated.ts` from `release-notes/*.md` via `scripts/release-notes.mjs`, consumes the declarations, and prints the exact git commands. It never commits, tags, pushes, or publishes. `pnpm release:notes` regenerates the bundled notes module standalone; commit that generated file with every release (and after editing an existing release note).
- Production `package.json` `version` is the single source for production runtime version display. Dev builds instead write their generated `M.D.YY.HHMM` IST version into `app.profiles.json` `dev.version`. `app.config.ts` reads the active profile and copies its version into the Expo config; Settings reads `getAppVersion()` from `src/features/updates/app-version.ts` (the current Expo config version first, then a safe native fallback). Never hardcode a version in UI code.
- The production release build checks the commit-subject version against `package.json` (`app.config.ts` derives Android `versionCode` from `package.json`). Dev builds derive their Android `versionCode` monotonically from the generated timestamp instead; production versioning is otherwise unchanged. A native release builds the APK, publishes it to R2, and creates the `vX.Y.Z` tag and GitHub Release using `release-notes/vX.Y.Z.md` as the body. A JS-only release on an existing runtime publishes a signed OTA only. `workflow_dispatch` remains an explicit forced `native`/`ota` rebuild path.
- OTA-only releases keep their notes in `CHANGELOG.md` and do not create an APK-less GitHub Release; `releases/latest` must keep pointing at a real APK for the in-app update banner.
- `release:prepare --tag` exists for an explicitly requested local tag. The agent must never merge to `main`, create release tags, commit, or push unless the user explicitly asks.

## Commit conventions

Commit messages are Conventional Commits. Ordinary feature/fix commits carry **no version number**. The release commit is `chore(release): X.Y.Z`.

- A user-facing feature/fix adds a `.release/*.md` declaration and uses `feat:` / `fix:`.
- A change with no user-visible effect (docs/tests/chore/refactor) gets no declaration and no release.
- If the user explicitly asks to prepare a release, run `pnpm release:prepare`, report the resulting version and release notes, and print the merge/tag commands. Do not merge to `main` unless explicitly requested; never create release tags or publish on your own.

## Dev Build workflow

`.github/workflows/dev-build.yml` mirrors the production native/OTA detect flow for the `dev`
variant and requires no GitHub release permissions:

- Trigger is `workflow_dispatch` only, normally via `pnpm release:dev`. Pushing `dev` never triggers
  a dev release; CI still runs on every push and pull request.
- `Prepare dev version` computes the current IST `M.D.YY.HHMM` version and writes it to the dev
  profile. The same version output is passed to `build-and-publish`, which writes it to
  `app.profiles.json` before prebuild/export. The `x86_64` standalone APK and OTA bundle both use
  the generated version, and production `package.json` versioning is untouched.
- `detect` computes the dev runtime fingerprint and checks the `numa-space-dev` R2 OTA namespace
  without R2 secrets.
- `build-and-publish` builds the dev APK when the dev runtime is new or changed, or exports the JS
  bundle when only JS/assets changed on an existing dev runtime, then uploads directly to R2 under
  `app-name: Numa Space Dev`, `app-slug: numa-space-dev`. The R2/signing secrets are passed only to
  the publish steps, and there is no GitHub Release job.
- Because the repository is public, GitHub Actions artifacts are world-readable to anyone with
  repository read access. Do not use `actions/upload-artifact` in the dev workflow (or for any
  private-test artifact); hand builds directly to the R2 publish steps instead. Production release
  artifacts are only temporary and correspond to the public release.

## OTA updates

The app uses `expo-updates` against the self-hosted Cloudflare Worker configured in `app.config.ts` (`updates.url`). Do not switch to EAS Update or add an `expo.dev` project ID.

- `runtimeVersion` policy is `fingerprint`. Never hardcode a runtime version string. The CI `detect` job computes the fingerprint with `@expo/fingerprint`, and `build-native` fails if the fingerprint embedded by Gradle does not match.
- `certs/certificate.pem` is public and must be committed. `private-key.pem`, `ota-keys/`, and any other private key stay out of Git. The private key goes only in the `OTA_SIGNING_PRIVATE_KEY` GitHub secret.
- Keep `codeSigningMetadata` (`keyid: main`, `alg: rsa-v1_5-sha256`) aligned with `r2-ota-publish`'s `ota-signing-key-id`.
- Local Expo/Limrun development may set `EXPO_LOCAL_DEV=1` in gitignored `.env.local` (see `.env.example` and `docs/testing.md`). That flag omits embedded OTA code-signing metadata only so an unsigned local development manifest can load. Never set it in GitHub Actions, release builds, or dev-channel CI; those builds must keep the certificate and key ID above. Local debug signing changes a fingerprint and is not a release runtime.
- The fingerprint does not hash certificate contents. Rotating the signing key requires shipping a new APK; do not replace the certificate and publish OTA to an existing runtime.
- Use the pinned `sanjayr-12/app-infra` actions from `.github/workflows/release-build.yml` / `dev-build.yml`; do not write a second upload or signing path.
- In production Release Build, `build-native` and `build-ota` must not receive R2 or signing secrets; only `publish-native` and `publish-ota` do. In Dev Build, build and publish share one job to avoid public Actions artifacts, with R2/signing secrets scoped to the publish steps.
- A JS-only release on an existing native runtime publishes OTA only; it does not rebuild the APK. Production OTA carries the `package.json` version while dev OTA carries the generated dev profile version; the installed binary keeps its build-time native version. Force an APK with `build_mode: native` when a release needs a new binary.

## Slack alerts

The [Slack Alerts workflow](../.github/workflows/slack-alerts.yml) runs on the default branch
after CI, Android E2E, CodeQL, Dependabot Updates, Dev Build, Release Build, or
Android Performance completes. It reports failures, timeouts, and runs requiring attention.
Successful releases need a successful APK or OTA publish step or job. Successful Android
Performance runs post a compact metrics report and link to the run and downloadable artifacts;
failed performance runs alert with the failed scenario details when the summary artifact is
available. Keep those names in sync with the [notification rules](../.github/scripts/slack-alert.mjs).
Cancellations, successful checks, and ordinary main pushes stay quiet.

Install an incoming webhook for the alerts channel and save its URL as the Actions
repository secret `SLACK_WEBHOOK_URL`. Use **Actions → Slack Alerts → Run workflow** on the
default branch to send a connection test. A missing secret logs a warning and skips delivery.
The notifier reads GitHub job metadata and runs independently of publishing. It never needs
release credentials, a running Bolt server, or an AI key. For Android Performance reports it
also reads the small `performance-summary` artifact from the triggering workflow run.

To be notified once when all checks on a specific pull request pass, add the `notify-slack`
label to the PR. The workflow checks open labeled PRs both when the label is applied and
whenever a watched workflow finishes with `success`, ignoring `skipped`/`neutral` checks and
empty legacy statuses. The informational Android performance workflow completion and check are
excluded from PR-readiness, so a slow or failed performance run never triggers, delays, or blocks
a `notify-slack` message.
After posting to Slack, it removes `notify-slack` so concurrent completions do not send
duplicate messages. Both jobs always run the default-branch script and never check out PR code.
Downloaded performance summaries are treated as untrusted PR data: fields are schema-checked,
capped, and sent as plain text.
