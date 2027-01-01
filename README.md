# Numa Space

An Android minimalist workspace launcher. Choose the apps that belong in each context — Work,
Learning, Personal, Deep Focus — and press Home to land in a single, quiet grid instead of a home
screen full of distractions.

## What it does not do

This is a **soft-restriction launcher**. It controls only what it presents. It does not block, monitor,
or see inside other apps, and it requests no sensitive Android permissions — the shipped manifest asks
for `INTERNET` only. It is safe to run alongside UPI and banking apps such as Google Pay, PhonePe,
Paytm, and bank apps.

There is no accessibility service, no draw-over-other-apps, no screen capture, no notification
listener, no VPN, no usage stats, and no device admin provisioning. If a feature would need one of
those, the feature is wrong — not the rule.

Long-press a blank area of Home to enter arrange mode. Workspace folders and home apps shake; drag
one and it follows your finger while the others make room. Each stays within its own section — a
workspace cannot be dropped between home apps. The sort sheet's `Arrange home` row is the accessible
entry point.

When a newer version exists, Home shows one update banner. For a downloaded OTA, `Restart` applies it
immediately. For a newer APK release, `Download` opens the signed APK in the system browser and the
Android installer asks you to update. Numa Space never requests the install-packages permission.

## Requirements

- Node 22+
- pnpm 12+
- JDK 17 and Android SDK for local native builds only

## Preview the app

Run `pnpm install`, then choose a preview. Neither requires an Android build.

| Command             | Preview                                                                     |
| ------------------- | --------------------------------------------------------------------------- |
| `pnpm run app:web`  | Open the local URL in a browser for a phone-sized view with mouse controls. |
| `pnpm run app:expo` | Scan the QR code with Expo Go for touch testing.                            |

Both run the real screens with simulated apps. Complete setup, then open **Options → Reset demo data**
for a populated Home, or **Preview first-run setup** to replay onboarding. Web and Expo Go keep
separate layouts. App launches are simulated. Use Android for real intents, installed apps and launcher behavior.

## Development

```bash
pnpm install
pnpm start               # dev server
pnpm test                # Jest unit tests
pnpm test:watch          # Jest watch mode
pnpm bombadil:web        # property-based web UI exploration (1m default)
pnpm typecheck           # tsc --noEmit
pnpm lint                # eslint
pnpm format:check        # Prettier check
pnpm docs:check          # AGENTS/docs guardrails
pnpm verify              # typecheck, lint, format, docs and tests
pnpm prebuild            # regenerate android/ from config (no Gradle)
pnpm android             # local native build (expo run:android)
```

Native code lives in `modules/numa-space/`. Changing it requires a rebuild; Fast Refresh does
not pick it up. See [`CONTRIBUTING.md`](CONTRIBUTING.md) for tests, PR requirements, and the
manifest permission check.

## Architecture

```
src/app/                     expo-router screens (thin)
src/features/apps/           installed-app index and icon cache
src/features/workspaces/     domain types, persistence, state
src/components/              shared UI
src/constants/               design tokens
modules/numa-space/  Kotlin module: app discovery, icons, launching, Home role
plugins/withLauncher.js      manifest config: <queries>, HOME intent, permission stripping
__tests__/                   Jest tests, mirroring src/
```

Persistence is `expo-sqlite/kv-store` behind `src/features/workspaces/repository.ts`. Workspaces store
package names, never `ComponentName`, so they survive app updates that move a launcher activity.

## Release and OTA

`dev` is the base branch (and GitHub default branch). Ordinary pushes to `dev` run CI only. When a
group of changes is ready for device testing, run `pnpm release:dev` (or trigger `Dev Build` via
`workflow_dispatch`) to build the separate **Numa Space Dev** app (`com.numaspace.launcher.dev`,
slug `numa-space-dev`) and upload only to Cloudflare R2 — never a GitHub Release. Test it on your
phone before merging to `main`.

Changes accumulate as `.release/*.md` declarations (`bump: patch | minor | major`). On `dev`, run
`pnpm release:status` to see the next version, then `pnpm release:prepare` when you want to release.
That bumps `package.json`, writes `CHANGELOG.md` and `release-notes/vX.Y.Z.md`, and prints the merge
commands. It never commits, tags, or pushes. Open a `dev` → `main` release PR titled
`chore(release): X.Y.Z` and merge it with a normal merge commit (or push a `vX.Y.Z` tag / use
`workflow_dispatch` as manual alternatives).

Release Build verifies the version against `package.json` and chooses the delivery path with a
secret-free `detect` job:

- **Native:** a changed fingerprint builds the production APK, publishes it to Cloudflare R2, and
  creates the `vX.Y.Z` tag and GitHub Release using `release-notes/vX.Y.Z.md`.
- **JS OTA:** a matching runtime exports the JS bundle and publishes a signed OTA update. Gradle
  does not run. OTA-only releases keep their notes in `CHANGELOG.md` and do not create an APK-less
  GitHub Release, so the in-app APK update banner keeps pointing at a real APK.
- `workflow_dispatch` remains an explicit forced `native`/`ota` rebuild path.

The first APK that includes `expo-updates` must be a native release; installs that predate it cannot
receive OTA updates.

OTA uses `expo-updates` against the self-hosted Worker at
`https://app-ota.sanjayr-bit22.workers.dev` with the `fingerprint` runtime version policy. Every
update is signed with the private key matching the public certificate committed at
`certs/certificate.pem`; the private key lives only in the `OTA_SIGNING_PRIVATE_KEY` GitHub secret.
The production build jobs have no storage or signing credentials, and repository write access is
scoped to the release job; the dev workflow scopes R2/signing secrets to its publish steps.

## License

Numa Space is free software: you can redistribute it and/or modify it under the terms of the GNU
General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

It is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the
implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the `LICENSE` file for
the full text.

Because the license is copyleft, any redistributed or modified version must also be released under
the GPL.

See `AGENTS.md` for the contract this repository is built under; `docs/` holds the detailed
architecture, product, design, native, performance, and release runbooks.
