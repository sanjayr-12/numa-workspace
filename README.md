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

## Requirements

- Node 22+
- pnpm 12+
- JDK 17
- Android SDK (for local builds)

Expo Go cannot load the local Kotlin module, so in Expo Go the full UI runs against demo fixtures —
dummy installed apps, workspaces, and home apps — which is enough to preview screens and flows. Real
app discovery, icons, and launch intents need a development build.

## Development

```bash
pnpm install
pnpm start               # dev server
pnpm typecheck           # tsc --noEmit
pnpm lint                # eslint
pnpm prebuild            # regenerate android/ from config (no Gradle)
pnpm android             # local native build (expo run:android)
```

Native code lives in `modules/numa-space/`. Changing it requires a rebuild; Fast Refresh does
not pick it up.

## Architecture

```
src/app/                     expo-router screens (thin)
src/features/apps/           installed-app index and icon cache
src/features/workspaces/     domain types, persistence, state
src/components/              shared UI
src/constants/               design tokens
modules/numa-space/  Kotlin module: app discovery, icons, launching, Home role
plugins/withLauncher.js      manifest config: <queries>, HOME intent, permission stripping
```

Persistence is `expo-sqlite/kv-store` behind `src/features/workspaces/repository.ts`. Workspaces store
package names, never `ComponentName`, so they survive app updates that move a launcher activity.

## Release

`.github/workflows/release-build.yml` checks the commit subject on `main` for a semantic version
matching `package.json`: commits without a version skip building and deploying, while release
commits (and manual `workflow_dispatch` runs) build the release APK, publish it to Cloudflare R2,
and attach it to a GitHub Release tagged with the app version. The build job has no access to
storage credentials; only the publish job does, and repository write access is scoped to the release
job.

## License

Numa Space is free software: you can redistribute it and/or modify it under the terms of the GNU
General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

It is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the
implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the `LICENSE` file for
the full text.

Because the license is copyleft, any redistributed or modified version must also be released under
the GPL.

See `AGENTS.md` for the rules this repository is built under.
