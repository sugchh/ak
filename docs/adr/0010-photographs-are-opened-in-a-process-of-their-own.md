# Photographs are opened in a process of their own, and the store hands them out itself

A photograph comes from outside, and its file can be made to hurt its reader. It is kept in a bucket that a shopper's browser never asks.

- **A process of its own opens each photograph that is added**, writes it again and ends (`src/lib/photographs/rewriter.ts`). It knows the three kinds of picture alone, holds none of the store's keys, and is killed after 15 seconds (CAT-57).
- **The store reads the bucket and hands each photograph out itself**, at the address that it has on the disk. Next.js's resizer takes that address and no other, so nothing of the store knows where a photograph is kept (CAT-37, CAT-57).
- **Only a bucket that says "dev" in its name is taken**, and the store stops at any other. Its folder in the bucket is a name in the code, so no setting can lead to the old store's.
- **Where a photograph shows is read from Payload's config each time that someone looks** (CAT-58). Nothing keeps a count.

- **How many photographs are on their way is counted in memory** (`src/endpoints/queuedUploads.ts`), and not in Postgres as the spec keeps its locks and limits. It guards what one process of the store has: its ten connections to the database, and the cores of its machine. A second process has its own of each, and a count in Postgres would outlive a process that died with photographs on their way.

## Considered options

- **sharp's own time limit.** It looks between two steps of the work. A JPEG of 590 KB, drawn in 3,528 passes over 40 megapixels, is one step: with a limit of 2 seconds it ran for 53, and held one of the four threads that the store reads its files with.
- **A worker thread.** It can be ended, and what it asked of sharp goes on.
- **The bucket's own public address in the pages,** as in the old store. Cloudflare limits that address, and the resizer would need a list of other sites. A deleted photograph would also stay open until the bucket lets go of it.
- **A field on each photograph that counts its uses.** Every save of every list would have to keep it true, and a new field that takes a photograph could be forgotten.

## Consequences

- A photograph takes about a quarter of a second more to add.
- The process is started from its source file. Whatever packs the store for a server has to take that file and `sharp` along (step 18).
- Each photograph that Next.js hasn't resized yet passes through the store's own machine. Step 18 decides whether something stands before it.
- Step 18 has to name the live bucket, and then the rule about "dev" becomes one about where the store runs (LIV-4, LIV-5).
