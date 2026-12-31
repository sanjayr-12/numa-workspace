# Contributing to Numa Space

Numa Space is an Android-first minimalist workspace launcher. Contributions are welcome, whether
it is a bug fix, a focused feature, documentation, or test coverage.

## Before you start

- Read [`AGENTS.md`](AGENTS.md) first. It records the hard boundaries and the definition of done.
- Read the relevant file in [`docs/`](docs) for the area you are changing.
- Numa Space is licensed under GPL-3.0-or-later; contributions are accepted under the same
  license.

## Local setup

Requirements: Node 22+, pnpm 12+, JDK 17, and an Android SDK for local native builds.

```bash
pnpm install
pnpm start
```

Expo Go runs against the demo fixtures because the local Kotlin module is not present there. Use a
development build for real app discovery, icons, and launching. For a local dev-variant native
build/prebuild, set `APP_VARIANT=dev` (separate app name/package; production is the default).

For cloud-emulator testing, follow [`docs/testing.md`](docs/testing.md). It covers the
development-only Limrun API key (never commit it or use it in release workflows), the gitignored
`.env.local` flag from `.env.example` needed to build a local development client without production
OTA signing, Metro over the Limrun ADB tunnel, and the Expo Go demo-fixture path.

### Quality checks

```bash
pnpm test                 # Jest unit tests
pnpm test:watch           # Jest watch mode
pnpm typecheck            # tsc --noEmit
pnpm lint                 # Expo ESLint
pnpm format:check         # Prettier check
pnpm docs:check           # AGENTS/docs guardrails
pnpm verify               # typecheck + lint + format + docs + tests
```

CI also verifies the generated manifest and theme background resources (`pnpm config:check`) and
exports the Android bundle. Run that check locally after changing native configuration:

```bash
CI=1 pnpm exec expo prebuild -p android --clean --no-install
pnpm config:check
```

Only `android.permission.INTERNET` may be listed, and day/night window and splash colors must match
the app surfaces. Native code changes also require a local rebuild (`pnpm android` or `pnpm prebuild`
followed by a build) and a device check; Fast Refresh does not pick up Kotlin changes.

## Tests

- Tests use Expo's Jest preset (`jest-expo`) and `@testing-library/react-native`.
- Tests live in the root `__tests__/` directory and mirror `src/` (for example,
  `__tests__/constants/sort.test.ts` tests `src/constants/sort.ts`). Jest's config sets `roots` to
  `__tests__`, so tests placed elsewhere are not discovered.
- Import the code under test through `@/` or `@modules/` aliases. Name test files `*.test.ts` /
  `*.test.tsx`; shared helpers go under `__tests__/helpers/` without the test suffix.
- Add or update tests for changed logic, persistence, sorting, and update parsing. Keep tests
  deterministic and offline; mock native/network boundaries rather than calling real services.
- UI changes should include a screenshot or short recording and a manual flow note instead of
  brittle snapshot tests.
- Do not add coverage thresholds as a substitute for testing important behavior.

## Pull requests

- Branch from `dev` (the base branch), keep each pull request focused, and use Conventional Commits.
  Pushing `dev` runs CI only; maintainers explicitly trigger the separate **Numa Space Dev** build
  with `pnpm release:dev` when a group is ready for device testing. `main` is production and
  receives tested merges only.
- `dev` and `main` are protected by Repository Rules: changes go through a pull request, `Verify`
  must pass, one code-owner approval and conversation resolution are required, history is linear,
  and only the repository owner can bypass the rules or merge. Contributors open pull requests from
  a fork or feature branch; they cannot push directly to protected branches or merge. Merges are
  squash-only. Only maintainers create release commits, tags, and `main` merges.
- Make sure CI passes (`Verify` workflow). The pre-commit hook runs formatting, typecheck, and
  docs checks; it deliberately does not run tests or native builds. CodeRabbit is configured by
  [`.coderabbit.yaml`](.coderabbit.yaml) and reviews pull requests using [`AGENTS.md`](AGENTS.md)
  and the docs. This public repository currently has fewer than 10 stars, so trigger reviews
  manually with a `@coderabbitai review` comment (or the **Trigger review** checkbox). Free
  open-source review capacity is limited (currently one PR review per hour): batch fixes into one
  push before requesting an incremental review, save `@coderabbitai full review` for cases where
  the whole PR needs rechecking, and resolve substantive threads before merge.
- User-visible features and fixes add one `.release/<slug>.md` declaration. Never hand-bump
  `package.json`, `CHANGELOG.md`, or release notes; maintainers run `pnpm release:prepare`.
  See [`docs/release.md`](docs/release.md) and [`.release/README.md`](.release/README.md).
- Do not add any forbidden permission or capability listed in `AGENTS.md`, and do not commit
  signing keys, private keys, or OTA credentials. Changes to the release workflow or signing
  configuration need maintainer review.
- Native changes need rebuild/device evidence. Jest cannot verify Android touch, Home-role, or
  redraw behavior.
- Report vulnerabilities privately through [SECURITY.md](SECURITY.md), never in a public issue or
  pull request. Do not attach private keys, tokens, or workspace data.

## Reporting issues

Include the device model, Android version, app version, and clear steps to reproduce. For UI
problems, attach a screenshot or short screen recording when possible. Do not include personal
data from your workspaces or other apps.
