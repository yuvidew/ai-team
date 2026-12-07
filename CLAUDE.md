@AGENTS.md

# CLAUDE.md

Instructions for Claude Code when working in this repository.

Also read [`AGENTS.md`](AGENTS.md) (database rules, form/action pattern, DiceBear, Next.js notes). It is partly auto-managed by `next dev`, so don't duplicate it here.

## Project overview

`ai-teams`: users create AI "bots" (name, job, instructions, DiceBear face) and chat with them in direct or group chats.

**Stack:** Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind 4 · shadcn/ui on **Base UI** · Clerk (auth) · Drizzle ORM + Neon Postgres (`neon-http`) · Zod 4 + `drizzle-zod` · react-hook-form · DiceBear 11. Package manager: **bun** (`bun` / `bunx`, `bun add`).

## Folder structure

```
src/
  app/                  routes; pages stay thin Server Components (sign-in/, sign-up/, page.tsx)
  features/<feature>/   per-page UI, hooks, api, types (see below)
  actions/<entity>.ts   "use server" actions (mutations), one file per entity
  components/           app components, kebab-case files (bot-dialog.tsx, chat-avatar.tsx)
  components/ui/        shadcn CLI output — never hand-edit or restyle
  db/
    index.ts            drizzle client
    schema.ts           tables + relations (bots, chats, chatMembers)
    validators.ts       Zod schemas derived from the tables
  hooks/                shared hooks (use-mobile.ts, ...)
  lib/                  helpers (auth-utils.ts, utils.ts, highlighter.tsx)
  proxy.ts              Clerk middleware (Next 16 "proxy")
```

## Feature folder structure (one feature per page)

Each page has a matching feature folder holding everything that page needs. The page file in `src/app` stays thin: it does the auth gate and renders one view from the feature.

```
src/features/<feature>/
  _components/          UI for this page only; kebab-case, e.g. chat-list-view.tsx, bot-card.tsx
  hook/                 use-*.ts  TanStack query/mutation hooks (client-side reads)
  api/index.ts          axios functions for this feature's route handlers
  types.ts              request/response and view types
```

Data flows one way through the layers, and each layer only talks to the next:

```
src/app/**/page.tsx                                  thin page, renders a feature view
  -> src/features/<feature>/_components/*-view.tsx   UI; consumes hooks only
    -> src/features/<feature>/hook/use-*.ts          TanStack hooks (queries, mutations, toasts)
      -> src/features/<feature>/api/index.ts         axios functions only
        -> src/app/api/<resource>/route.ts           route handler (Clerk auth, Drizzle)
```

Writes may skip the hook/api/route layers: the view calls a server action from `src/actions/<entity>.ts` directly (the `bot-dialog` pattern). Reads that need client-side fetching (polling, pagination, live lists) use the full chain above.

Rules:
- Create only the subfolders a feature uses. A page that only renders server data and calls server actions needs just `_components/`.
- Server actions stay in `src/actions/<entity>.ts` and validators in `src/db/validators.ts` (shared across features); features import them.
- A component used by 2+ features moves to `src/components/`. Shared hooks go to `src/hooks/`.
- Name the view after the page: `<feature>-view.tsx` is the one component the page renders.

Page-to-feature map (add a row when you add a page):

| Route | Page file | Feature folder |
|---|---|---|
| `/` (bots + chats home) | `app/page.tsx` | `features/home/` (bot dialog, empty state, later the chat list) |
| `/chats/[chatId]` (planned) | `app/chats/[chatId]/page.tsx` | `features/chat/` |
| `/sign-in`, `/sign-up` | `app/sign-in/...`, `app/sign-up/...` | none: Clerk components render directly |

Example for the home page:

```
src/app/page.tsx                                  AuthGate + <HomeView />
src/features/home/_components/home-view.tsx       composes the pieces below
src/features/home/_components/bot-dialog.tsx      (moved from src/components/)
src/features/home/_components/home-empty.tsx
```

Existing files in `src/components/` (`chat-avatar.tsx`, `mode-toggle.tsx`) move into a feature only when you are already editing them; do not move files as drive-by churn.

## Commands

- `bun dev` · `bun run build` · `bun run lint`
- `bun run db:push` — the only way to change the DB. Never `drizzle-kit generate`/`migrate`, no migration files (see AGENTS.md).
- `/sync` — runs `db:push`, stages everything, commits, and pushes to `main` (no branches).
- Before finishing: `bunx tsc --noEmit` and `bunx eslint <changed files>`.

