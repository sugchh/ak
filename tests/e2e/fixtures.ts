import { randomUUID } from "node:crypto"

import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test"

import { adminOf, shopperOf } from "../stack/users.mjs"

export { expect, type Page }

type Users = {
  /** A store owner whom no other case signs in as meanwhile. */
  admin: ReturnType<typeof adminOf>
  /** A shopper with one order, whom no other case signs in as meanwhile. */
  shopper: ReturnType<typeof shopperOf>
  /** A shopper who has just made an account, with no cart, address or order yet. */
  newShopper: { email: string; password: string }
}

/** Playwright's test, with users to sign in as. */
export const test = base.extend<Users>({
  // Playwright asks for the braces, even of a fixture that needs no other.
  admin: async ({}, give, { parallelIndex }) => give(adminOf(parallelIndex)),
  shopper: async ({}, give, { parallelIndex }) => give(shopperOf(parallelIndex)),
  newShopper: async ({ request }, give) => {
    const account = { email: `${randomUUID()}@test.com`, password: "not-for-production" }
    const answer = await request.post("/api/users", { data: account })
    if (!answer.ok()) throw new Error(`No account was made: ${answer.status()}`)
    await give(account)
  },
})

/** Signs in without the form, for a case that isn't about it. The page has to load after it. */
export const signIn = async (
  page: Page,
  { email, password }: { email: string; password: string }
) => expect(await page.request.post("/api/users/login", { data: { email, password } })).toBeOK()

let given = 0
/**
 * A SKU for another product like the sample diary, which no other case has: each of Playwright's workers has 45 numbers
 * of its own. The store refuses one that is in use (CAT-52).
 */
export const ownSku = () =>
  `KANTHA-DIA-${100 + (test.info().workerIndex % 19) * 45 + (given++ % 45)}`

/**
 * The sample diary as a product of one's own, asked for as the store owner: all of it but for the numbers of its rows,
 * with a SKU of its own.
 */
export async function diaryOf(owner: APIRequestContext) {
  const found = await owner.get("/api/products?where[slug][equals]=sky-blue-floral-diary&depth=0")
  const { docs } = JSON.parse(await found.text(), (key, value: unknown) =>
    key === "id" ? undefined : value
  )
  const { createdAt: _, updatedAt: __, variants: ___, ...diary } = docs[0]
  return { ...diary, sku: ownSku() }
}

/**
 * What a product still needs once it has its name, its lists, a price and a count (CAT-7). Its photographs are the
 * diary's too, since the first in the list of them may be one that another case left without its words.
 */
export async function factsOfDiary(owner: APIRequestContext) {
  const diary = await diaryOf(owner)
  const names = ["photographs", "district", "state", "materials", "included", "stockNature", "sku"]
  const selling = ["gstClass", "hsCode", "parcel"]
  return Object.fromEntries([...names, ...selling].map((name) => [name, diary[name]]))
}

/**
 * The two ways in which a phone's Back closes what is open (lib/close-on-back.ts), and what makes the browser
 * one that goes this way: Chrome has a CloseWatcher, and Safari on an iPhone has only its history.
 */
export const WAYS_BACK = {
  "a history step": (page: Page) =>
    page.addInitScript(() => delete (window as { CloseWatcher?: unknown }).CloseWatcher),
  "a CloseWatcher": () => Promise.resolve(),
}
