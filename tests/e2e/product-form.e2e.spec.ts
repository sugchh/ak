import { photograph } from "../stack/photograph.mjs"
import { diaryOf, expect, ownSku, signIn, test, type Page } from "./fixtures"
import {
  answerAbout,
  choose,
  kindOf,
  openForm,
  ownCode,
  saved,
  success,
  title,
  word,
} from "./panel"

// How the store owner fills in a product in one form, and sells it with one save (step 2, CAT-15 to CAT-20, CAT-24,
// CAT-27, CAT-28, CAT-52 and CAT-53). Each case has products of its own.

test.beforeEach(({ page, admin }) => signIn(page, admin))

const sku = (page: Page) => page.locator("input#field-sku")
const address = (page: Page) => page.locator("input#field-slug")
const publish = (page: Page) => page.locator("#action-save").click()
const tab = (page: Page, name: string) =>
  page.locator(".tabs-field__tab-button").filter({ hasText: name }).first().click()

/** A craft and an item type that no other case has products of. */
async function lists(page: Page) {
  const name = word()
  const code = ownCode()
  const craft = { title: `Craft ${name}`, skuWord: `C${code}`, place: "Birbhum", summary: "One." }
  const itemType = { title: `Type ${name}`, plural: "types", skuCode: code }
  const made = { ...craft, slug: `craft-${name}`, thread: "running_stitch", _status: "published" }
  return {
    craft: (await saved(page, "crafts", made)).id,
    itemType: (await saved(page, "itemTypes", { ...itemType, slug: `type-${name}` })).id,
    names: { craft: craft.title, itemType: itemType.title },
    start: `C${code}-${code}`,
  }
}
const kept = async (page: Page, id: number) =>
  (await page.request.get(`/api/products/${id}?depth=0&draft=true`)).json()

// The ticket's own words: a new product goes on sale with one save (CAT-15, CAT-17 to CAT-19).
test("a new product goes on sale with one save of one form", async ({ page, browser }) => {
  test.setTimeout(120_000)
  const made = await lists(page)
  const name = `Indigo Runner ${word()}`
  const saves: string[] = []
  page.on("request", (request) => {
    const { pathname } = new URL(request.url())
    if (request.method() !== "GET" && /^\/api\/(products|variants)/.test(pathname))
      saves.push(`${request.method()} ${pathname}`)
  })
  await openForm(page, "collections/products/create")
  await title(page).fill(name)
  const slug = name.toLowerCase().replaceAll(" ", "-")
  await expect(address(page)).toHaveValue(slug)
  await choose(page, "craft", made.names.craft)
  await choose(page, "itemType", made.names.itemType)
  await expect(sku(page)).toHaveValue(`${made.start}-001`)

  await page.getByRole("button", { name: "Add Photograph" }).click()
  await page.getByRole("button", { name: "Create New", exact: true }).click()
  const drawer = page.locator("dialog.doc-drawer")
  const file = { name: `${slug}.webp`, mimeType: "image/webp", buffer: await photograph(200) }
  await drawer.locator('input[type="file"]').setInputFiles(file)
  await drawer.locator("input#field-alt").fill("The runner, spread out")
  await drawer.locator("#action-save").click()
  await expect(drawer).toHaveCount(0)

  await tab(page, "Facts")
  await page.locator("input#field-district").fill("Birbhum")
  await choose(page, "state", "West Bengal")
  await choose(page, "materials", "Textile")
  await page.getByRole("button", { name: "Add Item" }).click()
  await page.locator("input#field-included__0__item").fill("runner")
  // A size is in centimetres, and nobody types a unit (CAT-18).
  await page.getByRole("button", { name: "Add Measurement" }).click()
  await expect(page.getByLabel("In cm", { exact: true })).toBeVisible()
  await choose(page, "sizes__0__measure", "Length")
  await page.getByLabel("In cm", { exact: true }).fill("180")

  await tab(page, "Price, stock and parcel")
  await page.getByLabel("Price, ₹").fill("1,499")
  // It is counted from the start (CAT-18).
  const count = page.locator("input#field-inventory")
  await expect(count).toHaveValue("0")
  await count.fill("2")
  await choose(page, "stockNature", "Small batch")
  for (const [label, typed] of [
    ["Weight in grams", "450"],
    ["Length in cm", "30"],
    ["Width in cm", "20"],
    ["Height in cm", "5"],
    ["HS code", "6304"],
  ] as const)
    await page.getByLabel(label, { exact: true }).fill(typed)
  await choose(page, "gstClass", "5%")

  await publish(page)
  await expect(page.getByText("Saved. This product is on sale")).toBeVisible()
  expect(saves).toEqual(["POST /api/products"])
  const shopper = await (await browser.newContext()).newPage()
  expect((await shopper.goto(`/products/${slug}`))?.status()).toBe(200)
  await expect(shopper.getByRole("heading", { level: 1 })).toHaveText(name)
  await expect(shopper.getByRole("main")).toContainText("₹1,499")
})

