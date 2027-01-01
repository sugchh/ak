// What the browser tests' store holds (tests/stack/store.mjs): the users that a test signs in as, a few
// products for the admin panel, and About with the links around it. The store's own seed stays apart from it:
// that one makes no customer and no order (CAT-41), and these tests need both. Payload pushes its tables into the
// empty database as it starts here, which it never does in production.
import config from "@payload-config"
import { getPayload } from "payload"

import { addCatalogue } from "@/seed/add-catalogue"

import { photograph } from "./photograph.mjs"
import { listsFor, optionOf, productCalled } from "./product"
import { heading, line, linkTo, list, richText, say } from "./rich-text"
import { adminOf, shopperOf, SLOTS } from "./users.mjs"

const payload = await getPayload({ config })
// No store runs yet, so there is no page to draw again.
const context = { disableRevalidate: true }

async function savePhotograph(hue: number, alt: string) {
  const data = await photograph(hue)
  const file = { name: `${hue}.webp`, data, mimetype: "image/webp", size: data.length }
  return payload.create({ collection: "media", data: { alt }, file, context })
}

const image = await savePhotograph(28, "Test Image")
// All that a shopper has to see of a product, so that each one here is on sale.
const lists = { ...(await listsFor(payload)), photographs: [{ image: image.id }] }

const categories = new Map<string, number>()
for (const title of ["Textiles", "Jewellery"]) {
  const data = { title, slug: title.toLowerCase() }
  const { id } = await payload.create({ collection: "categories", data, context })
  categories.set(title, id)
}
const of = (title: string) => categories.get(title)!

const apron = await payload.create({
  collection: "products",
  data: productCalled("Apron", { ...lists, priceInINR: 300000, category: of("Textiles") }),
  context,
})
await payload.create({
  collection: "products",
  data: productCalled("Test Product", { ...lists, category: of("Jewellery") }),
  context,
})
// A product as a shopper meets one, from the store's own sample data: the page of a product shows it.
await addCatalogue(payload)

for (let slot = 0; slot < SLOTS; slot += 1) {
  // The first user of a store is its admin, whoever it is.
  await payload.create({ collection: "users", data: { ...adminOf(slot), roles: ["admin"] } })
  const { order, ...shopper } = shopperOf(slot)
  const customer = await payload.create({
    collection: "users",
    data: { ...shopper, roles: ["customer"] },
  })
  const { id } = await payload.create({
    collection: "orders",
    data: {
      customer: customer.id,
      amount: 300000,
      currency: "INR",
      status: "processing",
      items: [{ product: apron.id, quantity: 1 }],
    },
  })
  if (id !== order) throw new Error(`The order of ${shopper.email} is ${id}, not ${order}`)
}

// A page that no step has built a place for yet, so a link to it shows nowhere.
const careNotes = await payload.create({
  collection: "pages",
  data: {
    title: "Care notes",
    slug: "care-notes",
    _status: "published",
    hero: { type: "none" },
    layout: [{ blockType: "content" }],
  },
  context,
})
/**
 * An address for a link that a case presses. The store has no page but About yet, and it takes About with a
 * category in its address for another page (components/layout/page-change.tsx), so such a press changes the page.
 */
