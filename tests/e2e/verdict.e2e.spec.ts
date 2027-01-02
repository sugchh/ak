import type { Locator } from "@playwright/test"

import { photograph } from "../stack/photograph.mjs"
import { diaryOf, expect, ownSku, signIn, test, type Page } from "./fixtures"
import { kindOf, saved, word } from "./panel"

// What the admin panel tells the store owner of a product: whether shoppers see it, what it still needs, and where
// that is filled in (CAT-8 to CAT-14). tests/int/told.int.spec.ts has its words, and each case here makes its own
// products, which no other case reads.

test.beforeEach(({ page, admin }) => signIn(page, admin))

/** A product of a name of its own, published, with all that a shopper has to see unless the case says otherwise. */
async function product(page: Page, more: object = {}) {
  const title = `Verdict ${word()}`
  const slug = title.toLowerCase().replace(" ", "-")
  const diary = await diaryOf(page.request)
  const { id } = await saved(page, "products", {
    ...diary,
    title,
    slug,
    ...more,
    _status: "published",
  })
  return { id, title, form: `/admin/collections/products/${id}`, address: `/products/${slug}` }
}
const panelOf = (page: Page) => page.getByRole("region", { name: "What shoppers see" })
/** What holds the focus now, by the id of the field that it is in. */
const focused = (page: Page) =>
  page.evaluate(() => document.activeElement?.closest("[id^=field-]")?.id ?? "nothing")
const publish = (page: Page) => page.getByRole("button", { name: "Publish changes" }).click()

// CAT-10 and CAT-12
test("a product says what it still needs, and a press on each opens its field, whichever tab it is in", async ({
  page,
}) => {
  const title = `Bare ${word()}`
  const { id } = await saved(page, "products", { title, _status: "published" })
  await page.goto(`/admin/collections/products/${id}`)
  const panel = panelOf(page)
  await expect(panel.getByText("Shoppers can’t see this product")).toBeVisible()
  const ways = [
    ["Photographs", "photographs"],
    ["District", "district"],
    ["State", "state"],
    ["Materials", "materials"],
    ["What's included", "included"],
    ["Stock nature", "stockNature"],
    ["Price, ₹", "priceInINR"],
    ["SKU", "sku"],
    ["GST class", "gstClass"],
    ["HS code", "hsCode"],
    ["Weight in grams", "parcel__grams"],
    ["Height in cm", "parcel__height"],
    ["Craft", "craft"],
    ["Item type", "itemType"],
    ["Measurements", "sizes"],
  ] as const
  // From a field in one tab to one in the other, each way, and not in the order of the form.
  for (const [label, field] of [...ways.slice(6), ...ways.slice(0, 6)]) {
    await panel.getByRole("button", { name: `${label}: missing` }).click()
    await expect.poll(() => focused(page), label).toBe(`field-${field}`)
    const input = page.locator(`[id="field-${field}"]`)
    await expect(input, label).toBeInViewport()
  }
})

// Payload puts the side column under the whole form on a small screen, and beside its live preview.
test("the verdict stands over the form wherever it has no room beside it", async ({ page }) => {
  const { form } = await product(page)
  await page.goto(form)
  const title = page.locator("#field-title")
  const top = async (part: Locator) => (await part.boundingBox())!.y
  await expect(panelOf(page).getByText("This product is on sale")).toBeVisible()
  expect(await top(panelOf(page))).toBeCloseTo(await top(title), -2)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(async () => (await top(panelOf(page))) < (await top(title))).toBe(true)
  await expect(panelOf(page)).toBeInViewport()

  await page.setViewportSize({ width: 1280, height: 800 })
  const preview = page.getByRole("button", { name: /Live Preview/ })
  await preview.click()
  await expect(page.locator("iframe#live-preview-iframe")).toBeVisible()
  await expect.poll(async () => (await top(panelOf(page))) < (await top(title))).toBe(true)
  // Payload remembers of each user whether it was open, and this one signs in to other cases too.
  const kept = page.waitForResponse(
    (answer) =>
      answer.url().includes("/payload-preferences/") && answer.request().method() === "POST"
  )
  await preview.click()
  await expect(page.locator("iframe#live-preview-iframe")).toBeHidden()
  await kept
})

