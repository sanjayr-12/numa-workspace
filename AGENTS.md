# AGENTS.md — Numa Space

Numa Space is an Android-first minimalist workspace launcher built with Expo + React Native
(`com.numaspace.launcher`, Kotlin namespace `com.numaspace.launcher.module`, scheme `numaspace`;
never reintroduce `mini-workspace`). This file is the control plane. Read it, then the doc for the
area you touch. Feature behavior belongs in `docs/`, not here.

## Non-negotiables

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
never claims to prevent access to other apps. If a feature seems to require a forbidden capability,
the feature is wrong — not the rule. Propose an alternative instead.

Before completing any task that touches the Android manifest, verify:

```bash
grep "uses-permission" android/app/src/main/AndroidManifest.xml | grep -v 'tools:node="remove"'
```

The only permitted entry is `android.permission.INTERNET`. `plugins/withLauncher.js` adds
`tools:node="remove"` for every name in `FORBIDDEN_PERMISSIONS`; extend that list rather than deleting
anything from the generated manifest. CI verifies the release APK with `aapt dump permissions`.

## Commands

This project uses **pnpm**. Do not run `npm install` or `yarn add`; they create a second lockfile.

```bash
pnpm install
pnpm exec expo install <pkg>   # always for Expo packages; never pnpm add
pnpm exec expo start
pnpm exec tsc --noEmit
pnpm exec expo lint
pnpm exec prettier --check .
pnpm exec expo prebuild -p android --clean --no-install
pnpm exec expo config --type public
pnpm test
pnpm test:integrity
pnpm test:index
pnpm bombadil:web
pnpm verify
```

The pre-commit hook runs `lint-staged`, `test:integrity guard`, and `tsc --noEmit`. Never add Gradle, `expo run:android`, or a
bundle export to it. **Never run native builds** (`expo run:android`, `gradlew`, any Gradle task) —
the developer does that. Do not run `git commit`, `git push`, `git tag`, `git reset`, `git rebase`,
`git checkout --`, or anything that writes repository/remote state unless the user explicitly asks;
never merge to `main` or create release tags on your own. Read-only git is fine.

Before writing code that touches Expo, EAS, or React Native APIs, read the installed `expo` major
version in `package.json` and fetch `https://docs.expo.dev/versions/v<major>.0.0/` or
`https://docs.expo.dev/llms.txt`. Never answer from memory.

## Working agreement

- Read `AGENTS.md`, then the `docs/` file for the area you touch. Do not guess from memory.
- Make the smallest change. Do not add a dependency for something the platform or an existing
  dependency already does; no state library, icon pack, or UI kit.
- **Locked tests stay locked:** `test-baseline.json` marks passing tests/flows. A failed locked test
  is an app regression; fix the app, not the test. Update locked tests only when behavior intentionally
  changed and the user approved (`TEST_CHANGE_APPROVED=1 pnpm test:index`, PR label
  `test-change-approved`). See `docs/testing.md`.
- Finish with what changed, what you verified, and a **one-line all-lowercase Conventional Commit
  message** for the developer. Do not stage, commit, tag, or push unless the user explicitly asks.
- If the user asks to prepare a release, follow `docs/release.md`.

## Release

`dev` is the base branch and GitHub default branch. Ordinary `dev` pushes run CI only; a grouped dev
release is explicit via `pnpm release:dev` (or `workflow_dispatch`), builds **Numa Space Dev**
(`APP_VARIANT=dev`: `com.numaspace.launcher.dev`, slug `numa-space-dev`), and uploads only to R2 —
no GitHub Release or tag. `main` is production (`Numa Space`, `com.numaspace.launcher`).
User-visible work adds one `.release/<slug>.md` declaration (`bump: patch|minor|major`, optional
`type`); never hand-bump `package.json`. `pnpm release:status` is read-only; `pnpm release:prepare`
writes the version, `CHANGELOG.md`, and `release-notes/vX.Y.Z.md`. A normal merge of the `dev` → `main`
release PR titled `chore(release): X.Y.Z` triggers Release Build (GitHub's `(#N)` merge subject
suffix is accepted); ordinary main pushes deploy nothing. Release PRs use merge commits, not squash.
Never merge to `main`, create release tags, commit, or publish on your own unless explicitly asked. See
`docs/release.md` and `.release/README.md`.

## Repository map

