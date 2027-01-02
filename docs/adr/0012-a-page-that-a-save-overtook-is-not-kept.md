# A page that a save overtook is not kept

The store keeps a drawn page, and each save marks the pages to be drawn again at their next visit (CAT-64). Next.js 16.5.3 files a page under the time at which its drawing ended. So a page that read the database before a save, and ended after it, counted as newer than the save. Every visitor got the old words until the next save, or for up to an hour (#70).

- **The store has a cache handler of its own over Next.js's** (`src/lib/kept-pages.ts`). Next.js makes one for each request, before that request draws anything, so it knows when the drawing began. It doesn't keep a page or a route that was marked since then, and the next visit draws it again.
- **A mark in the very millisecond in which a page was filed counts as later**, where Next.js takes the page for the newer one.
- **All else stays Next.js's own**: how a page is kept, in memory and on the disk, how a save marks it, and what `fetch`, `unstable_cache` and the resizer of photographs keep.
- **Who comes while a page is being drawn gets that drawing**, by Next.js's own rule, also when the save came in between. So that visit may still read the old words, once. The next one never does.

## Considered options

- **Drawing every page at each visit.** It took about 130 ms in place of 7.
- **Marking the pages a second time, 10 seconds after a save.** A drawing that takes longer slips through, and until then everybody reads the old words.
- **A newer Next.js.** The newest had the same fault on 1 January 2027. A pull request of theirs that files what was read under the time at which the work began was open then ([vercel/next.js#102864](https://github.com/vercel/next.js/pull/102864)).
- **Waiting in the browser test until the page is new.** The test would pass, and the shopper would still read the old page.

## Consequences

- It imports two files from inside Next.js, which an update may move or change without a word. `src/lib/kept-pages.test.ts` runs it between Next.js's own parts, in `pnpm check`, and `tests/e2e/kept-pages.e2e.spec.ts` in the whole store.
- **It can go once Next.js mends this by itself.** One case of the unit test holds Next.js's own handler to the fault, and fails on that day. Then take `cacheHandler` out of `next.config.ts`, and run the browser cases without it. They stay.
- What `fetch` and `unstable_cache` keep has the same fault, and keeps it. Nothing that a page shows is read through either. A step that wants to needs the fix for them first.
- Next.js warns of an answer over 2 MB that a `fetch` would keep, and doesn't keep it. With a handler of the store's own it keeps it without a word.
- The marks are in the memory of one process, as Next.js has them. A second process, or the same store after a restart, doesn't know them.
- Node runs the file as it stands. Whatever packs the store for a server has to take it along, as it does the rewriter of photographs (step 18).
