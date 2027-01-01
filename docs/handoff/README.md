# Handoff, 1 January 2027

Where the work stands, for a session that knows nothing of the earlier ones. **Delete this folder** once nothing in it is open.

## Where the work stands

This repo began on 1 January 2027 with the store's own files from `sugchh/ak-labs`, without Payload's e-commerce template ([ADR 7](../adr/0007-the-store-starts-again-without-the-template.md)). It holds what tickets #4, #5 and #6 built: the store's design, its header, phone menu and footer, About, moving between pages, and what keeps a page when the line drops. No other ticket is started, and #7 comes next, once the move itself is finished (below).

- [notes.md](notes.md) says which parts and classes are there to build with, and what trips people up. Read it before the next ticket.
- [From ak-labs](../from-ak-labs.md) lists the store's own code and test cases that wait in the old repo until their page is built.
- "Left for later steps", at the end of [step 1](../spec/01-store-frame.md), lists what each later step still owes.

## What is open

0. **The end of the move.** `pnpm check` and `pnpm test:int` pass. Before the first push to `main`:
   - Run the whole `pnpm test:e2e`. In its first run 347 cases passed and 12 failed. Those 12 were mended and passed when they ran alone, and the whole hasn't run since.
   - Run `pnpm test:speed`, which hasn't run here yet, and write its time in the table of `CONSTRAINTS.md`.
   - Open `/about` and the admin panel at a phone's and a laptop's width, and compare them with the old repo's.
   - Have a fresh reviewer compare this tree with `e65d706` of `sugchh/ak-labs`: nothing of the store's own lost without a row in [from-ak-labs.md](../from-ak-labs.md), and no check made weaker. That commit is only on the store owner's Mac until they push its branch, `claude/ocr-review-fixes-22c140`.
   - Mend what these find in the first commit itself (`git commit --amend`), since the store owner wants it clean. Then push: the pre-push hook refuses `main`, so the store owner types that first push.
1. **GitHub's settings for this repo.** `node scripts/github-settings.mjs` says which are missing, and `--apply` writes them: the ruleset on `main`, secret scanning and Dependabot. Until then nothing but the hooks on a Mac keeps a push from `main`.
2. **Closing #4, #5 and #6.** They are open on GitHub, as they were in the old repo. Closing #4 unblocks #7 and others, which build on this code.
3. **The choices below**, which the store owner hasn't answered yet.

Known and left alone: a flick can fail to close the menu when a phone is busy for a tenth of a second (Base UI), and saving the footer's settings gives a server error when a category it links to was deleted meanwhile.

Waiting for its step: each sign-up takes two connections to the database. `src/collections/Users/hooks/ensureFirstUserIsAdmin.ts` asks Payload for the users without the change's own `req`, while the change keeps its first connection. Of 20 sign-ups at one moment, all were refused after 5 s, and another page waited 4.7 s meanwhile. Pass `req`, with `limit: 1`, and add a case of 20 sign-ups beside the one of 20 carts in `carts.int.spec.ts` (ticket #21).

**Nobody has opened the store in Safari or on a real iPhone.** The tests stand in for a browser without `CloseWatcher` by taking it out of Chrome, and for the order in which Safari calls its listeners by jsdom. FRM-24 asks for ten minutes on a real one before launch.

### For the store owner to look at

Each is built as said here, and easy to change.

- The menu slides in over 0.36 s and out over 0.24 s, as FRM-54 says. Its live part has 0.32 and 0.2 s.
- The message "You're offline." stays until a press or a page change. It went after 6 s.
- A page that got no answer says "That page didn't open. Check your connection and try again." No drawing has these words.
- With JavaScript off, the drawn sheet comes first and the page's own words stay after it.
- On a laptop, the offline message, the page that couldn't load at all and the sheet for JavaScript off follow their nearest drawings, since they have none of their own.
- "Try again" on an error page is wider than drawn on a laptop, so that it keeps its width while it says "Trying again".
- From 768 to 1,023 px, About's photographs are as wide as the page's column. They have no drawing there.
- The space over the footer is each page's own, as drawn: 72 px on About, and 48 px below 1,024 px.

## What the store owner decided

- The store follows the canvas ([design.md](../spec/design.md)), and not the old store's look.
- The store starts again without Payload's template, and the pages that only the template had are gone until their tickets.
- About is called "About the stall". It gets its drawing now, and its statement is "Photographed as it is".
- The business details that the live site shows may stand in this public repo. Anything else about the business, its customers or its suppliers may not. Ask before step 7 whether the grievance officer's own phone and email go in.
- The repo is public, so no drawing and no picture of the canvas goes into Git.

## Running the checks in a cloud container

- `pnpm check` stops at one case that fails only as root: `docker-mirror.test.mjs`, "settings that can't be read stop the script". Run the rest by hand: `pnpm test:hooks && pnpm build:check && node tests/lhci/first-load.mjs`.
- `test:int`, `test:e2e` and `test:speed` need Docker, which isn't running at first: start `dockerd` for the run, and stop it afterwards.
- Playwright may want a newer Chromium than the container has. A folder with a link from the wanted revision's name to the installed one, named in `PLAYWRIGHT_BROWSERS_PATH`, was enough.
- The old store, the baseline of the spec, is the old store's own private repo at `a6b73be7`. A new session needs access to it from the next ticket on.
