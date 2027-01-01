import { expect, type Page, test } from "../fixtures"

// How the store answers an address that a shopper types or keeps: one that names nothing, and one with a
// character that no page can hold.

/** The first answer to an address, before any redirect of it is followed. */
const answerTo = (page: Page, address: string) => page.request.get(address, { maxRedirects: 0 })

// FRM-31
test("an address that names nothing answers 404", async ({ page }) => {
  for (const address of [
    "/no-such-page",
    "/products/no-such-piece",
    "/shop/no-such-kind",
    "/a/b",
  ]) {
    expect((await answerTo(page, address)).status(), address).toBe(404)
  }
})

// FRM-40. Postgres refuses the character in any text. nul.int.spec.ts sends it in the forms.
test("a NUL character in an address is no server error", async ({ page }) => {
  for (const address of [
    "/%00",
    "/about%00",
    "/About%00",
    "/products/sky%00",
    "/orders/1%00",
    "/a/%00",
  ]) {
    expect((await answerTo(page, address)).status(), address).toBe(404)
  }
  await page.goto("/no%00such-page")
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible()
  await page.goto("/about?category=%00")
  await expect(page.getByRole("heading", { level: 1, name: "About the stall" })).toBeVisible()
})
