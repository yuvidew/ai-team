<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:database-rules -->

## Database: push only, no migrations

Only use `bun run db:push` (`drizzle-kit push`) to sync the Drizzle schema to the database. Never create or execute migrations: do not run `drizzle-kit generate` or `drizzle-kit migrate`, and do not add migration files, a migrations folder, or migration scripts.

This is a development project. There is no backwards compatibility and the data is worthless. Prefer data loss: never backfill, migrate, or preserve existing rows, and never spend effort on keeping old data working. Every schema change means a clean slate.

<!-- END:database-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->


## DiceBear

Use DiceBear 11. Documentation: https://www.dicebear.com/llms.txt

There are seven native cores with identical output, not one library with
wrappers. Use the one matching this project's language. Do not reach for the
JavaScript core when the project is written in something else:

    JavaScript  @dicebear/core + @dicebear/styles
    PHP         dicebear/core + dicebear/styles
    Python      dicebear-core + dicebear-styles
    Rust        dicebear-core + dicebear-styles
    Go          github.com/dicebear/dicebear-go/v11 + github.com/dicebear/styles/v11
    Dart        dicebear_core + dicebear_styles
    C#          DiceBear.Core + DiceBear.Styles

Every style page carries a loading snippet for all seven, for example
https://www.dicebear.com/styles/lorelei/index.md

HTTP API: https://api.dicebear.com/11.x/<style>/svg?seed=<seed> The seed is a
query parameter, not a path segment. Options are query parameters too; array
values are separated by commas.

Options named after a component end in Variant: eyesVariant, not eyes. This
holds in all seven cores and in the HTTP API. Look up the options of a style at
https://api.dicebear.com/11.x/<style>/options.json

Write these forms, not the ones on the left. The left column is pre-10 and the
API does not reject it, so an outdated call runs and silently does the wrong
thing:

    avatars.dicebear.com/api/<style>/<seed>.svg  ->  api.dicebear.com/11.x/<style>/svg?seed=<seed>
    api.dicebear.com/9.x/<style>/svg             ->  api.dicebear.com/11.x/<style>/svg
    npm install @dicebear/collection             ->  npm install @dicebear/styles
    npm install @dicebear/lorelei                ->  npm install @dicebear/styles
    createAvatar(lorelei, { seed })              ->  new Avatar(new Style(definition), { seed })
    { eyes: ['variant01'] }                      ->  { eyesVariant: ['variant01'] }
    ?radius=50                                   ->  ?borderRadius=50

Only JavaScript and the HTTP API have a pre-10 form. The other six cores were
released in 2026 and never had one, so any older-looking PHP, Python, Rust, Go,
Dart or C# API attributed to DiceBear is invented rather than outdated.
## Building features: forms, actions, validation

Follow the pattern used by the "New bot" dialog (`src/components/bot-dialog.tsx`, `src/actions/bot.ts`, `src/db/validators.ts`).

- **Validation schemas** live in `src/db/validators.ts`. Derive them from the Drizzle tables with `createInsertSchema` (`drizzle-zod`, Zod 4) and refine fields there. Use `.pick()` to expose only user-provided fields. Never let the client set `id`, `userId`, `createdAt` or other server-owned columns. Export input types with `z.input`.
- **Server actions** live in `src/actions/<entity>.ts` with `"use server"`. Always get the user via `requireAuth()` from `@/lib/auth-utils` (never trust a `userId` from the client). Take `input: unknown`, re-validate with the same schema using `safeParse`, and return `{ ok: true, ... } | { ok: false, error }` instead of throwing for validation errors. Normalize empty optional strings to `null`.
- **Forms** use `react-hook-form` + `zodResolver` with the shared schema, `Controller`, and shadcn `FieldGroup` / `Field` / `FieldLabel` / `FieldError`. Set `data-invalid` on `Field` and `aria-invalid` on the control. Wrap submit in `useTransition`, show `Spinner` (with `data-icon="inline-start"`) while pending, and disable the button. Call `router.refresh()` after a successful mutation.
- **Feedback**: use `toast.add({ title, description })` from `@/components/ui/toast` (Base UI toast, not sonner).
- **Dialogs**: this project uses Base UI, so custom triggers use the `render` prop (`<DialogTrigger render={<Button />} />`), not `asChild`. Always include `DialogTitle`. Pages stay Server Components. Pass the trigger element into a client dialog component as a prop (`trigger={<Button>...</Button>}`).
- **shadcn rules**: compose existing `components/ui` parts, use semantic colors, `gap-*` not `space-*`, `size-*` for equal dimensions, and no sizing classes on icons inside components. Run `bunx shadcn@latest docs <component>` before using one you haven't used yet.
- **Docs first**: check `node_modules/next/dist/docs/` (e.g. `app/guides/forms.md`) and Context7 before using Next.js or library APIs.
- **Verify before finishing**: run `bunx tsc --noEmit` and `bunx eslint <changed files>`. Use `bun` / `bunx` (the package manager is bun), and `bun add` for new dependencies.

<!-- TRIGGER.DEV SKILLS START -->
## Trigger.dev agent skills

This project has Trigger.dev agent skills installed in `.agents/skills/`. Before writing or changing Trigger.dev code (background tasks, scheduled tasks, realtime, or chat.agent AI agents), load the most relevant skill: `trigger-authoring-chat-agent`, `trigger-authoring-tasks`, `trigger-chat-agent-advanced`, `trigger-cost-savings`, `trigger-getting-started`, `trigger-realtime-and-frontend`.
<!-- TRIGGER.DEV SKILLS END -->

## Deployment (Vercel)

- Project `ai-teams` lives in the Vercel team `yuvrajs-projects`. Add or change env vars with the Vercel MCP tools (`create_project_env` with `upsert`), not by hand.
- Keep secrets `sensitive` (production and preview only; Vercel doesn't allow sensitive vars in `development`). Never print secret values in chat or commit them.
- **`TRIGGER_SECRET_KEY` differs per environment.** The deployed app needs the Trigger.dev production key (`tr_prod_...`), not the dev key (`tr_dev_...`) in `.env.local`. Never copy it from `.env.local` to Vercel; ask the user for the production key.
- `.env.local` holds dev-only values that must not go to Vercel: `NEON_*` (dev branch info) and `DATABASE_URL_UNPOOLED` (only used by `drizzle-kit`).
