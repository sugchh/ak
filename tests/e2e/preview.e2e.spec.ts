import { expect, signIn, test } from "./fixtures"
import { addressOf, openPreview, word } from "./panel"

// CAT-61: the page beside its form follows what is typed within two seconds. It is measured with the machine to itself,
// by a project of its own (playwright.config.ts), since the other cases would be measured with it. And it is measured by
// the browser's clock: Playwright looks for words at pauses of up to a second, and would count the pause too. What else
// a draft does on that page is in admin.e2e.spec.ts.
test("the page beside its form follows what is typed within two seconds", async ({
  page,
  admin,
}) => {
  await signIn(page, admin)
  const { address } = await addressOf(page, "pages", "about")
  const published = await (await page.request.get(`${address}?depth=0`)).json()
  /** Takes away whatever draft stands over the page. */
  const bringBack = async () =>
    expect(await page.request.patch(`${address}?depth=0`, { data: published })).toBeOK()
  await bringBack()

  const { preview } = await openPreview(page, "about")
  await page
    .locator(".tabs-field__tab-button")
    .filter({ hasText: /^Content/ })
    .click()
  await page.locator("#layout-row-3 .rich-text-lexical p").last().click()
  await page.keyboard.press("End")
  const added = ` Also on Sundays, ${word()}.`
  // Each of the two pages notes its moment by itself.
  const typed = await page.evaluateHandle((letters) => {
    const { promise: at, resolve } = Promise.withResolvers<number>()
    let left = letters
    addEventListener("keydown", () => (left -= 1) === 0 && resolve(Date.now()), true)
    return { at }
  }, added.length)
  const seen = await preview.getByRole("main").evaluateHandle((main, words) => {
    const { promise: at, resolve } = Promise.withResolvers<number>()
    const look = () => main.textContent.includes(words) && resolve(Date.now())
    new MutationObserver(look).observe(main, {
      subtree: true,
      childList: true,
      characterData: true,
    })
    return { at }
  }, added.trim())
  await page.keyboard.type(added)
  const took = (await seen.evaluate(({ at }) => at)) - (await typed.evaluate(({ at }) => at))
  expect(took, "milliseconds from the last letter").toBeLessThan(2_000)
  await bringBack()
})
