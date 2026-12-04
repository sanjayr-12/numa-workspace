# Mini Workspace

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

## Requirements

- Node 22+
- pnpm 12+
- JDK 17
- Android SDK (for local builds)

Expo Go cannot load the local Kotlin module, so the app list renders as unavailable there. Use a
development build.

## Development

```bash
pnpm install
pnpm start               # dev server
pnpm typecheck           # tsc --noEmit
pnpm lint                # eslint
pnpm prebuild            # regenerate android/ from config (no Gradle)
pnpm android             # local native build (expo run:android)
```

Native code lives in `modules/workspace-launcher/`. Changing it requires a rebuild; Fast Refresh does
not pick it up.

## Architecture

```
src/app/                     expo-router screens (thin)
src/features/apps/           installed-app index and icon cache
src/features/workspaces/     domain types, persistence, state
src/components/              shared UI
src/constants/               design tokens
modules/workspace-launcher/  Kotlin module: app discovery, icons, launching, Home role
plugins/withLauncher.js      manifest config: <queries>, HOME intent, permission stripping
```

Persistence is `expo-sqlite/kv-store` behind `src/features/workspaces/repository.ts`. Workspaces store
package names, never `ComponentName`, so they survive app updates that move a launcher activity.

## Release

`.github/workflows/release-build.yml` builds a release APK on `main` and publishes it to the
centralized Cloudflare R2 distribution platform. The build job has no access to storage credentials;
only the publish job does.

See `AGENTS.md` for the rules this repository is built under.
