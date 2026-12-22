# Release declarations

Add one Markdown file per user-facing change. Do not touch `package.json` `version`; the release
script computes the next version from these files.

```md
---
bump: patch
type: fix
---

Apply greyscale through a Canvas layer and invalidate the stale coloured icon cache.
```

- `bump` is required unless `version` is set: `patch`, `minor`, or `major` (SemVer; the highest wins).
- `version` is optional: an exact `X.Y.Z` target that must be newer than the current `package.json` version. When set, it overrides `bump`; use it to skip a reserved version or repair the release sequence.
- `type` is optional: `feat`, `fix`, `perf`, `refactor`, `docs`, `chore`, or `test`.
- The body is the release note. Keep it to one or two user-facing sentences.
- Docs, tests, chores, and internal refactors with no user-visible behaviour do not need a file.
- `README.md` is ignored by the tooling.

Commands:

```bash
pnpm release:status    # read-only: show accumulated changes and the next version
pnpm release:notes     # regenerate src/constants/release-notes.generated.ts from release-notes/
pnpm release:prepare   # bump version, write CHANGELOG.md and release-notes/vX.Y.Z.md
```

`release:prepare` never commits, tags, pushes, or publishes. It prints the exact git commands.
