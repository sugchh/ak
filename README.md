# ArtisanKatha

The store of [ArtisanKatha](https://artisankatha.com), which sells craft pieces from India. It is built on [Payload](https://payloadcms.com) 3 and [Next.js](https://nextjs.org) 16, with Postgres, and the store owner edits everything that a shopper reads in Payload's admin panel.

It will take the place of the store that runs today. It is built one ticket at a time, and most of its pages don't open yet.

| What works                                                                                                                                                                                                        | What comes                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| About and a product's page, in the store's own design, with the header, the phone menu and the footer                                                                                                             | The home, the shop, the cart, the checkout, sign-in, the account and the orders                                         |
| The admin panel, with pages, photographs, products, crafts, item types, prices in rupees, carts, orders and accounts. It says whether shoppers can see a product, and why not. A product is one form and one save | Razorpay, delivery, invoices, emails, the blog and reviews                                                              |
| A page that stays, and says so, when the line drops or the store fails                                                                                                                                            | [The spec](docs/spec/README.md) has every step, and the [issues](https://github.com/sugchh/ak/issues) a ticket for each |

## Run it on your Mac

You need [Docker](https://www.docker.com), Node of the version in `.node-version`, and [pnpm](https://pnpm.io).

1. Install the packages. This switches the git hooks on too.

   ```bash
   pnpm install
   ```

2. Make your settings from the example, and give `PAYLOAD_SECRET` and `PREVIEW_SECRET` values of your own.

   ```bash
   cp .env.example .env
   ```

3. Start the database, which listens on port 5445.

   ```bash
   docker compose up -d
   ```

4. Start the store.

   ```bash
   pnpm dev
   ```

5. Open <http://localhost:3000/admin>, and make the first account. It is the store's admin.
6. Under **Pages**, make a page with the title "About" and publish it. It opens at <http://localhost:3000/about>, and so does <http://localhost:3000> until there is a home.

Photographs stay on your Mac, in `public/media`. To keep them in the development bucket at Cloudflare R2, fill in the four `S3_` settings of `.env` and try them with `pnpm check:bucket`.

## Check it

```bash
pnpm check
```

This is the quick check: format, types, lint, the unit tests, the build and the weight of each page. The slow ones need Docker, and run one at a time:

- `pnpm test:int` tests the data on a real Postgres.
- `pnpm test:e2e` opens the store in a browser, at a phone's and a laptop's width.
- `pnpm test:speed` loads each page on a simulated slow phone.

They use databases and ports of their own, so your `.env` and your data are out of their reach.

## Where things are

| Folder                                                       | What it holds                                                                      |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `src/app/(store)`                                            | The pages of the store, their layout, and its stylesheet `theme.css`               |
| `src/app/(payload)`                                          | The admin panel and the API, as Payload writes them                                |
| `src/components`                                             | The parts that pages are made of                                                   |
| `src/lib`                                                    | What the parts share, and how pages read their data                                |
| `src/collections`, `src/globals`, `src/blocks`, `src/fields` | What the admin panel edits: lists, settings, and the parts of a page               |
| `src/seed`                                                   | The sample products that the tests show, and that will fill a local store          |
| `tests`                                                      | The tests on Postgres, in the browser and for speed, and the store that they start |
| `docs`                                                       | The spec, the decisions, and the notes for whoever builds next                     |

## Work on it

- [AGENTS.md](AGENTS.md) has the rules for whoever writes code here, people and agents.
- [CONSTRAINTS.md](CONSTRAINTS.md) is the bar that every pull request meets, and [CODING_STANDARDS.md](CODING_STANDARDS.md) says what a review looks for.
- [DESIGN.md](DESIGN.md) holds the design's values, and [GLOSSARY.md](GLOSSARY.md) the store's words.
- [docs/adr](docs/adr) says what was decided, and why. [ADR 7](docs/adr/0007-the-store-starts-again-without-the-template.md) says how this repo began.
- [docs/from-ak-labs.md](docs/from-ak-labs.md) lists the code that waits in the old repo for its page.

A change reaches `main` only through a pull request whose check is green.