// CAT-19
test("the SKU follows the craft and the item type until somebody types one, and keeps to its shape", async ({
  page,
}) => {
  const [first, second] = [await lists(page), await lists(page)]
  await openForm(page, "collections/products/create")
  await title(page).fill(`Numbered ${word()}`)
  await choose(page, "craft", first.names.craft)
  await expect(sku(page)).toHaveValue("")
  await choose(page, "itemType", first.names.itemType)
  await expect(sku(page)).toHaveValue(`${first.start}-001`)
  await choose(page, "craft", second.names.craft)
  const mixed = `${second.start.split("-")[0]}-${first.start.split("-")[1]}`
  await expect(sku(page)).toHaveValue(`${mixed}-001`)

  await sku(page).fill("RUNNER 12")
  const field = page.locator(".field-type.text").filter({ has: sku(page) })
  await expect(field.getByRole("button", { name: `Use ${mixed}-001` })).toBeVisible()
  await publish(page)
  await expect(
    field.getByText("Type it as CRAFT-TYPE-NNN, in capitals, such as KANTHA-SAR-001.")
  ).toBeVisible()
  await expect(sku(page)).toHaveValue("RUNNER 12")
  await field.getByRole("button", { name: `Use ${mixed}-001` }).click()
  await expect(sku(page)).toHaveValue(`${mixed}-001`)
  await publish(page)
  await expect(page.getByText(/^Saved, but shoppers can’t see/)).toBeVisible()
})

test("a new option has the next SKU of its product's craft and item type, and asks for nothing at Esc", async ({
  page,
}) => {
  const { craft, itemType, start } = await lists(page)
  const size = await saved(page, "variantTypes", { name: `size-${word()}`, label: "Size" })
  const { id } = await saved(page, "products", {
    ...{ title: `In sizes ${word()}`, craft, itemType },
    ...{ enableVariants: true, variantTypes: [size.id] },
  })
  await openForm(page, `collections/products/${id}`)
  await expect(sku(page)).toHaveCount(0)
  await tab(page, "Price, stock and parcel")
  await page
    .locator("#field-variants")
    .getByRole("button", { name: /Create new/i })
    .click()
  const drawer = page.locator("dialog.doc-drawer")
  await expect(drawer.locator("input#field-sku")).toHaveValue(`${start}-001`)
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
})

/** A whole product that is sold in two sizes, the second with `own`. It gives the number of each. */
async function inTwoSizes(page: Page, own: object) {
  const size = await kindOf(page, "Size", "Small", "Large")
  const title = `Basket ${word()}`
  const { id: product } = await saved(page, "products", {
    ...(await diaryOf(page.request)),
    ...{ title, slug: title.toLowerCase().replace(" ", "-"), _status: "published" },
    ...{ enableVariants: true, variantTypes: [size.id] },
  })
  const made: number[] = []
  for (const [at, value] of size.values.entries()) {
    const sold = { inventory: 2, priceInINR: 50000, sku: await ownSku(page.request) }
    const held = { ...sold, ...(at === 1 && own) }
    const option = { product, options: [value], ...held, _status: "published" }
    made.push((await saved(page, "variants", option)).id)
  }
  const [small = 0, large = 0] = made
  return { product, small, large }
}

