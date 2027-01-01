import { randomUUID } from "node:crypto"

import { login } from "../helpers/login"
import { expect, factsOfDiary, ownSku, signIn, test, type Page } from "./fixtures"

// What shoppers and the store owner do. Each step of docs/spec that builds a page brings its journeys.

// Payload asks a new browser for its colour scheme with a header, Critical-CH, that makes it ask for
// the page again. On a phone that took half a second, and only the admin panel draws itself by it.
test("a new shopper's browser asks for a page once, and the admin panel may ask twice", async ({
  page,
}) => {
  const answer = await page.goto("/about")
  expect(answer!.request().redirectedFrom()).toBeNull()
  const panel = await page.goto("/admin/login")
  expect(panel!.headers()["critical-ch"]).toBe("Sec-CH-Prefers-Color-Scheme")
})

test("authenticated customers cannot access /admin", async ({ page, newShopper }) => {
  await signIn(page, newShopper)
  await page.goto("/admin")
  const heading = page.locator("h1").first()
  await expect(heading).toContainText("Unauthorized")
})

test.describe("Admins", () => {
  test.beforeEach(({ page, admin }) => login({ page, user: admin }))

  test("can update and view prices on products", async ({ page }) => {
    // The list opens on the newest, and other cases make products meanwhile.
    await page.goto("/admin/collections/products?search=Test Product")
    const testProductLink = page.getByRole("link", { name: "Test Product", exact: true })
    await testProductLink.click()

    const productDetailsButton = page.getByRole("button", { name: "Price, stock and parcel" })
    await productDetailsButton.click()

    const priceInput = page.getByLabel("Price, ₹")
    await priceInput.fill("20.00")

    await saveAndConfirmSuccess(page)
  })

  test("can update and view prices on variants", async ({ page }) => {
    await page.goto("/admin/collections/variants")
    const testProductWithVariantsLink = page.getByRole("link", {
      name: "Test Product With Variants — Red",
      exact: true,
    })
    await testProductWithVariantsLink.click()

    const variantPriceInput = page.getByLabel("Price, ₹")
    await variantPriceInput.fill("25.00")

    await saveAndConfirmSuccess(page)
  })

  test("can create new products with new variants", async ({ page, request }) => {
    await page.goto("/admin/collections/products/create")
    const titleInput = page.locator("input#field-title")
    await titleInput.fill("New Product with Variants")
    await saveFirstDraft(page)
    const slugInput = page.locator("input#field-slug")
    await expect(slugInput).toHaveValue("new-product-with-variants")
    await page.getByRole("button", { name: "Add Photograph" }).click()
    const chooseFromExistingButton = page.getByRole("button", { name: "Choose from existing" })
    await chooseFromExistingButton.click()
    const firstFileButton = page.locator("button.default-cell__first-cell").first()
    await firstFileButton.click()

    const productDetailsButton = page.getByRole("button", { name: "Price, stock and parcel" })
    await productDetailsButton.click()

    const enableVariantsCheckbox = page.locator("input#field-enableVariants")
    await enableVariantsCheckbox.check()

    // create a new variant type
    const addNewVariantTypeButton = page.locator(
      'button.relationship-add-new__add-button.doc-drawer__toggler[aria-label="Add new Variant Type"]'
    )
    await addNewVariantTypeButton.click()

    const variantTypeNameInput = page.locator("input#field-name")
    await variantTypeNameInput.fill("Pattern")
    const variantTypeLabelInput = page.locator("input#field-label")
    await variantTypeLabelInput.fill("Pattern")

    const saveButton = page.getByRole("button", { name: "Save", exact: true })
    await saveButton.click()

    // create a new variant option
    const createVariantOptionButton = page.getByRole("button", {
      name: "Create new Variant Option",
      exact: true,
    })
    await createVariantOptionButton.click()

    const variantOptionValueInput = page.locator("input#field-value")
    await variantOptionValueInput.fill("striped")
    const variantOptionLabelInput = page
      .getByRole("dialog", { name: /variantOptions/i })
      .locator("input#field-label")
    await variantOptionLabelInput.fill("Striped")
    await saveButton.nth(1).click()

    const closeButton = page.getByRole("button", { name: "Close" }).nth(1)
    await closeButton.click()

    const publishChangesButton = page.getByRole("button", { name: "Publish changes" })
    await publishChangesButton.click()
    await expect(page.locator(".status__value")).toHaveText("Published")

    // It is saved, and no visitor reads it until it has an option to buy, and all else that it needs (CAT-7).
    const found = "/api/products?where[slug][equals]=new-product-with-variants&depth=0"
    expect((await (await page.request.get(found)).json()).docs).toHaveLength(1)
    expect((await (await request.get(found)).json()).docs).toEqual([])
  })

  /** Presses Save Draft in the form of a new product: one saves on a press alone (CAT-61), and gets its address by it. */
  async function saveFirstDraft(page: Page) {
    await page.getByRole("button", { name: "Save Draft" }).click()
    await expect(page).toHaveURL(/\/products\/\d+$/)
  }

  /** Chooses a document in a field of the form, by its name. */
  async function choose(page: Page, field: string, name: string) {
    const select = page.locator(`#field-${field}`)
    await select.locator("input").first().fill(name)
    await select.getByText(name, { exact: true }).click()
    await expect(select.locator(".relationship--single-value")).toContainText(name)
  }

  // The whole way of ticket #7: a product is made in the admin panel, and a shopper opens its page (CAT-1, CAT-4).
  test("a product made in the admin panel opens for a shopper once it is published, at the price that was typed", async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000)
    const title = `Indigo Runner ${randomUUID().slice(0, 8)}`
    const address = `/products/${title.toLowerCase().replaceAll(" ", "-")}`
    await page.goto("/admin/collections/products/create")
    await page.locator("input#field-title").fill(title)
    await saveFirstDraft(page)
    await expect(page.locator("input#field-slug")).toHaveValue(address.replace("/products/", ""))
    await choose(page, "craft", "Kantha")
    await choose(page, "itemType", "Diary")
    // The next free number is offered (product-form.e2e.spec.ts), which another case could take meanwhile.
    await page.locator("input#field-sku").fill(await ownSku(page.request))
    await choose(page, "category", "Home and living")
    await page.getByRole("button", { name: "Add Photograph" }).click()
    await page.getByRole("button", { name: "Choose from existing" }).click()
    await page.locator("button.default-cell__first-cell").first().click()
    await page.getByRole("button", { name: "Price, stock and parcel" }).click()
    const price = page.getByLabel("Price, ₹")
    // As a person types it, and then as the field writes it.
    await price.pressSequentially("1499")
    await price.blur()
    await expect(price).toHaveValue("1,499")
    await page.locator("input#field-inventory").fill("2")

    // No shopper sees a draft that is saved.
    await page.getByRole("button", { name: "Save Draft" }).click()
    const draft = async () => {
      const { id } = { id: page.url().split("/").at(-1) }
      return (await page.request.get(`/api/products/${id}?draft=true&depth=0`)).json()
    }
    await expect.poll(async () => (await draft()).priceInINR).toBe(149900)
    const shopper = await (await browser.newContext()).newPage()
    expect((await shopper.goto(address))?.status()).toBe(404)
    const { docs } = await (
      await shopper.request.get(`/api/products?where[title][equals]=${title}`)
    ).json()
    expect(docs).toEqual([])

    await page.getByRole("button", { name: "Publish changes" }).click()
    await expect(page.locator(".status__value")).toHaveText("Published")
    expect(await draft()).toMatchObject({ priceInINR: 149900, inventory: 2, _status: "published" })

    // CAT-7: it opens once it holds all that a shopper has to see. tests/e2e/verdict.e2e.spec.ts fills that in by hand.
    expect((await shopper.goto(address))?.status()).toBe(404)
    const facts = await factsOfDiary(page.request)
    const id = page.url().split("/").at(-1)
    await expect(await page.request.patch(`/api/products/${id}`, { data: facts })).toBeOK()
    expect((await shopper.goto(address))?.status()).toBe(200)
    const shown = shopper.getByRole("main")
    await expect(shown.getByRole("heading", { level: 1 })).toHaveText(title)
    await expect(shown.getByText("₹1,499", { exact: true }).first()).toBeVisible()
    await expect(shown.getByText("Kantha", { exact: true })).toBeVisible()
    await expect(shown.getByRole("img").first()).toBeVisible()

    // And the list of products says the same.
    await page.goto(`/admin/collections/products?search=${title}`)
    await expect(page.locator("td.cell-priceInINR")).toHaveText("₹1,499")
  })

  // CAT-51
  test("the form refuses a price that is negative, has three decimals or is above ₹10,00,000, and rounds none", async ({
    page,
  }) => {
    await page.goto("/admin/collections/products?search=Apron")
    await page.getByRole("link", { name: "Apron", exact: true }).click()
    await page.getByRole("button", { name: "Price, stock and parcel" }).click()
    const price = page.getByLabel("Price, ₹")
    await expect(price).toHaveValue("3,000")
    const button = page.locator("#action-save")
    for (const [typed, reason] of [
      ["1,499.999", "An amount has two decimals at most, such as 1,499.50."],
      ["-5", "An amount can’t be less than ₹0."],
      ["10,00,000.01", "An amount can’t be more than ₹10,00,000."],
    ] as const) {
      await price.fill(typed)
      await button.click()
      // Beside the field. The list over the form says it too, after the field's name.
      await expect(page.getByText(reason, { exact: true }), typed).toBeVisible()
      // What was typed stays, to be mended.
      await expect(price).toHaveValue(typed)
    }
    const { docs } = await (
      await page.request.get("/api/products?where[slug][equals]=apron&depth=0")
    ).json()
    expect(docs).toMatchObject([{ priceInINR: 300000 }])
  })

  test("can view orders", async ({ page, shopper }) => {
    await page.goto("/admin/collections/orders")
    await expect(page.locator("div.table table tbody tr").nth(1)).toBeVisible()

    await page.goto(`/admin/collections/orders/${shopper.order}`)
    await page.getByRole("button", { name: "Show All" }).click()
    const product = page.locator("div.rs__control", { hasText: "Apron" })
    await expect(product).toBeVisible()
  })

  async function saveAndConfirmSuccess(page: Page) {
    const saveButton = page.locator("#action-save")
    await saveButton.click()

    // CAT-10
    const successMessage = page.getByText("Saved. This product is on sale")
    await expect(successMessage).toBeVisible()
  }
})
