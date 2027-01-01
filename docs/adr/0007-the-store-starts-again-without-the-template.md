# The store starts again without the template

The store was being built inside Payload's e-commerce template, and replaced it page by page ([ADR 6](0006-two-frames-until-the-template-is-gone.md)). After the frame and About, two designs, two stylesheets and two sets of rules stood side by side, and some 160 files of the template told a reader nothing about this store. On 1 January 2027 the store owner, who is learning to build it, said that the template had become very confusing, and asked for a new repo with only what the store needs.

So this repo began with the store's own files from [`sugchh/ak-labs`](https://github.com/sugchh/ak-labs) at commit `e65d706`: its frame, About, what keeps a page when the line drops, the admin panel, the shop plugin's data, the tests, and every standard. The template's pages, blocks, seed and packages stayed there, and so did Stripe and the form builder. [From ak-labs](../from-ak-labs.md) lists what of the store's own work stayed with them, and which ticket fetches it.

## Considered options

- **Clean the old repo**, and delete the template there in one pull request. The tickets would keep their numbers, and the code its history. But each look into the past, and each older branch, would still lead to the template.
- **Go on replacing it page by page**, as the spec planned. Every page would have opened meanwhile, in the template's design, and every later step would have met the two frames again.
- **Keep the template's pages beside the store for reference.** They aren't needed for it: a look comes from the design canvas, and behaviour from the old store ([the spec](../spec/README.md)).

## Consequences

- The home, the shop, a product, the cart, the checkout, sign-in, the account and the orders don't open until their tickets build the store's own. `/` leads to About until ticket #18.
- A link shows only while its page exists, so the header shows few of its links, and no Sign in, until those steps.
- One frame holds every page. The design's lint and the strict types hold every file, with no list of exceptions.
- Payload's shop plugin stays, for products, options, carts, orders, addresses and accounts. Its own template on GitHub still shows how the plugin is used: `AGENTS.md` says where it is. Nothing of its looks or its pages comes in from there.
- The tickets were copied here. #1 to #55 kept their numbers, and #74 to #84 became #56 to #66, since pull requests had taken the numbers between.
