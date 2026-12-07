---
description: Push the Drizzle schema to the database, then stage, commit and push all changes to main
allowed-tools: Bash(bun run db:push:*), Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git add:*), Bash(git commit:*), Bash(git push origin HEAD:main)
---

1. Run `bun run db:push` (never `drizzle-kit generate` or `migrate`). If it fails, stop and report the error.
2. Run `git status` and `git diff` to see all changes, and `git log -5 --oneline` to match the commit message style.
3. Stage all changes with `git add -A`. Do not stage files that likely contain secrets (.env, credentials); warn me instead.
4. Commit with a concise message describing the changes, ending with the Co-Authored-By attribution line.
5. Push to the main branch only with `git push origin HEAD:main`. Never create or switch branches, and never force push. If the push is rejected, stop and report why.
6. Report the commit hash and a short summary.

Extra instructions from me (optional): $ARGUMENTS
