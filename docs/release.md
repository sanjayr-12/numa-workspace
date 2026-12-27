# Release and OTA

Read this when preparing a release, changing the release workflow, or touching OTA. `AGENTS.md` is the contract; this doc is the detail. The declaration format lives in `.release/README.md`.

Releases are tag-triggered. Ordinary pushes to `main` do not build or deploy anything.

## Ledger

- **Do not bump `package.json` `version` for individual fixes or features.** Add one `.release/<slug>.md` declaration with `bump: patch | minor | major` and an optional `type` (`feat`, `fix`, `perf`, `refactor`, `docs`, `chore`, `test`). The release script computes the next version from all accumulated declarations; the highest bump wins. An optional `version: X.Y.Z` pins an exact target (still validated as newer than the current version) when a version must be skipped.
- Docs, tests, chores, and internal refactors with no user-visible behaviour do **not** get a declaration and do not contribute to a release.
- Release note bodies are user-facing copy for non-technical readers: they appear in Settings → View changelog and as the GitHub Release body. Describe the visible change or benefit in one short plain sentence; avoid code names, file paths, APIs, and implementation terms. Internal-only changes get no note, and performance work only gets one when users can notice the difference. See `.release/README.md` for the style rules the release script enforces.
- Group shipped Linear issues by release with a project milestone named `vX.Y.Z` in the relevant project (the `Workspace` project for this repo). Create it when preparing the release, attach every issue covered by the consumed `.release` declarations, and leave them In Review until the release is published; move them to Done afterward. Linear's built-in Releases / Release Pipelines are CI/CD-driven and are not used for this manual tag workflow; project milestones provide the release grouping and filtering.
- `pnpm release:status` is read-only. `pnpm release:prepare` bumps `package.json`, writes `CHANGELOG.md` and `release-notes/vX.Y.Z.md`, regenerates `src/constants/release-notes.generated.ts` from `release-notes/*.md` via `scripts/release-notes.mjs`, consumes the declarations, and prints the exact git commands. It never commits, tags, pushes, or publishes. `pnpm release:notes` regenerates the bundled notes module standalone; commit that generated file with every release (and after editing an existing release note).
- `package.json` `version` is the single source for the runtime version display. `app.config.ts` copies it into the Expo config, and Settings reads `getAppVersion()` from `src/features/updates/app-version.ts` (the current Expo config version first, then a safe native fallback). Never hardcode a version in UI code.
- The developer commits and pushes the release commit to `main`, then pushes the `vX.Y.Z` tag. The tag is the only deployment trigger. CI verifies the tag version matches `package.json` (`app.config.ts` derives Android `versionCode` from `package.json`).
- A tag with native changes builds the APK, publishes it to R2, and attaches it to a GitHub Release using `release-notes/vX.Y.Z.md` as the body. A JS-only tag on an existing runtime publishes a signed OTA only. `workflow_dispatch` remains an explicit forced `native`/`ota` rebuild path.
- OTA-only tags keep their notes in `CHANGELOG.md` and do not create an APK-less GitHub Release; `releases/latest` must keep pointing at a real APK for the in-app update banner.
- `release:prepare --tag` exists for an explicitly requested local tag. The agent must never run `git tag`, commit, or push on its own.

## Commit conventions

Commit messages are Conventional Commits. Ordinary feature/fix commits carry **no version number**. The release commit is `chore(release): X.Y.Z`.

- A user-facing feature/fix adds a `.release/*.md` declaration and uses `feat:` / `fix:`.
- A change with no user-visible effect (docs/tests/chore/refactor) gets no declaration and no release.
- If the user explicitly asks to prepare a release, run `pnpm release:prepare`, report the resulting version and release notes, and print the commit/tag commands. Do not create the tag unless explicitly requested; never commit, push, or publish.

## OTA updates

The app uses `expo-updates` against the self-hosted Cloudflare Worker configured in `app.config.ts` (`updates.url`). Do not switch to EAS Update or add an `expo.dev` project ID.

- `runtimeVersion` policy is `fingerprint`. Never hardcode a runtime version string. The CI `detect` job computes the fingerprint with `@expo/fingerprint`, and `build-native` fails if the fingerprint embedded by Gradle does not match.
- `certs/certificate.pem` is public and must be committed. `private-key.pem`, `ota-keys/`, and any other private key stay out of Git. The private key goes only in the `OTA_SIGNING_PRIVATE_KEY` GitHub secret.
- Keep `codeSigningMetadata` (`keyid: main`, `alg: rsa-v1_5-sha256`) aligned with `r2-ota-publish`'s `ota-signing-key-id`.
- The fingerprint does not hash certificate contents. Rotating the signing key requires shipping a new APK; do not replace the certificate and publish OTA to an existing runtime.
- Use the pinned `sanjayr-12/app-infra` actions from `.github/workflows/release-build.yml`; do not write a second upload or signing path.
- `build-native` and `build-ota` must not receive R2 or signing secrets; only `publish-native` and `publish-ota` do.
- A JS-only release tag on an existing native runtime publishes OTA only; it does not rebuild the APK. The OTA carries the new `package.json` version while the installed binary keeps its native version. Force an APK with `build_mode: native` when a release needs a new binary.