// CAT-10 and CAT-11
test("a save says whether the product is on sale, and the panel never says what was true before it", async ({
  page,
  browser,
}) => {
  const { form, address } = await product(page, { priceInINR: 0, hsCode: "" })
  await page.goto(form)
  const panel = panelOf(page)
  await expect(panel.getByRole("button", { name: /Price, ₹: 0, which counts as/ })).toBeVisible()
  await panel.getByRole("button", { name: "HS code: missing" }).click()
  await page.keyboard.type("4820")
  await publish(page)
  await expect(
    page.getByText("Saved, but shoppers can’t see this product: “Price, ₹”: 0, which counts")
  ).toBeVisible()
  await expect(panel.getByRole("button", { name: "HS code" })).toHaveCount(0)
  const shopper = await (await browser.newContext()).newPage()
  expect((await shopper.goto(address))?.status()).toBe(404)

  await panel.getByRole("button", { name: /^Price, ₹/ }).click()
  await page.keyboard.press("ControlOrMeta+A")
  await page.keyboard.type("750")
  await publish(page)
  await expect(page.getByText("Saved. This product is on sale")).toBeVisible()
  await expect(panel.getByText("This product is on sale")).toBeVisible()
  expect((await shopper.goto(address))?.status()).toBe(200)

  // Something else changes it meanwhile, as an order or another tab does, and somebody comes back to this one.
  const id = form.split("/").at(-1)
  const data = { parcel: { grams: 0, length: 26, width: 20, height: 5 } }
  await saved(page, `products/${id}`, data)
  const { promise: isHeld, resolve: answer } = Promise.withResolvers<void>()
  await page.route("**/verdict", async (route) => {
    await isHeld
    await route.continue()
  })
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(panel.getByText("Asking the store what shoppers see…")).toBeVisible()
  await expect(panel.getByText("This product is on sale")).toHaveCount(0)
  answer()
  await expect(panel.getByText("Shoppers can’t see this product")).toBeVisible()
  await expect(panel.getByRole("button", { name: /^Weight in grams: 0/ })).toBeVisible()
  await page.unrouteAll({ behavior: "wait" })

  // While the store doesn't answer, the panel says so, and not what it said last.
  await page.route("**/verdict", (route) => route.abort())
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(panel.getByText("The store didn’t say what shoppers see")).toBeVisible()
  await expect(panel.getByText("Shoppers can’t see")).toHaveCount(0)
  await page.unrouteAll({ behavior: "wait" })
  await panel.getByRole("button", { name: "Ask again" }).click()
  await expect(panel.getByText("Shoppers can’t see this product")).toBeVisible()
})

// CAT-10 to CAT-12, for what Payload edits in a drawer.
test("an option is named by its value, and mended in the drawer that a press opens", async ({
  page,
}) => {
  const name = `size-${word()}`
  const { id: size } = await saved(page, "variantTypes", { name, label: "Size" })
  const { id, form } = await product(page, { enableVariants: true, variantTypes: [size] })
  const options: number[] = []
  for (const label of ["Small", "Large"]) {
    const { id: value } = await saved(page, "variantOptions", {
      label,
      value: label,
      variantType: size,
    })
    const sold = {
      inventory: 2,
      priceInINR: label === "Small" ? 0 : 50000,
      sku: await ownSku(page.request),
    }
    const data = { product: id, options: [value], ...sold, _status: "published" }
    options.push((await saved(page, "variants", data)).id)
  }
  await page.goto(form)
  const panel = panelOf(page).first()
  const reason = panel.getByRole("button", { name: /^Option Small, Price, ₹: 0/ })
  await reason.click()
  const drawer = page.getByRole("dialog").filter({ has: page.locator("#field-priceInINR") })
  await expect.poll(() => focused(page)).toBe("field-priceInINR")
  // The drawer says it of the option, in the same words.
  const own = panelOf(page).last()
  await expect(own.getByRole("button", { name: /^Price, ₹: 0/ })).toBeVisible()
  await page.keyboard.press("ControlOrMeta+A")
  await page.keyboard.type("500")
  await drawer.getByRole("button", { name: "Publish changes" }).click()
  await expect(page.getByText("Saved. This product is on sale")).toBeVisible()
  // The reason goes, and the form that it opened stays until somebody closes it.
  await expect(reason).toHaveCount(0)
  await drawer.getByRole("button", { name: "Close" }).first().click()
  await expect(drawer).toHaveCount(0)
  await expect(panel.getByText("This product is on sale")).toBeVisible()

  for (const option of options)
    await expect(await page.request.delete(`/api/variants/${option}`)).toBeOK()
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(panel.getByRole("button", { name: "Options: missing" })).toBeVisible()
})

