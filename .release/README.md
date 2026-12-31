# Release declarations

Add one Markdown file per user-facing change. Do not touch `package.json` `version`; the release
script computes the next version from these files.

```md
---
bump: patch
type: fix
---

App icons no longer appear blank after reopening the launcher.
```

## Writing the note

The body is shown to everyone in **Settings → View changelog** and in the GitHub Release, so write it
for a non-technical person:

- Describe what the user sees or can do, not how it was built. Say "App icons no longer appear blank"
  rather than "write cached icons atomically".
- Use names from the UI: Home, All Apps, Settings, workspace, app picker, calendar. Avoid code names,
  file paths, API or SDK names, and words like cache, render, state, token, coroutine, package,
  backoff, or source bounds.
- Keep one short sentence per declaration, starting with what is new or fixed. Do not use Markdown
  formatting, links, or code spans; the release script adds the heading and sections.
- Docs, tests, chores, and internal refactors with no visible effect do not need a file. For
  performance work, add a note only when the benefit is noticeable, like "Home now opens a little
  faster."
- Bodies longer than 220 characters, or containing code formatting, links, or file paths, are
  rejected by `release:status` / `release:prepare`.

- `bump` is required unless `version` is set: `patch`, `minor`, or `major` (SemVer; the highest wins).
- `version` is optional: an exact `X.Y.Z` target that must be newer than the current `package.json` version. When set, it overrides `bump`; use it to skip a reserved version or repair the release sequence.
- `type` is optional: `feat`, `fix`, `perf`, `refactor`, `docs`, `chore`, or `test`.
- `README.md` is ignored by the tooling.

Commands:

```bash
pnpm release:status    # read-only: show accumulated changes and the next version
pnpm release:notes     # regenerate src/constants/release-notes.generated.ts from release-notes/
pnpm release:prepare   # bump version, write CHANGELOG.md and release-notes/vX.Y.Z.md
```

`release:prepare` never commits, tags, pushes, or publishes. It prints the exact commit and
main-merge commands; pushing a `chore(release): X.Y.Z` commit to `main` triggers Release Build.
