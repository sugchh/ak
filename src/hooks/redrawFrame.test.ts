// @vitest-environment node
import configPromise from "@payload-config"
import { expect, it } from "vitest"

import * as redraws from "./redrawFrame"

// A page is kept for up to an hour, so what it shows of a list or a setting stays old until the hooks of that one
// have it drawn again (CAT-64). A new one fails here until it has them, or until it is said why it needs none.
const NEEDS_NONE = {
  addresses: "a shopper's own, which no page that is kept shows",
  carts: "a shopper's own",
  orders: "a shopper's own",
  transactions: "a shopper's own",
  users: "a shopper's own",
  changes: "read in the admin panel alone",
  oldAddresses: "asked for at each visit to an address that no product has",
  // The product's page is drawn at each visit. Once a step keeps it, these four take the hooks (step 5).
  makingMethods: "shown on the product's page alone",
  materials: "shown on the product's page alone",
  variantOptions: "shown on the product's page alone",
  variantTypes: "shown on the product's page alone",
  "payload-kv": "Payload's own",
  "payload-locked-documents": "Payload's own",
  "payload-migrations": "Payload's own",
  "payload-preferences": "Payload's own",
}

type Kept = Readonly<{ slug: string; hooks: Readonly<Record<string, unknown>> }>
const ours: unknown[] = Object.values(redraws)
/** Those of them that have no hook of redrawFrame.ts after that. */
const without = (event: string, kept: readonly Kept[]) =>
  kept
    .filter(({ hooks }) => ![hooks[event]].flat().some((hook) => ours.includes(hook)))
    .map(({ slug }) => slug)
    .sort()
const needNone = Object.keys(NEEDS_NONE).sort()

it("each list and setting has the pages drawn again after a change, or a reason not to", async () => {
  const { collections, globals } = await configPromise
  expect(without("afterChange", [...collections, ...globals])).toEqual(needNone)
})

it("each list has them drawn again after a deletion too", async () => {
  const { collections } = await configPromise
  const lists: string[] = collections.map(({ slug }) => slug)
  expect(without("afterDelete", collections)).toEqual(
    needNone.filter((slug) => lists.includes(slug))
  )
})