// CAT-71
test("an option's form says under each empty field what holds, as it is emptied and as the product changes", async ({
  page,
}) => {
  const own = { sizes: [{ measure: "length", centimetres: 30 }] }
  const { product, small, large } = await inTwoSizes(page, own)
  const field = (name: string) =>
    page
      .locator(".field-type")
      .filter({ has: page.locator(`label[for="field-${name}"]`) })
      .last()
  const grams = page.locator("#field-parcel__grams")
  await openForm(page, `collections/variants/${small}`)
  for (const [name, holds] of [
    ["parcel__grams", "The product’s: 450 g"],
    ["parcel__length", "The product’s: 26 cm"],
    ["parcel__width", "The product’s: 20 cm"],
    ["parcel__height", "The product’s: 5 cm"],
  ] as const)
    await expect(field(name), name).toContainText(holds)
  const sizes = page.locator("#field-sizes")
  const included = page.locator("#field-included")
  await expect(sizes).toContainText("The product’s: Length 21 cm, Width 15 cm")
  await expect(included).toContainText("The product’s: One diary.")
  await expect(field("notIncluded")).toContainText("The product’s: pencils, pencil sharpener, vase")
  const asks = page.getByRole("button", {
    name: "Measurements: the product’s, while another option has its own. Are they right for this one too?",
  })
  await expect(asks).toBeVisible()

  // What is typed holds, and what is taken out again is the product's once more.
  await grams.fill("620")
  await expect(field("parcel__grams")).not.toContainText("The product’s")
  await grams.fill("")
  await expect(field("parcel__grams")).toContainText("The product’s: 450 g")
  // What's included goes with what isn't, so neither is taken from the product then (CAT-70).
  await field("notIncluded").locator("input").first().fill("fall")
  await page.keyboard.press("Enter")
  await expect(included).toContainText("it needs its own “What’s included” too")
  await expect(field("notIncluded")).not.toContainText("The product’s")
  await included.getByRole("button", { name: "Add Item" }).click()
  await expect(included).not.toContainText("it needs its own")

  // The product changes in another tab, and somebody comes back to this one.
  await saved(page, `products/${product}`, { parcel: { grams: 480, height: null } })
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(field("parcel__grams")).toContainText("The product’s: 480 g")
  await expect(field("parcel__height")).toContainText("The product has none either.")

  await openForm(page, `collections/variants/${large}`)
  await expect(field("parcel__grams")).toContainText("The product’s: 480 g")
  await expect(sizes).not.toContainText("The product’s")
  await expect(asks).toHaveCount(0)

  // A new one says so from the start, in its drawer over the product's form.
  await openForm(page, `collections/products/${product}`)
  await tab(page, "Price, stock and parcel")
  const options = page.locator("#field-variants")
  await options.getByRole("button", { name: /^(Add|Create) new/i }).click()
  await expect(page.locator("dialog.doc-drawer")).toContainText("The product’s: 480 g")
})

// CAT-69
test("a product takes one kind of choice, and says what options are for where it is sold as options", async ({
  page,
}) => {
  const { product } = await inTwoSizes(page, {})
  const label = `Lid ${word()}`
  await kindOf(page, label)
  await openForm(page, `collections/products/${product}`)
  await tab(page, "Price, stock and parcel")
  await expect(page.getByText("another colour or pattern is a product of its own")).toBeVisible()
  const kinds = page.locator("#field-variantTypes")
  await choose(page, "variantTypes", label)
  await publish(page)
  const words = "The options of a product differ in one thing alone, such as Size."
  await expect(page.getByText(words).first()).toBeVisible()
  // Nothing that was chosen is gone, and the product is saved once one of the two is taken away.
  await expect(kinds.locator(".rs__multi-value")).toHaveCount(2)
  await kinds.locator(".rs__multi-value").last().locator(".multi-value-remove").click()
  await expect(kinds.locator(".rs__multi-value")).toHaveCount(1)
  await publish(page)
  await expect(page.getByText("Saved. This product is on sale")).toBeVisible()
})

// CAT-15 and CAT-19: a craft saves itself as a draft after the first letters of its name, before it has its word.
test("a craft that is made over the product's form gives the product its SKU, once it has its word", async ({
  page,
}) => {
  const { names, start } = await lists(page)
  const [name, code] = [word(), ownCode()]
  await openForm(page, "collections/products/create")
  await title(page).fill(`Of a new craft ${name}`)
  await choose(page, "itemType", names.itemType)
  await page
    .locator("#field-craft")
    .getByRole("button", { name: /Add new/i })
    .click()
  const drawer = page.locator("dialog.doc-drawer")
  await drawer.locator("input#field-title").fill(`New craft ${name}`)
  await expect(page.locator("#field-craft")).toContainText(`New craft ${name}`)
  await drawer.locator("input#field-skuWord").fill(`n${code}`)
  await drawer.locator("input#field-place").fill("Birbhum")
  await drawer.locator("textarea#field-summary").fill("One.")
  await drawer.locator("#action-save").click()
  await expect(success(page)).toBeVisible()
  await expect(sku(page)).toHaveValue("")
  await drawer.getByRole("button", { name: "Close", exact: true }).first().click()
  await expect(drawer).toHaveCount(0)
  await expect(sku(page)).toHaveValue(`N${code}-${start.split("-")[1]}-001`)
  await publish(page)
  await expect(page.getByText(/^Saved, but shoppers can’t see/)).toBeVisible()
})

