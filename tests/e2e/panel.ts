import { expect, type Page } from "./fixtures"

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

/** Opens a form of the admin panel, once its scripts run: a press before that does nothing. */
export async function openForm(page: Page, address: string) {
  await page.goto(`/admin/${address}`)
  await expect(page.locator('form[data-form-ready="true"]').first()).toBeVisible()
}

/** What the admin panel says in a message of its own, over the page. */
export const notice = (page: Page, words: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: words }).first()

/** What it says after a save that passed. A product's says what shoppers now see (CAT-10). */
export const success = (page: Page) => notice(page, /successfully|^Saved/)
