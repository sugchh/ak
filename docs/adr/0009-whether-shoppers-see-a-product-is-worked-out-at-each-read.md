# Whether shoppers see a product is worked out at each read

A published product shows only when it is complete (CAT-7), and the admin panel never describes an older state (CAT-11). Half of what decides it changes without a save of the product: the words of a photograph, the price of an option, what a material backs, a craft that is deleted. An order takes stock off in the database itself, with no hook of Payload's.

- **One pure function holds the rules** (`src/lib/verdict.ts`). It takes a product with all that it is chosen from, and gives each reason with the field that it leads to. The pages, Payload's API, the links of the frame, the form, the list and the list of hidden products all ask it.
- **No verdict is kept in the database.** `src/lib/data/verdicts.ts` judges every published product at once, from one moment of the database, and remembers the result in memory with the state of the tables that it was read from. Each later read asks Postgres for that state again, and takes what is remembered only while it is the same.
- **The state is the sum of Postgres's own row versions**, by `xmin` and `ctid`, over every table of those lists. Payload, the shop plugin, a cascade of a deletion and somebody's own SQL all leave a new version, so none of them can change a product unseen.
- **A shopper's read takes the numbers of the products that are shown**, as the condition that Payload's access rules ask for, beside published and not in the trash.

Measured with 500 products: 160 ms to judge them all, after a change, and 4 ms to see that nothing has changed. With 73 it is 30 ms and 2 ms.

## Considered options

- **A verdict kept on the product by hooks.** It goes stale by whatever has no hook, by two changes at one moment that each read the other's old half, and by a release that changes a rule.
- **The rules as a condition of the database.** The claims read the words of a text against what the product's materials back, which no condition of Payload's can say. Two forms of the rules would part.
- **Judging at every read, and remembering nothing.** It is right by itself, and every part of every page would wait for it.

## Consequences

- A new rule that reads another list adds that list to `LISTS` in `verdicts.ts`. Its tables follow by their names.
- A list that decides what is shown has the frame drawn again after a change, as the products do (`hooks/redrawFrame.ts`).
- A change that reads products in its own transaction sees what it has done so far, and remembers nothing for the others.
