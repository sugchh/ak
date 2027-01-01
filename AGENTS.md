# ArtisanKatha on Payload

Don't use Storybook here, even though `~/Code/dev/artisankatha` does.

## Read first

- `CONSTRAINTS.md` is the bar for every pull request. Meet it as written. When a change can't, say so and stop.
- `CODING_STANDARDS.md` holds the judgement rules: code keeps to them, and a review applies them.
- `docs/spec/README.md`, then the file of the step you build.
- `docs/spec/design.md` before you build or change anything a shopper sees. The approved design is the canvas <https://claude.ai/artifact/2uYdQPAeSoqDvwBXjvE1oE>, and the store follows it. That file says how to read it, and which drawings belong to which step.
- `docs/from-ak-labs.md`, for the ticket you build: the store's own code and test cases that wait in the old repo, `sugchh/ak-labs`, until their page is built. Fetch them, and don't write them again.

### Payload's own templates

Look at Payload's e-commerce template to see how its shop plugin is used: how a page reads products, options, the cart, addresses and orders, and what `EcommerceProvider` and its hooks do. This store began in it and left it behind ([ADR 7](docs/adr/0007-the-store-starts-again-without-the-template.md)).

- <https://github.com/payloadcms/payload/tree/main/templates/ecommerce> is the newest.
- <https://github.com/payloadcms/payload/tree/v3.97.0/templates/ecommerce> is the one for the Payload in `package.json`. Where the two differ, this one fits the code here. After an update of Payload, read the new version's tag.
- <https://github.com/payloadcms/payload/tree/main/templates> holds the others, at the same tags. Read `website` for articles, drafts and their preview, scheduled publishing, search, redirects and SEO.

Learn from them, and write the store's own. Their looks, their Radix parts and the Stripe checkout stay out: a look comes from the design canvas, behaviour from the old store, and a payment from Razorpay, as the spec says.

## Checks

- `pnpm install` switches the git hooks on: the first install copies them from `.githooks` into git's own folder. After a hook changes, run `pnpm run prepare`, since pnpm skips it when no package is new.
- `pnpm check` is the main part of the job `quick`: format, skips, unused files and packages, types, lint, unit tests, the build and the weight of each page's script. It needs no database and no `.env`.
- `pnpm test:int`, `pnpm test:e2e` and `pnpm test:speed` are the slow jobs. Each starts a Postgres of the tests' own in Docker, and the last two build the store and serve it on port 3200. Run the ones whose files you change (`CONSTRAINTS.md` lists them). `pnpm test:e2e -g "<name>"` runs one browser case, by a part of its name without an apostrophe, which `cross-env` takes out, and `LHCI_PART=1/2 pnpm test:speed` half of the budget, once it has pages enough.
- The tests run in a sandbox, so a new setting is missing there until `tests/stack/settings.mjs` gives it a made-up value, and a new service gets a fake in `tests/fakes`. See `docs/adr/0002-the-tests-run-in-a-sandbox-with-a-store-of-their-own.md`.
- When you replace a part, delete what it leaves behind: `node scripts/check-unused.mjs` names each file of `src/` and each package that nothing uses any more.
- When you build a page, give it a row in `tests/e2e/pages/pages.ts`, and take `step` and `waits` off its row in `tests/lhci/budgets.mjs`. The first brings every automatic check, and the second the page's own speed limits. `pnpm check` fails while a built page keeps either word.
- Each ticket has a branch and a worktree of its own, cut from `main`, and a pull request to `main` (DEV-22).
- A change reaches `main` through a pull request. The hooks and GitHub refuse a push to `main`.
- Merge every pull request with a squash: `gh pr merge <number> --squash`. It becomes one commit on `main`, named after its title, so the title has a commit's form, `<type>: <short description>`. GitHub allows no other way.

## Agent skills

### Skills in this repo

`.claude/skills/` holds skills from Payload, Vercel, shadcn and Matt Pocock, each pinned to a commit in `skills-lock.json`. Don't edit them: an update rewrites each folder whole. Where one differs from `docs/spec`, a record in `docs/adr/` or `CONSTRAINTS.md`, the repo wins.

`/code-review` is Matt Pocock's review, for the standards and the spec. Claude Code's own review, for bugs, is `/review`. Only the user can start that one, by typing it: to an agent, the Skill tool answers "Unknown skill: review".

### Issue tracker

Issues and specs live in this repo's GitHub Issues, and a bare number such as #13 means one of them. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human` and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