## Mutations: server actions (default)

Forms and writes use server actions, not route handlers. Pattern: `src/components/bot-dialog.tsx` + `src/actions/bot.ts` + `src/db/validators.ts`.

- Validation schema in `db/validators.ts` via `createInsertSchema`, `.pick()` only user-provided fields; export `z.input` types.
- Action: `"use server"`, `requireAuth()` for `userId` (never from the client), `input: unknown` re-validated with `safeParse`, return `{ ok: true, ... } | { ok: false, error }`. Normalize empty optional strings to `null`.
- Several related inserts go in one `db.batch([...])` (neon-http has no interactive transactions); generate ids with `nanoid()` up front when rows reference each other.
- Form: react-hook-form + `zodResolver`, shadcn `Field*` parts, `useTransition` + `Spinner`, `router.refresh()` on success, `toast.add(...)` from `@/components/ui/toast`.
- Dialogs use Base UI: `render` prop on triggers (not `asChild`), always a `DialogTitle`.

## Function/component declaration style

Applies to all new hand-written `.ts`/`.tsx` code. Existing files still use `function` declarations; convert them only when you are already editing that code, not as drive-by churn. Summary:

| What you're writing | Style |
|---|---|
| React component | `const` + arrow, exported directly — `export const NavUser = () => { ... }` |
| Custom hook | `const` + arrow — `export const useIsMobile = () => { ... }` |
| Plain helper/utility function | `const` + arrow — `const getInitials = (name) => { ... }` |
| Default-exported page/layout component | named `const` first, then `export default` — `const Page = () => {...}; export default Page;` |
| Next.js route handler (`app/api/**/route.ts`) | `const` + arrow, exported directly — `export const POST = async (req) => { ... }` |
| Inline/anonymous (event handlers, `.map`/`.filter`, `useEffect`/`useState` bodies) | arrow function |

**Exception:** `components/ui/` is shadcn CLI output (`function ComponentName(props) { ... }`). Never convert it — leave it in generated style so future `npx shadcn add`/updates don't get overwritten or diverge.

## Comment style

The codebase has historically been under-commented. Every new component, hook, function, and non-obvious variable should carry a short comment explaining intent — not restating the code.

- **Components** get a JSDoc-style block above the declaration, using `@` tags:

  ```tsx
  /**
   * @component NavUser
   * @description Renders the signed-in user's avatar and account dropdown in the sidebar footer.
   */
  export const NavUser = () => { ... }
  ```

  Add `@param` for non-trivial props when it clarifies usage.