/** A whole product that is sold in a size for each of `own`, with what a case gives that option of its own. */
async function inSizes(page: Page, ...own: object[]) {
  const size = await kindOf(page, "Size", ...["Small", "Large"].slice(0, own.length))
  const made = await product(page, { enableVariants: true, variantTypes: [size.id] })
  const options: number[] = []
  for (const [at, more] of own.entries()) {
    const sold = { inventory: 2, priceInINR: 50000, sku: await ownSku(page.request) }
    const held = { options: [size.values[at]], ...sold, ...more, _status: "published" }
    options.push((await saved(page, "variants", { product: made.id, ...held })).id)
  }
  return { ...made, size, options }
}

// CAT-12, CAT-69 and PRD-40: a shopper chooses an option by its value of the product's kind of choice.
test("a product whose options lost their kind of choice is hidden, and a press on each reason opens where it is mended", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const { id, form } = await inSizes(page, {})
  const piece = await kindOf(page, "Blouse piece", "Included")
  await saved(page, `products/${id}`, { variantTypes: [piece.id] })
  await page.goto(form)
  const panel = panelOf(page).first()
  const comeBack = () => page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await panel.getByRole("button", { name: /^Option Small, Variant options: missing/ }).click()
  await expect.poll(() => focused(page)).toBe("field-options")
  const drawer = page.getByRole("dialog").filter({ has: page.locator("#field-priceInINR") })
  await page.keyboard.type("Included")
  await page.keyboard.press("Enter")
  await drawer.getByRole("button", { name: "Publish changes" }).click()
  await expect(page.getByText("Saved. This product is on sale")).toBeVisible()
  await drawer.getByRole("button", { name: "Close" }).first().click()
  await expect(drawer).toHaveCount(0)
  await expect(panel.getByText("This product is on sale")).toBeVisible()

  // The words of a claim stand in the value, which the product's form leads to. It is named by the value that it has now.
  await saved(page, `variantOptions/${piece.values[0]}`, { label: "Silk, included" })
  await comeBack()
  await panel
    .getByRole("button", {
      name: /^Option Silk, included, What its options differ in: says “Silk”/,
    })
    .click()
  await expect.poll(() => focused(page)).toBe("field-variantTypes")
  await page.locator("#field-title").focus()
  await saved(page, `products/${id}`, { variantTypes: [] })
  await comeBack()
  await panel.getByRole("button", { name: "What its options differ in: missing" }).click()
  await expect.poll(() => focused(page)).toBe("field-variantTypes")
})

// CAT-71
test("an option's own form says which row a reason is about, and nothing of its product once the store doesn't", async ({
  page,
}) => {
  const sizes = [
    { measure: "length" },
    { measure: "width", centimetres: 20 },
    { measure: "height" },
  ]
  const { options } = await inSizes(page, { sizes })
  await page.goto(`/admin/collections/variants/${options[0]}`)
  const panel = panelOf(page).first()
  await expect(
    panel.getByRole("button", { name: /^Measurement [13], In cm: missing/ })
  ).toHaveCount(2)
  const weight = page.getByText("The product’s: 450 g")
  await expect(weight).toBeVisible()

  await page.route("**/verdict", (route) => route.abort())
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(panel.getByText("The store didn’t say what shoppers see")).toBeVisible()
  await expect(weight).toHaveCount(0)
  await page.unrouteAll({ behavior: "wait" })
  await panel.getByRole("button", { name: "Ask again" }).click()
  await expect(weight).toBeVisible()
})