// CAT-19 and CAT-24: both were offered the same number and the same address.
test("the second of two forms with the same offer is refused, and is given the next one", async ({
  page,
  context,
}) => {
  const made = await lists(page)
  const name = `Twin ${word()}`
  const slug = name.toLowerCase().replace(" ", "-")
  const other = await context.newPage()
  for (const form of [page, other]) {
    await openForm(form, "collections/products/create")
    await title(form).fill(name)
    await choose(form, "craft", made.names.craft)
    await choose(form, "itemType", made.names.itemType)
    await expect(sku(form)).toHaveValue(`${made.start}-001`)
    await expect(address(form)).toHaveValue(slug)
  }
  // What somebody typed stays, and the next one waits under it.
  const typed = await context.newPage()
  await openForm(typed, "collections/products/create")
  await title(typed).fill(`Third ${name}`)
  await choose(typed, "craft", made.names.craft)
  await choose(typed, "itemType", made.names.itemType)
  await expect(sku(typed)).toHaveValue(`${made.start}-001`)
  await sku(typed).fill(`${made.start}-002`)

  await publish(page)
  await expect(success(page)).toBeVisible()
  await publish(other)
  await expect(sku(other)).toHaveValue(`${made.start}-002`)
  await expect(address(other)).toHaveValue(new RegExp(`^${slug}-craft-`))
  await publish(other)
  await expect(success(other)).toBeVisible()
  await publish(typed)
  const field = typed.locator(".field-type.text").filter({ has: sku(typed) })
  await expect(field.getByText(`“${name}” has this SKU already. Type another.`)).toBeVisible()
  await expect(sku(typed)).toHaveValue(`${made.start}-002`)
  await field.getByRole("button", { name: `Use ${made.start}-003` }).click()
  await publish(typed)
  await expect(success(typed)).toBeVisible()
})

// CAT-52
test("a SKU that another product has is refused under its field, which names the product and offers the next", async ({
  page,
}) => {
  const made = await lists(page)
  const { craft, itemType, start } = made
  const owner = `Owner ${word()}`
  await saved(page, "products", { title: owner, craft, itemType, sku: `${start}-001` })
  const { id } = await saved(page, "products", { title: `Late ${word()}`, craft, itemType })
  await openForm(page, `collections/products/${id}`)
  const field = page.locator(".field-type.text").filter({ has: sku(page) })
  // A product that was there before is given none by itself, and its form is as it was saved.
  await expect(field.getByRole("button", { name: `Use ${start}-002` })).toBeVisible()
  await expect(sku(page)).toHaveValue("")
  await sku(page).fill(`${start}-001`)
  for (const button of ["#action-save-draft", "#action-save"]) {
    await page.locator(button).click()
    await expect(
      field.getByText(`“${owner}” has this SKU already. Type another.`),
      button
    ).toBeVisible()
  }
  // The form asks the store about its fields again after the next change, and each of them can be checked there.
  const later = `Later ${word()}`
  const answered = answerAbout(page, later)
  await title(page).fill(later)
  const answer = await answered
  expect(answer.request().postData(), "it asks for the checks").toContain('"skipValidation":false')
  expect(await answer.text()).not.toContain("Error validating")
  await expect(page.getByText("Error validating")).toHaveCount(0)
  await field.getByRole("button", { name: `Use ${start}-002` }).click()
  await publish(page)
  await expect.poll(async () => (await kept(page, id)).sku).toBe(`${start}-002`)
})

