import { login } from "../helpers/login"
import { expect, signIn, test, type Page } from "./fixtures"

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
    await page.goto("/admin/collections/products")
    const testProductLink = page.getByRole("link", { name: "Test Product", exact: true })
    await testProductLink.click()

    const productDetailsButton = page.getByRole("button", { name: "Product Details" })
    await productDetailsButton.click()

    const priceInput = page.locator('input.formattedPriceInput[placeholder="0.00"]')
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

    const variantPriceInput = page.locator('input.formattedPriceInput[placeholder="0.00"]').first()
    await variantPriceInput.fill("25.00")

    await saveAndConfirmSuccess(page)
  })

  test("can create new products with new variants", async ({ page, request }) => {
    await page.goto("/admin/collections/products/create")
    const titleInput = page.locator("input#field-title")
    await titleInput.fill("New Product with Variants")
    const slugInput = page.locator("input#field-slug")
    await expect(slugInput).toHaveValue("new-product-with-variants")
    await page.getByRole("button", { name: "Add Gallery" }).click()
    const chooseFromExistingButton = page.getByRole("button", { name: "Choose from existing" })
    await chooseFromExistingButton.click()
    const firstFileButton = page.locator("button.default-cell__first-cell").first()
    // The draft saves itself as it is filled in, and what is typed on top of a save can be lost. So the
    // case goes on, as a person would, once a save holds the photograph.
    const saved = page.waitForResponse(async (answer) => {
      if (!answer.url().includes("autosave=true")) return false
      const { doc } = await answer.json()
      return Boolean(doc?.gallery?.[0]?.image)
    })
    await firstFileButton.click()
    await saved

    const productDetailsButton = page.getByRole("button", { name: "Product Details" })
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

    // A visitor may read it from now on. The shop shows it once its step has built that.
    const found = await request.get(
      "/api/products?where[slug][equals]=new-product-with-variants&depth=0"
    )
    expect((await found.json()).docs).toHaveLength(1)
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

    const successMessage = page.locator("text=Updated successfully")
    await expect(successMessage).toBeVisible()
  }
})