```
src/app/            expo-router routes only; thin screens
src/features/       apps, workspaces, challenge
src/components/     shared reusable UI
src/constants/      theme, sort, icons
src/hooks/          cross-cutting hooks
modules/numa-space/ the only native code
plugins/            withLauncher.js manifest config
docs/               detailed knowledge base (read by area)
__tests__/          Jest tests mirroring src/
```

| Area                                  | Read                   |
| ------------------------------------- | ---------------------- |
| Any task                              | `AGENTS.md`            |
| Files, layering, state, routing, deps | `docs/architecture.md` |
| Home, settings, gate, update          | `docs/product.md`      |
| UI, motion, theme, accessibility      | `docs/design.md`       |
| Kotlin, module, views, rebuild        | `docs/native.md`       |
| Rendering, lists, battery             | `docs/performance.md`  |
| Device and cloud-emulator testing     | `docs/testing.md`      |
| Release, tag, CI, OTA                 | `docs/release.md`      |

## Invariants

- **Layering is one-way:** `src/app → src/features → modules`; `src/components` may import only
  `constants` and `hooks`; `src/constants` and `src/hooks` import from neither. Never import a route.
- **All native code lives in `modules/numa-space/`.** Every public function needs a Kotlin
  implementation, a TS declaration, and a web stub. Do not add a second native module.
- **Persistence goes through `src/features/workspaces/repository.ts`.** Workspace identity is the
  package name, never a `ComponentName`. Keep derived state derived; no state management library.
  When a default changes, bump `SETTINGS_VERSION` in `repository.ts`.
- **Routes are thin:** no business logic, no direct native calls. Do not add tabs, a drawer, or an
  app drawer; Home is a single surface.
- **Design restraint:** colors and spacing only from `src/constants/theme.ts`; every screen uses
  `Screen`/`ScreenHeader`; every interactive element has a label and 44×44 target; motion is limited
  to the Welcome fade, arrange mode and the charging indicator. See `docs/design.md`.
- **Performance:** no polling, `setInterval`, foreground service, wake lock, or `UsageStats`.
  Package changes are push callbacks. Animate only while visible and active. The update banner's
  foreground check is the only polling exception (hourly after success, bounded backoff after
  failure). See `docs/performance.md`.
- **Product:** the all-apps gate is the friction model; phone/camera are never gated; Settings always
  offers `Change home screen`. See `docs/product.md`.

## Code conventions

- TypeScript strict mode. Never use `any`; use `unknown` and narrow. No non-null `!` assertions on
  values that can legitimately be absent.
- Named exports for components and functions. `export default` only for expo-router routes and the
  native module.
- `kebab-case.tsx` / `kebab-case.ts`; Kotlin files `PascalCase.kt`; types in `types.ts` are
  `PascalCase`. One component per file; split around 150 lines.
- Tests live in `__tests__/` mirroring `src/` (`*.test.ts(x)`); Jest runs only that tree. Import
  source through `@/` aliases.
- Comments are the exception: record only a non-obvious _why_. No narration, no section banners, no
  stale comments. Documentation links do not belong in source comments.
- No `console.log` in committed code; `console.warn`/`console.error` only for genuine faults.
- Handle every failure path: an app can be uninstalled, a launcher activity can disappear, a role can
  be declined. Render an honest state instead of crashing. Prefer `runCatching` in Kotlin.

## Definition of done

1. `pnpm exec tsc --noEmit` passes.
2. `pnpm exec expo lint` passes.
3. `pnpm exec prettier --check .` passes.
4. `pnpm docs:check` passes.
5. `pnpm test` and `pnpm test:integrity` pass.
6. No forbidden permission was introduced; verify the manifest grep above.
7. Every new native function has a Kotlin implementation, a TS declaration, and a web stub.
8. Layering is respected; no hardcoded colors or spacing outside `constants/theme.ts`.
9. OTA changes keep `runtimeVersion: fingerprint`, `updates.url` self-hosted, and the public
   certificate with the matching `keyid`.
10. If native code or config plugins changed, say a rebuild is required.

Report what you changed and what you could not verify. Do not claim a native change works if you did
not build it.

## Maintaining this file

`AGENTS.md` is a control plane, not a changelog. Change it only when a permission, command, hard
boundary, workflow, or the docs map changes. Feature behavior, architecture detail, and release/OTA
mechanics go in `docs/`. Before adding a line, remove or consolidate another. If an agent can discover
it from the code, `package.json`, or standard framework behavior, leave it out. Keep this file at or
below 180 lines; `pnpm docs:check` enforces the cap and the links.