const pageOf = (category: number) => `/about?category=${category}`
// About as AboutLaptop and AboutPhone draw it, then a block of words and a notice of the kinds that a page may
// also hold: older cases read their long words, their addresses and their link.
const prints: number[] = []
for (const [hue, alt] of [
  [10, "A necklace of red beads"],
  [60, "A brass pendant"],
  [110, "An embroidered case"],
  [160, "A brass elephant"],
  [210, "A cream saree"],
  [260, "A pen holder"],
] as const) {
  prints.push((await savePhotograph(hue, alt)).id)
}
const about = await payload.create({
  collection: "pages",
  data: {
    title: "About the stall",
    slug: "about",
    _status: "published",
    hero: {
      type: "photographs",
      greeting: "Namaskar!",
      richText: richText(
        line(
          say(
            "We sell pieces from the crafts of India, starting with West Bengal, and send them almost everywhere in the country."
          )
        )
      ),
      links: [{ link: { type: "custom", label: "See what’s new", url: pageOf(1) } }],
      photographs: prints,
    },
    layout: [
      {
        blockType: "band",
        heading: "Who runs the stall",
        richText: richText(
          line(
            say(
              "ArtisanKatha is a project of Nanritam. It helps artisans from different regions of India earn a decent livelihood by selling their crafts."
            )
          ),
          line(
            say(
              "Nanritam is an NGO founded in 2002. It began with weekend eye camps in a remote part of West Bengal, and today it runs an eye hospital and a school there."
            )
          ),
          line(say("SPECTRA, under Nanritam, sells you the pieces and writes your invoice."))
        ),
      },
      {
        blockType: "statements",
        heading: "How the stall works",
        statements: [
          {
            icon: "hand",
            title: "Bought from the makers",
            text: "We buy every piece from the people who make it, or from those who work with them.",
          },
          {
            icon: "camera",
            title: "Photographed as it is",
            text: "We take every photograph ourselves. Each one shows the piece, or the batch it comes from.",
          },
          {
            icon: "box",
            title: "Wrapped and boxed",
            text: "Each piece goes out wrapped in paper, packed in a card box.",
          },
        ],
      },
      {
        blockType: "content",
        columns: [
          {
            size: "half",
            richText: richText(
              heading("h2", "Handembroidered tablecloths"),
              line(
                say("Each piece comes from a workshop that we know by name. We pay when we buy, "),
                say("never once it has sold", 1),
                say(", and we write down who made it, where, and with what. Read our "),
                linkTo("care notes", pageOf(6)),
                say(" before you wash a saree.")
              ),
              line(
                say("We hold "),
                say("24", 1),
                say(
                  " pieces for the fair, which is open from 1 to 5 January 2027. What you buy there and can't carry comes to you in 5–7 days."
                )
              )
            ),
          },
          {
            size: "half",
            richText: richText(
              heading("h2", "Cast metal"),
              line(
                say(
                  "Write to asha.of.the.stall@example.com, or call us on +91 98765 43210. You can "
                ),
                linkTo("send an email", "mailto:asha@example.com"),
                say(" from here, or ring "),
                linkTo("+91 98765 43210", "tel:+919876543210"),
                say(".")
              ),
              list("Cotton and silk", "Brass and bell metal", "Clay, wood and grass")
            ),
          },
        ],
      },
      {
        blockType: "banner",
        style: "info",
        content: richText(line(say("We answer every message ourselves, in the order they come."))),
      },
    ],
  },
  context,
})

// A product that is sold as options, each with stock of its own.
const colour = await payload.create({
  collection: "variantTypes",
  data: { name: "colour", label: "Colour" },
})
const colours = new Map<string, number>()
for (const label of ["Red", "Blue"]) {
  const data = { label, value: label.toLowerCase(), variantType: colour.id }
  colours.set(label, (await payload.create({ collection: "variantOptions", data, context })).id)
}
const withOptions = await payload.create({
  collection: "products",
  // What is left of it is counted for each option, and not here.
  data: productCalled("Test Product With Variants", {
    ...lists,
    category: of("Jewellery"),
    inventory: 0,
    enableVariants: true,
    variantTypes: [colour.id],
  }),
  context,
})
for (const option of colours.values()) {
  await payload.create({
    collection: "variants",
    data: optionOf(withOptions.id, [option], { inventory: 50 }),
    context,
  })
}

const typed = (label: string, url: string) => ({ link: { type: "custom" as const, label, url } })
const chosen = (label: string, relationTo: "pages" | "categories", value: number) => ({
  link: { type: "reference" as const, label, reference: { relationTo, value } },
})
// The shop's pages come with their steps, so a link to the shop or to a category shows nowhere yet.
const shopLinks = [
  typed("The shop", "/shop"),
  typed("All pieces", pageOf(1)),
  typed("Textiles", pageOf(2)),
  typed("Home and living", pageOf(3)),
  typed("Jewellery", pageOf(4)),
  chosen("Jewellery, by its category", "categories", categories.get("Jewellery")!),
  chosen("About the stall", "pages", about.id),
]
await payload.updateGlobal({
  slug: "header",
  data: {
    announcement: [
      { sentence: "Cash on delivery on orders up to ₹5,000" },
      { sentence: "Free delivery from ₹1,500" },
    ],
    links: shopLinks,
    menuLinks: shopLinks,
    helpLinks: [
      { ...typed("Where's my order?", pageOf(5)), icon: "order" },
      { ...typed("Delivery and returns", "/policies/delivery-and-returns"), icon: "delivery" },
    ],
  },
  context,
})
await payload.updateGlobal({
  slug: "footer",
  data: {
    columns: [
      { heading: "Help", links: [typed("Where's my order?", pageOf(5))] },
      // A case of admin.e2e.spec.ts changes the last of these, and no other case reads it.
      {
        heading: "The stall",
        links: [chosen("About the stall", "pages", about.id), typed("New this week", pageOf(7))],
      },
      { heading: "The fair", links: [typed("Fair dates", "/fair-dates")] },
    ],
    legalLinks: [chosen("Care notes", "pages", careNotes.id), typed("Terms of sale", pageOf(6))],
  },
  context,
})

await payload.destroy()
process.exit(0)