// CAT-24
test("a title that another product has is allowed, and the address takes what tells them apart", async ({
  page,
}) => {
  const made = await lists(page)
  const name = `Red birds ${word()}`
  const slug = name.toLowerCase().replaceAll(" ", "-")
  await saved(page, "products", { title: name, slug })
  await openForm(page, "collections/products/create")
  await title(page).fill(name)
  await expect(address(page)).toHaveValue(`${slug}-2`)
  await choose(page, "craft", made.names.craft)
  const own = `${slug}-${made.names.craft.toLowerCase().replace(" ", "-")}`
  await expect(address(page)).toHaveValue(own)
  await title(page).fill("কাঁথা শাড়ি")
  await expect(address(page)).toHaveValue(/^craft-\w+$/)
  // What somebody types stays, whatever the title is then.
  await address(page).fill(`typed-${slug}`)
  await title(page).fill(name)
  const offered = page.locator(".field-type.text").filter({ has: address(page) })
  await expect(offered.getByRole("button", { name: `Use ${own}` })).toBeVisible()
  await expect(address(page)).toHaveValue(`typed-${slug}`)
  await publish(page)
  await expect(page.getByText(/^Saved, but shoppers can’t see/)).toBeVisible()
  await expect(address(page)).toHaveValue(`typed-${slug}`)
  // Shoppers have had it from here on, so a new title leaves it alone.
  await title(page).fill(`Another ${name}`)
  await page.waitForTimeout(1_000)
  await expect(address(page)).toHaveValue(`typed-${slug}`)
  await expect(offered.getByRole("button", { name: /^Use / })).toHaveCount(0)
})

// CAT-20
test("Copy from fills in what products of a craft share, and leaves what somebody typed", async ({
  page,
}) => {
  const { craft, names } = await lists(page)
  const method = await saved(page, "makingMethods", { title: `Method ${word()}` })
  const { materials } = await diaryOf(page.request)
  const shared = { craft, state: "in-wb", materials, gstClass: "flat_5" }
  const first = `First ${word()}`
  const second = `Second ${word()}`
  await saved(page, "products", {
    ...{ ...shared, title: first, district: "Bankura", makingMethod: method.id },
    care: "Dust it with a dry brush.",
  })
  await saved(page, "products", { ...shared, title: second, district: "Birbhum" })
  await openForm(page, "collections/products/create")
  await title(page).fill(`Copied ${word()}`)
  await choose(page, "craft", names.craft)
  const copy = page.locator("#field-copyFrom")
  await copy.locator("input").first().click()
  // The newest first, and no product of another craft.
  await expect(copy.locator(".rs__option")).toHaveText([second, first])
  await copy.getByText(first, { exact: true }).click()
  const says = page.locator(".copy-from").getByRole("status")
  await expect(says).toHaveText(
    `Copied from ${first}: District, State, Making method, Materials, GST class, Care.`
  )
  await tab(page, "Facts")
  const district = page.locator("input#field-district")
  await expect(district).toHaveValue("Bankura")
  await expect(page.locator("#field-makingMethod")).toContainText(String(method["title"]))
  await expect(page.locator("#field-materials")).toContainText("Textile")
  await page.locator("textarea#field-care").fill("Typed by hand.")
  // The wrong one was chosen: what it filled in gives way, and what was typed stays.
  await choose(page, "copyFrom", second)
  await expect(district).toHaveValue("Birbhum")
  await expect(page.locator("#field-makingMethod")).not.toContainText(String(method["title"]))
  await expect(page.locator("textarea#field-care")).toHaveValue("Typed by hand.")
  await publish(page)
  await expect(page.getByText(/^Saved, but shoppers can’t see/)).toBeVisible()
  const id = Number(page.url().split("/").at(-1))
  expect(await kept(page, id)).toMatchObject({
    ...{ ...shared, district: "Birbhum", makingMethod: null },
    care: "Typed by hand.",
  })
})

test("a photograph's licence and credit are folded until somebody wants them", async ({ page }) => {
  await openForm(page, "collections/products/create")
  await page.getByRole("button", { name: "Add Photograph" }).click()
  const licence = page.locator("input#field-photographs__0__licence")
  await expect(page.getByText("Licence and credit")).toBeVisible()
  await expect(licence).not.toBeInViewport()
  await page
    .locator(".collapsible")
    .filter({ hasText: "Licence and credit" })
    .last()
    .locator(".collapsible__toggle")
    .click()
  await expect(licence).toBeVisible()
  await expect(page.locator("input#field-photographs__0__credit")).toBeVisible()
})