// CAT-9
test("a photograph without its words is named by its number and its file, and hides nothing by itself", async ({
  page,
}) => {
  const { photographs } = await diaryOf(page.request)
  const name = `wordless-${word()}.webp`
  const file = { name, mimeType: "image/webp", buffer: await photograph(60) }
  const multipart = { file, _payload: "{}" }
  const { doc } = await (await page.request.post("/api/media", { multipart })).json()
  const { form } = await product(page, { photographs: [photographs[0], { image: doc.id }] })
  await page.goto(form)
  const panel = panelOf(page)
  await expect(panel.getByText("This product is on sale")).toBeVisible()
  await panel
    .getByRole("button", {
      name: `Photograph 2 (${name}), Alt text: missing, so shoppers don’t see`,
    })
    .click()
  await expect.poll(() => focused(page)).toBe("field-alt")
  await page.keyboard.type("The diary's spine")
  await page.getByRole("dialog").locator("#action-save").click()
  await expect(panel.getByRole("button", { name: "Photograph 2" })).toHaveCount(0)
  await expect(panel.getByText("This product is on sale")).toBeVisible()
})

// CAT-13
test("the hidden products are listed with what each needs, and a link opens the field", async ({
  page,
}) => {
  const hidden = await product(page, { hsCode: "", district: "" })
  const shown = await product(page)
  await page.goto("/admin/collections/products?sort=-createdAt")
  const cellOf = (title: string) =>
    page.getByRole("row").filter({ hasText: title }).locator(".cell-verdict")
  await expect(cellOf(shown.title)).toHaveText("On sale")
  await expect(cellOf(hidden.title)).toHaveText("Hidden, for 2 reasons")
  await cellOf(hidden.title).getByRole("link").click()

  await expect(page).toHaveURL(/\/products\/hidden/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hidden from the store")
  const list = page.getByRole("main").or(page.locator(".hidden-products"))
  await expect(list.getByRole("link", { name: shown.title })).toHaveCount(0)
  const row = page.locator(`#product-${hidden.id}`)
  await expect(row.getByRole("link", { name: hidden.title })).toBeVisible()
  await expect(row.getByRole("link", { name: /^District: missing/ })).toBeVisible()
  // In a tab that the form doesn't open by itself.
  await row.getByRole("link", { name: /^HS code: missing/ }).click()
  await expect(page).toHaveURL(new RegExp(`${hidden.form}#field-hsCode`))
  await expect.poll(() => focused(page)).toBe("field-hsCode")
})

test("a shopper opens neither the list of the hidden products nor a verdict", async ({
  page,
  browser,
  newShopper,
}) => {
  const { id } = await product(page, { hsCode: "" })
  const shopper = await (await browser.newContext()).newPage()
  await signIn(shopper, newShopper)
  await shopper.goto("/admin/collections/products/hidden")
  await expect(shopper.getByText("Hidden from the store")).toHaveCount(0)
  expect((await shopper.request.get(`/api/products/${id}/verdict`)).status()).toBe(403)
})

// CAT-8
test("the list narrows to the products without a size of their own, or with one of 0", async ({
  page,
}) => {
  const none = await product(page, { sizes: [] })
  const zero = await product(page, { sizes: [{ measure: "length", centimetres: 0 }] })
  const whole = await product(page)
  await page.goto("/admin/collections/products?sort=-createdAt")
  await page.getByRole("link", { name: "Sold without a size" }).click()
  await expect(page).toHaveURL(/centimetres/)
  const named = (title: string) => page.getByRole("link", { name: title, exact: true })
  await expect(named(whole.title)).toHaveCount(0)
  await expect(named(none.title)).toBeVisible()
  await expect(named(zero.title)).toBeVisible()
  await expect(page.getByRole("row").filter({ hasText: zero.title })).toContainText("On sale")
})

// CAT-14
test("a weight under 20 g asks whether it is in grams, as it is typed", async ({ page }) => {
  const { form } = await product(page)
  await page.goto(`${form}#field-parcel__grams`)
  const weight = page.locator("#field-parcel__grams")
  await expect(weight).toBeFocused()
  const asks = page.locator(".very-light")
  await expect(asks).toHaveCount(0)
  await weight.fill("0.45")
  await expect(asks).toHaveText("This is very light. Is the weight in grams?")
  await weight.fill("20")
  await expect(asks).toHaveCount(0)
  await weight.fill("19")
  await publish(page)
  await expect(page.getByText("Saved. This product is on sale")).toBeVisible()
  await expect(
    panelOf(page).getByRole("button", { name: "Weight in grams: This is very light." })
  ).toBeVisible()
})
