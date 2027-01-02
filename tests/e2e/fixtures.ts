import { randomUUID } from "node:crypto"

import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test"

import { adminOf, shopperOf, SLOTS } from "../stack/users.mjs"

export { expect, type Page }

type Users = {
  /** A store owner whom no other case signs in as meanwhile. */
  admin: ReturnType<typeof adminOf>
  /** Another store owner, for a case of two, whom no other case signs in as meanwhile. */
  colleague: ReturnType<typeof adminOf>
  /** A shopper with one order, whom no other case signs in as meanwhile. */
  shopper: ReturnType<typeof shopperOf>
  /** A shopper who has just made an account, with no cart, address or order yet. */
  newShopper: { email: string; password: string }
}

/** Playwright's test, with users to sign in as. */
export const test = base.extend<Users>({
  // Playwright asks for the braces, even of a fixture that needs no other.
  admin: async ({}, give, { parallelIndex }) => give(adminOf(parallelIndex)),
  colleague: async ({}, give, { parallelIndex }) => give(adminOf(SLOTS - 1 - parallelIndex)),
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

const readDiary = async (owner: APIRequestContext) =>
  JSON.parse(
    await (
      await owner.get("/api/products?where[slug][equals]=sky-blue-floral-diary&depth=0")
    ).text(),
    (key, value: unknown) => (key === "id" ? undefined : value)
  ).docs[0]

/** The last number that this worker gave out. */
let given = 0
/**
 * A SKU for another product like the sample diary, which no other case has (CAT-52): past all that are in use, and of
 * the numbers that are this worker's own, since another may ask at the same moment.
 */
export async function ownSku(owner: APIRequestContext) {
  const { craft, itemType } = await readDiary(owner)
  const { sku } = await (
    await owner.get(`/api/products/offer?craft=${craft}&itemType=${itemType}`)
  ).json()
  const { config, parallelIndex } = test.info()
  given = Math.max(given + 1, Number(sku.slice(-3)))
  while (given % config.workers !== parallelIndex) given += 1
  return `KANTHA-DIA-${String(given).padStart(3, "0")}`
}

/**
 * The sample diary as a product of one's own, asked for as the store owner: all of it but for the numbers of its rows,
 * with a SKU of its own.
 */
export async function diaryOf(owner: APIRequestContext) {
  const { createdAt: _, updatedAt: __, variants: ___, ...diary } = await readDiary(owner)
  return { ...diary, sku: await ownSku(owner) }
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