// CAT-27 and CAT-28
test("the stock nature says what its count means, and asks whether a batch of one was a single piece", async ({
  page,
}) => {
  await openForm(page, "collections/products/create")
  await tab(page, "Price, stock and parcel")
  const field = page.locator("#field-stockNature")
  const count = page.locator("input#field-inventory")
  await choose(page, "stockNature", "Made to order")
  await expect(field).toContainText("The stock count is how many orders the store takes.")
  await choose(page, "stockNature", "Small batch")
  await expect(field).not.toContainText("how many orders")
  await count.fill("2")
  await expect(field).not.toContainText("Was only one made?")
  await count.fill("1")
  await expect(field).toContainText("Was only one made?")
  await field.getByRole("button", { name: "Make it One of a kind" }).click()
  await expect(field).toContainText("One of a kind")
  await expect(field).not.toContainText("Was only one made?")
})

// CAT-53
test("a paste that is too long stays whole in its field, which says how long it may be", async ({
  page,
}) => {
  await openForm(page, "collections/products/create")
  const long = `Long ${word()} ${"and longer still ".repeat(300)}`.trim()
  /** As the browser puts in what is pasted, and not as a script sets a value, which no limit of the field cuts. */
  const paste = async (selector: string) => {
    await page.locator(selector).focus()
    await page.keyboard.insertText(long)
  }
  for (const [selector, most] of [
    ["input#field-title", 120],
    ["textarea#field-description", 2000],
  ] as const) {
    await paste(selector)
    await expect(page.locator(selector)).toHaveValue(long)
    const field = page
      .locator(".field-type")
      .filter({ has: page.locator(selector) })
      .last()
    await expect(field).toContainText(`Up to ${most} letters.`)
  }
  await publish(page)
  for (const most of [120, 2000])
    await expect(
      page.getByText(`This value must be shorter than the max length of ${most} characters.`, {
        exact: true,
      })
    ).toBeVisible()
  await expect(title(page)).toHaveValue(long)
})

// CAT-16
test("the verdict and the store's own fields stand at the top, and no number of photographs pushes them down", async ({
  page,
}) => {
  const diary = await diaryOf(page.request)
  /** How far down each field stands, in a product with so many photographs. */
  const placesWith = async (count: number) => {
    const photographs = Array.from({ length: count }, () => diary.photographs[0])
    const own = {
      title: `Long ${word()}`,
      slug: `long-${word()}`,
      sku: await ownSku(page.request),
      photographs,
    }
    const { id } = await saved(page, "products", { ...diary, ...own })
    await openForm(page, `collections/products/${id}`)
    for (const first of [".verdict", "#field-craft", "#field-itemType"])
      await expect(page.locator(first), first).toBeInViewport({ ratio: 1 })
    const places: Record<string, number> = {}
    // What the store says of the product stands over them, and is as high as it will be once the store has said it.
    const look = async (...fields: string[]) => {
      const seen = await page.waitForFunction(
        (names) =>
          document.querySelector(".verdict")?.getAttribute("aria-busy") === "false" &&
          names.map((name) => document.querySelector(`#field-${name}`)!.getBoundingClientRect().y),
        fields
      )
      const tops = (await seen.jsonValue()) as number[]
      fields.forEach((field, at) => (places[field] = tops[at]!))
    }
    await look("craft", "itemType", "sku", "slug")
    await tab(page, "Facts")
    await expect(page.locator("#field-district")).toBeInViewport({ ratio: 1 })
    await look("district", "state", "materials", "makingMethod")
    await tab(page, "Price, stock and parcel")
    await expect(page.locator("#field-stockNature")).toBeInViewport({ ratio: 1 })
    // Who changed the count and the price last stands under each, once the store has said it.
    await expect(page.getByText(/ changed this on /)).toHaveCount(2)
    await look("stockNature", "inventory", "priceInINR", "gstClass", "hsCode", "parcel__grams")
    return places
  }
  const [few, many] = [await placesWith(3), await placesWith(12)]
  // A photograph's row is 400 px high. A line that breaks a moment later moves what is under it by less than one.
  for (const [field, place] of Object.entries(many))
    expect(Math.abs(place - few[field]!), field).toBeLessThan(30)
  // Half a turn of the wheel at most on a small laptop.
  expect(Math.max(...Object.values(many))).toBeLessThan(1_300)
})
