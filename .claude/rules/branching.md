# Branching and git

- Never commit directly to `main`. Branch per beads issue (in cloud threads: `claude/project-thread-<id>-<slug>`): `feature/<bd-id>-<slug>`, `fix/<bd-id>-<slug>`, `chore/<slug>`.
- One draft PR per beads issue, stacked: each PR's base is the branch of the issue before it, the first one's base is `main`. Commit subjects are Conventional Commits of at most 50 characters ending in `(<bd-id>)`. Only Chowderr merges.
- Before merging: `gh pr checks` is green (CI runs lint, build and test). After a merge: `git pull` on main.
- A release is a version-bump PR merged to main (see `release-and-publish.md`).
- Never `--no-verify`. Never force-push to main.
- Work from beads: `bd list --status in_progress`, then `bd ready`. No beads issue, no code.
- Never commit `dist/`, `node_modules/`, `.env*` or any credential export.