- **Hooks, plain functions, and important/non-obvious variables** get a single `//` line directly above them, stating *why*/*what*, not a restatement of the syntax:

  ```ts
  // Tracks whether the viewport is below the mobile breakpoint.
  export const useIsMobile = () => { ... }

  // Extracts up to two initials from a full name for the avatar fallback.
  const getInitials = (name: string) => { ... }

  // Debounce timer id — cleared on unmount to avoid a stray state update.
  const timeoutRef = useRef<NodeJS.Timeout>();
  ```

- Skip comments only for self-evident local variables (loop indices, trivial destructures) and for generated code under `components/ui/`.

## Client-side data fetching (TanStack Query + axios)

For client-side reads (lists, polling, pagination) that need a route handler. Writes use server actions (above). **Not set up yet**: the first time it is needed, `bun add @tanstack/react-query axios`, then create the items under "Setup". All client-side API calls then go through TanStack Query v5 + axios, layered per feature. Check the TanStack Query docs (Context7) for v5 API details before writing non-trivial usage.

### Flow

```
src/app/**/page.tsx                      thin page, renders a feature view
  -> src/features/<feature>/_components/*-view.tsx   UI; consumes hooks only
    -> src/features/<feature>/hook/use-*.ts          TanStack hooks (queries, mutations, toasts)
      -> src/features/<feature>/api/index.ts         axios functions only
        -> src/app/api/<resource>/route.ts           route handler (Clerk auth, Drizzle)
```

- Components never call axios directly and never show toasts — hooks own both.
- Request/response types live in `src/features/<feature>/types.ts`.

### Setup (to create on first use)

- Install `@tanstack/react-query` and `axios`.
- `src/components/providers/query-provider.tsx` holds the single `QueryClient` (30s `staleTime`, no retry on 4xx), mounted in `app/layout.tsx` around `children`.
- Shared axios instance `api` in `src/lib/axios.ts` (`baseURL: "/api"`, so paths are `"/logs"`, not `"/api/logs"`).
- `getErrorMessage(error, fallback)` in `src/lib/get-error-message.ts` for toasts — do not re-define it in hook files.

### API functions — `src/features/<feature>/api/index.ts`

- `const` + arrow, relative URLs, typed generics, return the unwrapped `data`.
- GET params go in `{ params }`; DELETE bodies go in `{ data }`.

```ts
// Fetches a page of run logs.
export const getLogs = async ({ page, pageSize }: { page: number; pageSize: number }) => {
  const { data } = await api.get<LogsResponse>("/logs", { params: { page, pageSize } });
  return data;
};
```

### Query hooks — `src/features/<feature>/hook/use-<x>.ts`

- Names: `useGet<Plural>` for lists, otherwise verb-first (`useAgentTools`). File extension is `.ts` unless the file contains JSX.
- Query keys are kebab-case arrays: `["get-logs", page, pageSize]`. Reuse the exact same key when invalidating; if a key is shared across features, export it from a constants file.
- Use `enabled` for gated fetches, `placeholderData: keepPreviousData` for pagination, and an optional `options?: { refetchInterval?: number }` argument for opt-in polling.

```ts
// Paginated run logs; keeps the previous page visible while the next one loads.
export const useGetLogs = (page: number, pageSize: number, options?: { refetchInterval?: number }) =>
  useQuery({
    queryFn: () => getLogs({ page, pageSize }),
    queryKey: ["get-logs", page, pageSize],
    placeholderData: keepPreviousData,
    refetchInterval: options?.refetchInterval,
  });
```

### Mutation hooks

Every mutation has `mutationFn`, `mutationKey` (kebab-case verb phrase), `onSuccess` (invalidate the owning query key + success toast) and `onError` (error toast using `getErrorMessage`). No optimistic updates unless explicitly requested.

```ts
// Deletes an agent, then refreshes the agents list.
export const useDeleteAgent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteAgent,
    mutationKey: ["delete-agent"],
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-agents"] });
      toast.add({ title: "Agent deleted", type: "success" });
    },
    onError: (error) => {
      toast.add({ title: "Couldn't delete agent", description: getErrorMessage(error, "Please try again."), type: "error" });
    },
  });
};
```

- Components pass per-call callbacks only for UI follow-up: `mutate(vars, { onSuccess: () => onOpenChange(false) })`.
- Extra variables used only for the toast (e.g. `agentName`) may ride along in the mutation variables; note that in a comment.
- Per-item pending state: `mutation.isPending && mutation.variables?.id === item.id`.

### Components

Render states in this order: `isPending` -> `isError` -> empty -> data. Use `isPending` consistently (not `isLoading`). Mutation buttons: `disabled={isPending}`, a spinner, and a label swap ("Saving…").

### Route handlers — `src/app/api/<resource>/route.ts`

- `export const GET = async (req: NextRequest) => { ... }`, authenticate with Clerk `auth()` (not `requireAuth()`, which redirects), scope every query to the signed-in user.
- Success returns the raw body or a small envelope (`{ tools }`); failure returns `{ error: string }` — the client reads exactly that key.
- Unauthenticated -> **401** (not 400). Missing/invalid input -> 400, not found -> 404, unexpected -> 500.
- Parse and validate request bodies with zod; never spread a client-supplied object into `db.update().set(...)`. Pick allowed fields explicitly.
- Wrap `req.json()` and DB calls in try/catch so the handler always returns `{ error }`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- TRIGGER.DEV SKILLS START -->
## Trigger.dev agent skills

This project has Trigger.dev agent skills installed in `.claude/skills/`. Before writing or changing Trigger.dev code (background tasks, scheduled tasks, realtime, or chat.agent AI agents), load the most relevant skill: `trigger-authoring-chat-agent`, `trigger-authoring-tasks`, `trigger-chat-agent-advanced`, `trigger-cost-savings`, `trigger-getting-started`, `trigger-realtime-and-frontend`.
<!-- TRIGGER.DEV SKILLS END -->
