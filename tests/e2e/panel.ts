import { randomUUID } from "node:crypto"

import type { Request } from "@playwright/test"

import { lettersOf } from "../stack/product"
import { expect, test, type Page } from "./fixtures"

type Kept = { id: number; slug: string; updatedAt: string } & Record<string, unknown>

/** Saves something as the store owner who is signed in, without a form, and gives it as it is kept. */
export async function saved(page: Page, route: string, data: object): Promise<Kept> {
  const isNew = !/\/\d+(\?|$)/.test(route) && !route.startsWith("globals/")
  const address = `/api/${route}`
  const answer = isNew
    ? await page.request.post(address, { data })
    : route.startsWith("globals/")
      ? await page.request.post(address, { data })
      : await page.request.patch(address, { data })
  expect(answer.ok(), await answer.text()).toBe(true)
  const body = await answer.json()
  return body.doc ?? body.result
}

/** A kind of choice that a product's options differ in, such as Size, and the numbers of its values in their order. */
export async function kindOf(page: Page, label: string, ...values: string[]) {
  const { id } = await saved(page, "variantTypes", { label, name: `kind-${word()}` })
  const made: number[] = []
  for (const value of values)
    made.push((await saved(page, "variantOptions", { label: value, value, variantType: id })).id)
  return { id, values: made }
}

/** Opens a form of the admin panel, once its scripts run: a press before that does nothing. */
export async function openForm(page: Page, address: string) {
  await page.goto(`/admin/${address}`)
  await expect(page.locator('form[data-form-ready="true"]').first()).toBeVisible()
}

/** A document of a list by its name in the address, and where Payload's API has it. */
export async function addressOf(page: Page, collection: string, slug: string) {
  const found = await page.request.get(`/api/${collection}?where[slug][equals]=${slug}&depth=1`)
  const [doc] = (await found.json()).docs
  return { doc, address: `/api/${collection}/${doc.id}` }
}

/** Opens the live preview of a page beside its form. The list of pages may hold it on a later page of its own. */
export async function openPreview(page: Page, slug: string) {
  const { doc, address } = await addressOf(page, "pages", slug)
  await page.goto(`/admin/collections/pages/${doc.id}`)
  const frame = page.locator("iframe#live-preview-iframe")
  // The form stands in the page before its scripts run, and a press so early does nothing.
  await expect(async () => {
    if (!(await frame.isVisible())) await page.getByRole("button", { name: "Live Preview" }).click()
    await expect(frame).toBeVisible({ timeout: 2_000 })
  }).toPass()
  const preview = frame.contentFrame()
  // A draft over the page may have another title.
  await expect(preview.getByRole("heading", { level: 1 })).toBeVisible()
  return { doc, address, preview }
}

/** Eight letters and digits that no other case has, for a name or an address. */
export const word = () => randomUUID().slice(0, 8)

/** The field for the title, in the form that is open. */
export const title = (page: Page) => page.locator("input#field-title")

/** Chooses a document in a field of the form, by its name. */
export async function choose(page: Page, field: string, name: string) {
  const select = page.locator(`#field-${field}`)
  await select.locator("input").first().fill(name)
  await select.locator(".rs__option").getByText(name, { exact: true }).click()
  await expect(select).toContainText(name)
}

/** What the admin panel says in a message of its own, over the page. */
export const notice = (page: Page, words: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: words }).first()

/** What it says after a save that passed. A product's says what shoppers now see (CAT-10). */
export const success = (page: Page) => notice(page, /successfully|^Saved/)

let last = 0
/**
 * Three capitals for the code of an item type, or for the end of a craft's word, which no other case has (CAT-52): the
 * time in half seconds, of which each of Playwright's workers has its own.
 */
export function ownCode(): string {
  const { config, parallelIndex } = test.info()
  const now = Math.floor(Date.now() / 500) * config.workers + parallelIndex
  last = now > last ? now : last + config.workers
  return lettersOf(last)
}

/** Whether the form asks the store about its fields, as it does a moment after each change. */
export const isQuestion = (request: Request) =>
  request.method() === "POST" && Boolean(request.postData()?.includes('"form-state"'))
/** The store's answer once the form has asked about fields that hold these words. */
export const answerAbout = (page: Page, words: string) =>
  page.waitForResponse(
    (answer) => isQuestion(answer.request()) && answer.request().postData()!.includes(words)
  )
