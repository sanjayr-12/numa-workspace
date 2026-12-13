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

- `bump` is required: `patch`, `minor`, or `major` (SemVer; the highest wins).
- `type` is optional: `feat`, `fix`, `perf`, `refactor`, `docs`, `chore`, or `test`.
- The body is the release note. Keep it to one or two user-facing sentences.
- Docs, tests, chores, and internal refactors with no user-visible behaviour do not need a file.
- `README.md` is ignored by the tooling.

Commands:

```bash
pnpm release:status    # read-only: show accumulated changes and the next version
pnpm release:prepare   # bump version, write CHANGELOG.md and release-notes/vX.Y.Z.md
```

`release:prepare` never commits, tags, pushes, or publishes. It prints the exact git commands.
