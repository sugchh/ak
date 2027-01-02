import type { Locator, Request } from "@playwright/test"

import { line, richText, say } from "../stack/rich-text"
import { picture } from "../stack/uploads"
import { diaryOf, expect, type Page, signIn, test } from "./fixtures"
import { isQuestion, notice, openForm, ownCode, saved, success, title, word } from "./panel"

// How the store owner looks after products, crafts, item types and pages in the admin panel, without breaking what
// shoppers see (step 2, CAT-22 to CAT-33, CAT-49 and CAT-67). Each case has documents of its own. What changes About or a
// setting is in admin.e2e.spec.ts.

/** A product of one's own, with all that a shopper has to see of it, unless the case says otherwise. */
async function product(page: Page, title: string, more: object = {}) {
  const slug = title.toLowerCase().replaceAll(" ", "-")
  const diary = await diaryOf(page.request)
  const own = { title, slug, priceInINR: 100000, inventory: 9, _status: "published" }
  return saved(page, "products", { ...diary, ...own, ...more })
}
const publish = (page: Page) => page.locator("#action-save")

test.beforeEach(async ({ page, admin }) => signIn(page, admin))

// CAT-22
test.describe("two tabs", () => {
  test("a product that changed in another tab keeps what was typed here, and isn't saved over it", async ({
    page,
    context,
  }) => {
    const { id } = await product(page, `Bowl ${word()}`)
    const other = await context.newPage()
    for (const tab of [page, other]) await openForm(tab, `collections/products/${id}`)
    await title(other).fill("Their bowl")
    await publish(other).click()
    await expect(success(other)).toBeVisible()

    await title(page).fill("My bowl")
    // Payload's own dialog would cover the form a moment after the first letter, and offer nothing but to lose it.
    await page.waitForTimeout(1_500)
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await publish(page).click()
    await expect(
      notice(page, "This product changed in another tab. Reload to see it.")
    ).toBeVisible()
    await expect(title(page)).toHaveValue("My bowl")
    await expect(title(page)).toBeEnabled()
    const { title: kept } = await (await page.request.get(`/api/products/${id}`)).json()
    expect(kept).toBe("Their bowl")

    // The tab that saved goes on, as often as it likes.
    for (const words of ["Their second", "Their third"]) {
      await title(other).fill(words)
      await publish(other).click()
      await expect
        .poll(async () => (await (await other.request.get(`/api/products/${id}`)).json()).title)
        .toBe(words)
    }
  })

  test("a product that was taken out of the store in this tab is saved from the same form", async ({
    page,
    context,
  }) => {
    const { id } = await product(page, `Jug ${word()}`)
    const [first, other] = [page, await context.newPage()]
    for (const tab of [first, other]) await openForm(tab, `collections/products/${id}`)
    const unpublish = async (tab: Page) => {
      await tab.locator(".doc-controls__popup .popup-button, .doc-controls__dots").first().click()
      await tab.getByRole("button", { name: "Unpublish", exact: true }).click()
      await tab.getByRole("dialog").getByRole("button", { name: "Confirm" }).click()
    }
    // Payload says that it is done, and then reads the form again. What is typed before that is put back as it was.
    const form = `/admin/collections/products/${id}`
    const answer = first.waitForResponse(
      (one) => one.request().method() === "POST" && one.url().endsWith(form)
    )
    await unpublish(first)
    await expect(success(first)).toBeVisible()
    await (await answer).finished()
    await first.evaluate(
      () => new Promise((drawn) => requestAnimationFrame(() => setTimeout(drawn)))
    )
    for (const words of ["Taken out", "And back"]) {
      await title(first).fill(words)
      await publish(first).click()
      await expect
        .poll(async () => (await (await page.request.get(`/api/products/${id}`)).json()).title)
        .toBe(words)
    }
    // The other tab knows nothing of it, and would put the old one away.
    await unpublish(other)
    await expect(
      notice(other, "This product changed in another tab. Reload to see it.")
    ).toBeVisible()
  })

  test("a page that saves itself never takes its own saves for another tab's", async ({ page }) => {
    const { id } = await saved(page, "pages", {
      title: `Typed ${word()}`,
      hero: { type: "none" },
      layout: [{ blockType: "content" }],
      _status: "published",
    })
    await openForm(page, `collections/pages/${id}`)
    // On a slow line the next save waits for the one before it, and leaves in the moment that its answer comes: the form
    // hasn't heard by then that it holds a newer state.
    await page.route(/\/api\/pages\/\d+\?.*autosave=true/, async (route) => {
      const answer = await route.fetch()
      await new Promise((done) => setTimeout(done, 1_200))
      await route.fulfill({ response: answer })
    })
    await title(page).press("End")
    for (let pause = 0; pause < 6; pause += 1) {
      await page.keyboard.type(" more", { delay: 20 })
      await page.waitForTimeout(700)
    }
    await expect(publish(page)).toBeEnabled()
    await publish(page).click()
    await expect(success(page)).toBeVisible()
    await expect(notice(page, "another tab")).toHaveCount(0)
    const kept = await (await page.request.get(`/api/pages/${id}`)).json()
    expect(kept.title).toMatch(/( more){6}$/)
    await page.request.delete(`/api/pages/${id}`)
  })
})

// CAT-23
test("changing the address of a published product asks first, and the old one leads to the new for good", async ({
  page,
  browser,
}) => {
  const name = word()
  const { id } = await product(page, `Vase ${name}`, { slug: `vase-${name}` })
  const move = async (slug: string) => {
    await openForm(page, `collections/products/${id}`)
    const field = page.locator("input#field-slug")
    // Payload locks the address until somebody means to change it.
    if (await field.isDisabled()) await page.getByRole("button", { name: "Unlock" }).click()
    await field.fill(slug)
    await publish(page).click()
  }
  await move(`urn-${name}`)
  const question = page.getByRole("dialog").filter({ hasText: "Change the address?" })
  await expect(question).toContainText(`/products/vase-${name}, will lead there for good`)
  await question.getByRole("button", { name: "Go back" }).click()
  await expect(question).toBeHidden()
  await expect(page.locator("input#field-slug")).toHaveValue(`urn-${name}`)
  const visitor = (await browser.newContext()).request
  expect((await visitor.get(`/products/urn-${name}`)).status()).toBe(404)

  await publish(page).click()
  await question.getByRole("button", { name: "Change the address" }).click()
  await expect(success(page)).toBeVisible()
  await move(`jar-${name}`)
  await question.getByRole("button", { name: "Change the address" }).click()
  await expect(success(page)).toBeVisible()

  for (const old of ["vase", "urn"]) {
    const answer = await visitor.get(`/products/${old}-${name}?from=whatsapp`, { maxRedirects: 0 })
    expect(answer.status()).toBe(308)
    expect(answer.headers()["location"]).toBe(`/products/jar-${name}?from=whatsapp`)
  }
  // A change that leaves the address as it is asks nothing.
  await openForm(page, `collections/products/${id}`)
  await title(page).fill("A jar")
  await publish(page).click()
  await expect(success(page)).toBeVisible()

  // Nothing is given away of one that is hidden, by any address that it had.
  await saved(page, `products/${id}`, { _status: "draft" })
  for (const old of ["vase", "urn", "jar"])
    expect((await visitor.get(`/products/${old}-${name}`, { maxRedirects: 0 })).status()).toBe(404)
})

// CAT-23: the list asks one question for all that is ticked, and none of them is about an address.
test("a publish from the list moves no product to another address, and says to do that from its form", async ({
  page,
}) => {
  const name = word()
  const moving = await product(page, `Moving ${name}`)
  const staying = await product(page, `Staying ${name}`)
  await saved(page, `products/${moving.id}?draft=true`, { slug: `moved-${name}` })
  await saved(page, `products/${staying.id}?draft=true`, { subtitle: "A newer line" })
  await page.goto(`/admin/collections/products?search=${name}`)
  for (const words of ["Moving", "Staying"])
    await page
      .locator("tbody tr")
      .filter({ hasText: `${words} ${name}` })
      .locator("input[type=checkbox]")
      .check()
  await page
    .locator(".list-selection")
    .getByRole("button", { name: /^Publish/ })
    .click()
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click()
  const says = `“Moving ${name}” would move from /products/moving-${name} to /products/moved-${name}. Publish it from its own form, which asks first.`
  await expect(notice(page, says)).toBeVisible()
  const kept = async (id: number) => (await page.request.get(`/api/products/${id}`)).json()
  await expect.poll(async () => (await kept(staying.id)).subtitle).toBe("A newer line")
  expect((await kept(moving.id)).slug).toBe(`moving-${name}`)
})

// CAT-23
test("a version that is brought back says which address shoppers would find it at", async ({
  page,
}) => {
  const name = word()
  const { id } = await product(page, `First ${name}`)
  await saved(page, `products/${id}`, { subtitle: "At the same address" })
  await saved(page, `products/${id}`, { slug: `second-${name}` })
  const { docs } = await (
    await page.request.get(`/api/products/versions?where[parent][equals]=${id}&sort=createdAt`)
  ).json()
  // It asks where shoppers find the product now, and where they would.
  const question = async (version: number) => {
    await page.goto(`/admin/collections/products/${id}/versions/${docs[version].id}`)
    const answers = [id, `versions/${docs[version].id}`].map((of) =>
      page.waitForResponse((answer) => new URL(answer.url()).pathname === `/api/products/${of}`)
    )
    await page.getByRole("button", { name: /Restore this version/i }).click()
    for (const answer of await Promise.all(answers)) await answer.finished()
    return page.getByRole("dialog").filter({ hasText: "You are about to restore" })
  }
  const first = await question(0)
  await expect(first).toContainText(
    `Shoppers find it at /products/second-${name} now. Once this version is published they find it at /products/first-${name}, and the old address leads there for good.`
  )
  await first.getByRole("button", { name: "Confirm" }).click()
  await expect
    .poll(async () => (await (await page.request.get(`/api/products/${id}`)).json()).slug)
    .toBe(`first-${name}`)
  // One that was published at the address of today says nothing of it.
  const same = await question(1)
  await expect(same).toBeVisible()
  // Both answers are here, so whatever it says is drawn by then.
  await page.waitForTimeout(500)
  await expect(same).not.toContainText("/products/")
})

// CAT-52: a craft saves itself as it is typed, and its word is refused then, and not as it is published weeks later.
test("a word for SKUs that another craft has is refused in a draft too, under its field, until it is another", async ({
  page,
}) => {
  const [name, letters] = [word(), ownCode()]
  const CRAFT = { place: "Birbhum", summary: "One.", thread: "running_stitch" }
  const owner = { title: `Owner ${name}`, slug: `owner-${name}`, skuWord: `W${letters}` }
  await saved(page, "crafts", { ...CRAFT, ...owner, _status: "published" })
  const { id } = await saved(page, "crafts?draft=true", { title: `Later ${name}` })
  await openForm(page, `collections/crafts/${id}`)
  const letter = page.locator("input#field-skuWord")
  const refusal = page.waitForResponse((answer) => answer.request().method() === "PATCH")
  // The form asks the store about itself too, and that answer knows of no reason. Here it comes after the refusal.
  const question = await holdAnswer(page)
  await letter.fill(`w${letters}`)
  expect((await refusal).status()).toBe(400)
  await question.handOver()
  const field = page.locator(".field-type.text").filter({ has: letter })
  const says = field.getByText(`“Owner ${name}” has this word already. Type another.`)
  await expect(says).toBeVisible()
  await letter.fill(`x${letters}`)
  await expect(says).toHaveCount(0)
  const kept = async () =>
    (await (await page.request.get(`/api/crafts/${id}?draft=true`)).json()).skuWord
  await expect.poll(kept).toBe(`X${letters}`)
})

// CAT-29
test("the list of products opens on the newest, finds one by its title or SKU, and changes its count", async ({
  page,
}) => {
  const [name, skuCode] = [word(), ownCode()]
  const { id: type } = await saved(page, "itemTypes", {
    title: `Type ${name}`,
    plural: "types",
    skuCode,
    slug: `type-${name}`,
  })
  const sku = `LISTED-${skuCode}-001`
  await product(page, `Older ${name}`, { inventory: 1 })
  const { id } = await product(page, `Newer ${name}`, { inventory: 3, sku, itemType: type })

  await page.goto("/admin/collections/products")
  const rows = page.locator("tbody tr")
  const heads = page.locator("thead th")
  for (const head of [
    "Title",
    "SKU",
    "Item type",
    "Price, ₹",
    "Stock count",
    "Shoppers see it",
    "Status",
  ])
    await expect(heads.filter({ hasText: head })).toHaveCount(1)
  const row = (words: string) => rows.filter({ hasText: words })
  const search = page.locator('input[placeholder^="Search"]')
  for (const asked of [name, sku.toLowerCase()]) {
    await search.fill(asked)
    await expect(row(`Newer ${name}`)).toBeVisible()
    if (asked === sku.toLowerCase()) await expect(rows).toHaveCount(1)
    else await expect(rows.first()).toContainText(`Newer ${name}`)
  }
  await expect(row(`Newer ${name}`)).toContainText(sku)
  await expect(row(`Newer ${name}`)).toContainText(`Type ${name}`)
  await expect(row(`Newer ${name}`)).toContainText("₹1,000")

  const count = page.getByRole("textbox", { name: `Stock count of Newer ${name}` })
  await expect(count).toHaveValue("3")
  const shown = async () => (await (await page.request.get(`/api/products/${id}`)).json()).inventory
  await count.fill("12")
  await count.press("Enter")
  await expect(notice(page, `Newer ${name}: 12 in stock.`)).toBeVisible()
  expect(await shown()).toBe(12)
  await count.fill("7")
  await count.blur()
  await expect(notice(page, `Newer ${name}: 7 in stock.`)).toBeVisible()
  expect(await shown()).toBe(7)

  // Another tab has changed it since this list was drawn.
  await saved(page, `products/${id}`, { subtitle: "Changed elsewhere" })
  await count.fill("1")
  await count.press("Enter")
  await expect(notice(page, "This product changed in another tab. Reload to see it.")).toBeVisible()
  await expect(count).toHaveValue("1")
  expect(await shown()).toBe(7)
})

// CAT-4, in the two places of the admin panel beside a form and a list's column.
test("a comparison of two versions and a filter of the list have a price in rupees", async ({
  page,
}) => {
  const name = word()
  const { id } = await product(page, `Dear ${name}`, { priceInINR: 149900 })
  await product(page, `Cheap ${name}`, { priceInINR: 50000 })
  await saved(page, `products/${id}`, { priceInINR: 15_99_050 })
  const { docs } = await (
    await page.request.get(`/api/products/versions?where[parent][equals]=${id}&sort=-createdAt`)
  ).json()
  await page.goto(`/admin/collections/products/${id}/versions/${docs[0].id}`)
  const compared = page.locator(".field-diff-container").filter({ hasText: "Price, ₹" }).last()
  await expect(compared).toContainText("₹1,499")
  await expect(compared).toContainText("₹15,990.50")
  await expect(page.getByText("149900")).toHaveCount(0)

  const rows = page.locator("tbody tr")
  const value = page.locator(".condition__value")
  const typed = value.locator("input").first()
  /** Opens the list with such a filter, and the filter itself. Payload closes it once the list has changed. */
  const narrow = async (is: string, count: number) => {
    const filter = `where[or][0][and][0][priceInINR]${is}`
    await page.goto(`/admin/collections/products?search=${name}&${filter}`)
    await expect(rows).toHaveCount(count)
    await openFilters()
  }
  const openFilters = async () => {
    if (!(await value.isVisible())) await page.getByRole("button", { name: "Filters" }).click()
    await expect(value).toBeVisible()
  }
  const type = async (rupees: string, count: number) => {
    await openFilters()
    await typed.fill(rupees)
    await expect(rows).toHaveCount(count)
  }
  await narrow("[greater_than]=1000000", 1)
  await expect(typed).toHaveValue("10,000")
  await type("₹499.50", 2)
  await expect(page).toHaveURL(/greater_than(%5D|\])=49950(&|$)/)
  await type("20,000", 0)
  // An emptied one narrows nothing.
  await type("", 2)

  // The others that Payload offers for a number.
  await narrow("[in]=50000", 1)
  await expect(value).toContainText("500")
  await expect(value).not.toContainText("50000")
  await typed.fill("15,990.50")
  await page.keyboard.press("Enter")
  await expect(rows).toHaveCount(2)
  await narrow("[exists]=true", 2)
  await expect(value).toContainText("True")
  await typed.click()
  await page.getByText("False", { exact: true }).click()
  await expect(rows).toHaveCount(0)
})

// CAT-11: the count decides whether shoppers see one of a kind, and the same row says so.
test("a count that is changed in the list changes what the row says of the product", async ({
  page,
}) => {
  const name = word()
  await product(page, `Only one ${name}`, { stockNature: "one_of_a_kind", inventory: 2 })
  await page.goto(`/admin/collections/products?search=${name}`)
  const row = page.locator("tbody tr").filter({ hasText: `Only one ${name}` })
  await expect(row).toContainText("Hidden, for one reason")
  const count = row.getByRole("textbox")
  for (const [typed, says] of [
    ["1", "On sale"],
    ["0", "Sold out"],
    ["1", "On sale"],
  ] as const) {
    await count.fill(typed)
    await count.press("Enter")
    await expect(row).toContainText(says)
    await expect(count).toHaveValue(typed)
  }
})

// CAT-30
test("an item type that products use isn't deleted, from its form or from the list, and the refusal says how many use it", async ({
  page,
}) => {
  const name = word()
  const type = await saved(page, "itemTypes", {
    title: `Used ${name}`,
    plural: "used",
    skuCode: "USD",
    slug: `used-${name}`,
  })
  await product(page, `Uses it ${name}`, { itemType: type.id })
  await product(page, `A draft that uses it ${name}`, { itemType: type.id, _status: "draft" })
  const refusal =
    "2 products have this item type, so it can’t be deleted. Drafts and products in the trash count too."

  await openForm(page, `collections/itemTypes/${type.id}`)
  await page.locator(".doc-controls__popup .popup-button, .doc-controls__dots").first().click()
  await page.getByRole("button", { name: "Delete" }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Confirm|Delete/ })
    .click()
  await expect(notice(page, refusal)).toBeVisible()

  await page.goto(`/admin/collections/itemTypes?search=${name}`)
  const row = page.locator("tbody tr").filter({ hasText: `Used ${name}` })
  await row.locator("input[type=checkbox]").check()
  await page.getByRole("button", { name: "Delete" }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Confirm|Delete/ })
    .click()
  await expect(notice(page, refusal)).toBeVisible()
  expect((await page.request.get(`/api/itemTypes/${type.id}`)).status()).toBe(200)
})

/** The press that makes a new item type from a product's form. */
const newItemType = (page: Page) =>
  page.locator("#field-itemType").getByRole("button", { name: /Add new/i })

// CAT-31
test("an item type is made in one form from a product's, and the product has it at once", async ({
  page,
}) => {
  const name = word()
  const { id } = await product(page, `Of a new type ${name}`)
  await openForm(page, `collections/products/${id}`)
  await newItemType(page).click()
  const drawer = page.getByRole("dialog")
  await drawer.locator("input#field-title").fill(`Fan ${name}`)
  await drawer.locator("input#field-plural").fill("fans")
  await drawer.locator("input#field-skuCode").fill("fan")
  await drawer.locator("#action-save").click()
  await expect(notice(page, "successfully created")).toBeVisible()
  await expect(page.locator("#field-itemType")).toContainText(`Fan ${name}`)
  await drawer.getByRole("button", { name: "Close", exact: true }).first().click()
  await expect(drawer).toHaveCount(0)
  await publish(page).click()
  await expect
    .poll(
      async () => (await (await page.request.get(`/api/products/${id}`)).json()).itemType?.skuCode
    )
    .toBe("FAN")
})

// CAT-49
test("the form says who last changed a price, as soon as it is saved", async ({ page, admin }) => {
  const { id } = await product(page, `Priced ${word()}`)
  await openForm(page, `collections/products/${id}`)
  await page.getByRole("button", { name: "Price, stock and parcel" }).click()
  await page.locator("input#field-priceInINR").fill("1,250")
  await publish(page).click()
  await expect(success(page)).toBeVisible()
  const field = page.locator(".field-type").filter({ has: page.locator("input#field-priceInINR") })
  await expect(field.last()).toContainText(
    new RegExp(`${admin.email} changed this on \\d+ \\w+ \\d{4} at \\d+:\\d\\d`, "i")
  )
})

// CAT-33. Each press of a form or a list that saves, takes away or opens something, with the session gone and with the
// line cut. Payload's own words for the two were "You are not allowed to perform this action" and "Failed to fetch".
test.describe("a press that fails", () => {
  const NOT_REACHED = "The store wasn’t reached. Check your connection, then try again."
  const SIGNED_OUT = "You’ve been signed out. Sign in again, then"

  /** Opens something, and gives what presses it. */
  type Open = (page: Page, name: string) => Promise<() => Promise<void>>
  const confirm = (page: Page) =>
    page
      .getByRole("dialog")
      .getByRole("button", { name: /^(Confirm|Delete|Publish|Unpublish|Duplicate|Yes)/i })
      .last()
      .click()
  const inMenu = (page: Page, name: string) => async () => {
    await page.locator(".doc-controls__popup .popup-button, .doc-controls__dots").first().click()
    await page.getByRole("button", { name, exact: true }).click()
  }
  /** Ticks the rows of a list whose name holds this word. */
  const tick = async (page: Page, list: string, name: string) => {
    await page.goto(`/admin/collections/${list}?search=${name}`)
    await page
      .locator("tbody tr")
      .filter({ hasText: name })
      .first()
      .locator("input[type=checkbox]")
      .check()
  }
  const FORMS: Record<string, Open> = {
    "a product's form": async (page, name) => {
      const { id } = await product(page, `Form ${name}`)
      await openForm(page, `collections/products/${id}`)
      await title(page).fill(`Typed ${name}`)
      return () => publish(page).click()
    },
    "a product's form, as a draft": async (page, name) => {
      const { id } = await product(page, `Draft ${name}`)
      await openForm(page, `collections/products/${id}`)
      await title(page).fill(`Typed ${name}`)
      return () => page.locator("#action-save-draft").click()
    },
    "the form of a new item type": async (page, name) => {
      await openForm(page, "collections/itemTypes/create")
      await title(page).fill(`Typed ${name}`)
      await page.locator("input#field-plural").fill("new ones")
      await page.locator("input#field-skuCode").fill("NEW")
      return () => publish(page).click()
    },
    "a setting": async (page) => {
      await openForm(page, "globals/business")
      await page.locator("input#field-legalName").fill("Typed and never saved")
      return () => publish(page).click()
    },
  }
  const LISTS: Record<string, Open> = {
    "a bulk delete": async (page, name) => {
      await saved(page, "materials", { title: `Gone ${name}` })
      await tick(page, "materials", name)
      await page.getByRole("button", { name: "Delete" }).click()
      return () => confirm(page)
    },
    "the count in the list": async (page, name) => {
      await product(page, `Counted ${name}`)
      await page.goto(`/admin/collections/products?search=${name}`)
      const count = page.getByRole("textbox", { name: `Stock count of Counted ${name}` })
      await count.fill("44")
      return () => count.press("Enter")
    },
    "a delete from a form's menu": async (page, name) => {
      const { id } = await saved(page, "materials", { title: `Gone ${name}` })
      await openForm(page, `collections/materials/${id}`)
      await inMenu(page, "Delete")()
      return () => confirm(page)
    },
    "a form that opens over another": async (page, name) => {
      const { id } = await product(page, `Under it ${name}`)
      await openForm(page, `collections/products/${id}`)
      return () => newItemType(page).click()
    },
    "a product that is taken out of the store": async (page, name) => {
      const { id } = await product(page, `Hidden ${name}`)
      await openForm(page, `collections/products/${id}`)
      await inMenu(page, "Unpublish")()
      return () => confirm(page)
    },
    "a version that is brought back": async (page, name) => {
      const { id } = await product(page, `Version ${name}`)
      await saved(page, `products/${id}`, { subtitle: "Newer" })
      const { docs } = await (
        await page.request.get(`/api/products/versions?where[parent][equals]=${id}&sort=createdAt`)
      ).json()
      await page.goto(`/admin/collections/products/${id}/versions/${docs[0].id}`)
      await page.getByRole("button", { name: /Restore this version/i }).click()
      return () => confirm(page)
    },
  }

  for (const [what, open] of Object.entries(FORMS)) {
    test(`says so in ${what}, which keeps what was typed and saves it once all is well`, async ({
      page,
      context,
      admin,
    }) => {
      const press = await open(page, word())
      const typed = page.locator('input[value^="Typed"]').first()
      const words = await typed.inputValue()

      await context.setOffline(true)
      await press()
      await expect(notice(page, NOT_REACHED)).toBeVisible()
      await context.setOffline(false)
      await context.clearCookies()
      await press()
      await expect(notice(page, `${SIGNED_OUT} save.`)).toBeVisible()
      await expect(typed).toHaveValue(words)
      for (const technical of [/not allowed/, /fetch/i])
        await expect(notice(page, technical)).toHaveCount(0)
      // No case saves a setting here: others read them.
      if (what === "a setting") return

      await signIn(page, admin)
      await press()
      await expect(success(page)).toBeVisible()
      await expect(typed).toHaveValue(words)
    })
  }

  for (const [what, open] of Object.entries(LISTS)) {
    for (const { how, words, fail } of [
      {
        how: "the line is cut",
        words: NOT_REACHED,
        fail: (page: Page) => page.context().setOffline(true),
      },
      {
        how: "the session has ended",
        words: `${SIGNED_OUT} try again.`,
        fail: (page: Page) => page.context().clearCookies(),
      },
    ]) {
      test(`says so for ${what} when ${how}`, async ({ page }) => {
        const press = await open(page, word())
        await fail(page)
        await press()
        await expect(notice(page, words)).toBeVisible()
        for (const technical of [/not allowed/, /fetch/i])
          await expect(notice(page, technical)).toHaveCount(0)
      })
    }
  }

  test("says so once in a page that saves itself, and its words are saved once all is well", async ({
    page,
    context,
    admin,
  }) => {
    const name = word()
    const { id } = await saved(page, "pages", {
      title: `Itself ${name}`,
      hero: { type: "none" },
      layout: [{ blockType: "content" }],
      _status: "published",
    })
    const kept = async () =>
      (await (await page.request.get(`/api/pages/${id}?draft=true`)).json()).title
    await openForm(page, `collections/pages/${id}`)
    await context.setOffline(true)
    await title(page).press("End")
    for (const letters of [" one", " two", " three"]) {
      await page.keyboard.type(letters)
      await page.waitForTimeout(900)
    }
    await expect(page.locator("[data-sonner-toast]")).toHaveText(NOT_REACHED)
    await context.setOffline(false)
    await context.clearCookies()
    await page.keyboard.type(" four")
    await expect(notice(page, `${SIGNED_OUT} save.`)).toBeVisible()
    await signIn(page, admin)
    await page.keyboard.type(" five")
    await expect.poll(kept).toBe(`Itself ${name} one two three four five`)
    await page.request.delete(`/api/pages/${id}`)
  })

  test("says so in a list that is searched or turned, and the list stays", async ({
    page,
    context,
  }) => {
    await page.goto("/admin/collections/products")
    const rows = page.locator("tbody tr")
    await expect(rows.first()).toBeVisible()
    const before = await rows.count()
    await context.setOffline(true)
    await page.locator('input[placeholder^="Search"]').fill("zzz")
    await expect(notice(page, NOT_REACHED)).toBeVisible()
    await expect(rows).toHaveCount(before)
    await context.setOffline(false)
    await page.locator('input[placeholder^="Search"]').fill("zzzz")
    await expect(rows).toHaveCount(0)

    await context.clearCookies()
    await page.locator('input[placeholder^="Search"]').fill("")
    await expect(page).toHaveURL(/\/admin\/login\?redirect=/)
    await expect(notice(page, `${SIGNED_OUT} try again.`)).toBeVisible()
  })
})

/** What the form names over itself, once a page isn't published. */
const missingIn = (page: Page) =>
  page.locator(".banner").filter({ hasText: "isn’t published yet" }).getByRole("listitem")
/** A part of a page, with a link that leads nowhere in a row that is closed. */
const partWithBadLink = {
  blockType: "content",
  columns: [{ enableLink: true, link: { type: "custom", label: "Here", url: "/nowhere" } }],
}

// CAT-67. Payload draws only what is near the screen, and the last part of a long page is far below it.
test("a press on what is missing opens its field at the end of a long page too", async ({
  page,
}) => {
  const { id } = await saved(page, "pages?draft=true", {
    title: `Long ${word()}`,
    hero: { type: "none" },
    layout: [...Array.from({ length: 11 }, () => ({ blockType: "content" })), partWithBadLink],
  })
  await openForm(page, `collections/pages/${id}`)
  await publish(page).click()
  await missingIn(page).getByRole("button").click()
  await expect(page.locator("#field-layout__11__columns__0__link__url")).toBeFocused()
  await page.request.delete(`/api/pages/${id}`)
})

/**
 * Keeps back the store's answer to the next question of the form, or to another request, and gives what hands it over:
 * it ends a moment after the form has it.
 */
async function holdAnswer(page: Page, isHeld = isQuestion) {
  const { promise: isLetGo, resolve: letGo } = Promise.withResolvers<void>()
  const asked = page.waitForRequest(isHeld)
  let isTaken = false
  await page.route("**", async (route, request) => {
    if (isTaken || !isHeld(request)) return route.fallback()
    isTaken = true
    const answer = await route.fetch()
    await isLetGo
    await route.fulfill({ response: answer })
  })
  return {
    asked,
    handOver: async () => {
      letGo()
      await (await (await asked).response())?.finished()
      await page.waitForTimeout(500)
    },
  }
}

// Each answer says of each row whether it was closed when the form asked.
test("a row that a press opens stays open, whatever answer comes late", async ({ page }) => {
  const { id } = await saved(page, "pages?draft=true", {
    title: `Folded ${word()}`,
    hero: { type: "none" },
    layout: [partWithBadLink],
  })
  await openForm(page, `collections/pages/${id}`)
  await publish(page).click()
  await expect(missingIn(page)).toHaveCount(1)
  const question = await holdAnswer(page)
  await title(page).fill(`Unfolded ${word()}`)
  await question.asked
  await missingIn(page).getByRole("button").click()
  const field = page.locator("#field-layout__0__columns__0__link__url")
  await expect(field).toBeFocused()

  await question.handOver()
  await expect(field).toBeFocused()
  await page.request.delete(`/api/pages/${id}`)
})

/** Gives what has the browser draw nothing for a while, as a busy one does. Call it before a page is opened. */
async function busyBrowser(page: Page) {
  // React draws when its turn comes, by setImmediate where a browser has one. A timer waits its turn too.
  await page.addInitScript(() => {
    const waiting: (() => void)[] = []
    let isBusy = false
    const later = window.setTimeout.bind(window)
    const inTurn =
      (run: TimerHandler, ...given: unknown[]) =>
      () => {
        const go = () => typeof run === "function" && run(...given)
        if (isBusy) waiting.push(go)
        else go()
      }
    Object.assign(window, {
      setImmediate: (run: () => void) => later(inTurn(run)),
      setTimeout: (run: TimerHandler, wait?: number, ...given: unknown[]) =>
        later(inTurn(run, ...given), wait),
      setBusy(now: boolean) {
        isBusy = now
        if (!isBusy) waiting.splice(0).forEach((run) => later(run))
      },
    })
  })
  return (isBusy: boolean) =>
    page.evaluate(
      (now) => (window as unknown as { setBusy: (now: boolean) => void }).setBusy(now),
      isBusy
    )
}

// The form asks a moment after each change, and until a save was refused it asks for no check. So an answer that was on
// its way then takes every field for a right one, and a busy browser draws the form once for both.
test("what is missing is named when an older answer comes with the refusal", async ({ page }) => {
  const setBusy = await busyBrowser(page)
  const { id } = await saved(page, "itemTypes", {
    title: `Jar ${word()}`,
    plural: "Jars",
    skuCode: ownCode(),
  })
  await openForm(page, `collections/itemTypes/${id}`)
  const question = await holdAnswer(page)
  await title(page).fill("")
  await question.asked
  const refusal = await holdAnswer(page, (request) => request.method() === "PATCH")
  await publish(page).click()
  await refusal.asked

  await setBusy(true)
  await refusal.handOver()
  await question.handOver()
  await setBusy(false)
  const named = page.locator(".banner").filter({ hasText: "isn’t saved yet" })
  await expect(named.getByRole("listitem")).toHaveText(["Name: This field is required."])
  // Over the form and beside the field.
  await expect(page.getByText("This field is required.")).toHaveCount(2)
  await page.request.delete(`/api/itemTypes/${id}`)
})

// CAT-52: the same of a draft, which saves itself and says nothing over the form.
test("why a draft is refused stands under its field when an older answer comes with the refusal", async ({
  page,
}) => {
  const setBusy = await busyBrowser(page)
  const [name, letters] = [word(), ownCode()]
  await saved(page, "crafts?draft=true", { title: `Owner ${name}`, skuWord: `W${letters}` })
  const { id } = await saved(page, "crafts?draft=true", { title: `Later ${name}` })
  await openForm(page, `collections/crafts/${id}`)
  const question = await holdAnswer(page)
  const refusal = await holdAnswer(page, (request) => request.method() === "PATCH")
  await page.locator("input#field-skuWord").fill(`w${letters}`)
  await question.asked
  await refusal.asked

  await setBusy(true)
  await refusal.handOver()
  await question.handOver()
  await setBusy(false)
  await expect(page.getByText(`“Owner ${name}” has this word already. Type another.`)).toBeVisible()
})

test("what was mended is named no more, whatever answer comes late", async ({ page }) => {
  const { id } = await saved(page, "pages?draft=true", {
    title: `Unfinished ${word()}`,
    hero: { type: "none" },
    layout: [partWithBadLink],
  })
  await openForm(page, `collections/pages/${id}`)
  await title(page).fill("")
  await publish(page).click()
  await expect(missingIn(page)).toHaveCount(2)
  // The form asks about a title of a space alone, and its answer comes once a new one is typed.
  const question = await holdAnswer(page)
  await title(page).fill(" ")
  await question.asked
  await title(page).fill(`Finished ${word()}`)
  await question.handOver()
  await expect(missingIn(page)).toHaveCount(1)
  await page.request.delete(`/api/pages/${id}`)
})

// Payload takes an answer as if nothing had changed since the form asked, and asks no more about what did.
test("a field that is mended while the store still answers loses its mark", async ({ page }) => {
  const { id } = await saved(page, "itemTypes", {
    title: `Crate ${word()}`,
    plural: "Crates",
    skuCode: ownCode(),
  })
  await openForm(page, `collections/itemTypes/${id}`)
  await title(page).fill("")
  await publish(page).click()
  const field = page.locator(".field-type.text").filter({ has: title(page) })
  await expect(field.getByText("This field is required.")).toBeVisible()
  const question = await holdAnswer(page)
  await page.locator("input#field-plural").fill("Large crates")
  await question.asked
  await title(page).fill(`Mended ${word()}`)
  await question.handOver()
  await expect(field.getByText("This field is required.")).toHaveCount(0)
  await page.request.delete(`/api/itemTypes/${id}`)
})

// Each answer is about the form as it was when the form asked. Nobody can press anything in a form while it is saved by a
// press. A page saves itself, and the answer after that brings what was saved for the form to take over.
test.describe("what somebody does while the store still answers stays done", () => {
  type Press = Readonly<{
    /** The links that a page begins with. */
    links?: string[]
    tab: string
    press: (page: Page) => Promise<void>
    /** What the form shows of it, and what that is once the press has done its work. */
    held: (page: Page) => Promise<unknown>
    left: unknown
  }>
  const inMenu = async (page: Page, row: string, press: string) => {
    await page.locator(`#${row} .array-actions__button`).click()
    await page.locator(".popup-button-list").getByRole("button", { name: press }).click()
  }
  const values = (fields: Locator) =>
    fields.evaluateAll((all) => all.map((each) => (each as HTMLInputElement).value))

  const sizes = (page: Page) => values(page.getByLabel("In cm", { exact: true }))
  const box = (page: Page) => page.locator("input#field-enableVariants")
  const IN_A_PRODUCT: Record<string, Press> = {
    "a row is added": {
      tab: "Facts",
      press: (page) => page.getByRole("button", { name: "Add Measurement" }).click(),
      held: sizes,
      left: ["11", "22", ""],
    },
    "a row is removed": {
      tab: "Facts",
      press: (page) => inMenu(page, "sizes-row-0", "Remove"),
      held: sizes,
      left: ["22"],
    },
    "a row is moved": {
      tab: "Facts",
      press: (page) => inMenu(page, "sizes-row-1", "Move Up"),
      held: sizes,
      left: ["22", "11"],
    },
    "a box is ticked": {
      tab: "Price, stock and parcel",
      press: (page) => box(page).check(),
      // The price of a product that is sold as options is each option's.
      held: async (page) => [
        await box(page).isChecked(),
        await page.getByLabel("Price, ₹").isVisible(),
      ],
      left: [true, false],
    },
  }

  const greeting = (page: Page) => page.locator('input[name="hero.greeting"]')
  const labels = (page: Page) =>
    values(page.locator('input[name^="hero.links."][name$=".link.label"]'))
  const IN_A_PAGE: Record<string, Press> = {
    "two fields are typed in": {
      tab: "Hero",
      press: async (page) => {
        await greeting(page).fill("Aaiye!")
        await title(page).fill("The last one")
      },
      held: async (page) => [await greeting(page).inputValue(), await title(page).inputValue()],
      left: ["Aaiye!", "The last one"],
    },
    "a row is added": {
      links: ["One"],
      tab: "Hero",
      press: (page) => page.getByRole("button", { name: "Add Link" }).click(),
      held: labels,
      left: ["One", ""],
    },
    "a row is removed": {
      tab: "Hero",
      press: (page) => inMenu(page, "hero-links-row-0", "Remove"),
      held: labels,
      left: ["Two"],
    },
    "a row is moved": {
      tab: "Hero",
      press: (page) => inMenu(page, "hero-links-row-1", "Move Up"),
      held: labels,
      left: ["Two", "One"],
    },
  }

  const FORMS = {
    "a change": {
      presses: IN_A_PRODUCT,
      open: async (page: Page) => {
        const rows = [11, 22].map((centimetres) => ({ measure: "length", centimetres }))
        const { id } = await product(page, `Crate ${word()}`, { sizes: rows })
        return `collections/products/${id}`
      },
      isHeld: isQuestion,
    },
    "a page has saved itself": {
      presses: IN_A_PAGE,
      open: async (page: Page, labels = ["One", "Two"]) => {
        const links = labels.map((label) => ({ link: { type: "custom", label, url: "/about" } }))
        const { id } = await saved(page, "pages?draft=true", {
          title: `Saves itself ${word()}`,
          hero: { type: "photographs", greeting: "Namaskar!", links },
          layout: [{ blockType: "content" }],
        })
        return `collections/pages/${id}`
      },
      // It asks where its preview is too.
      isHeld: (request: Request) =>
        isQuestion(request) && request.postData()!.includes("returnPreviewURL"),
    },
  }
  for (const [when, { presses, open, isHeld }] of Object.entries(FORMS))
    for (const [what, { links, tab, press, held, left }] of Object.entries(presses))
      test(`${what}, before the answer after ${when}`, async ({ page }) => {
        await openForm(page, await open(page, links))
        await page.locator(".tabs-field__tab-button").filter({ hasText: tab }).click()
        const question = await holdAnswer(page, isHeld)
        await title(page).fill(`Changed ${word()}`)
        await question.asked
        await press(page)
        await question.handOver()
        await expect.poll(() => held(page)).toEqual(left)
      })
})

// It asks again about what was changed while the store answered. Were a field never the same as in the form's own question,
// it would ask at each answer, for as long as the form is open.
test("a form asks the store about a change, and then no more", async ({ page }) => {
  const rows = [11, 22].map((centimetres) => ({ measure: "length", centimetres }))
  const ofProduct = await product(page, `Asks ${word()}`, { sizes: rows })
  const ofPage = await saved(page, "pages?draft=true", {
    title: `Asks ${word()}`,
    layout: [{ blockType: "content", columns: [{ richText: richText(line(say("Words."))) }] }],
  })
  const buffer = await picture().webp().toBuffer()
  const file = { name: `${word()}.webp`, mimeType: "image/webp", buffer }
  const retitle = () => title(page).fill(`Changed ${word()}`)
  let [asked, answered, last] = [0, 0, 0]
  const note = (request: Request) => {
    if (!isQuestion(request)) return
    answered += 1
    last = Date.now()
  }
  page.on("request", (request) => (asked += Number(isQuestion(request))))
  page.on("requestfinished", note)
  page.on("requestfailed", note)
  for (const [form, change] of [
    [`products/${ofProduct.id}`, retitle],
    // It asks about what it has saved by itself too.
    [`pages/${ofPage.id}`, retitle],
    ["media/create", () => page.locator('input[type="file"]').setInputFiles(file)],
  ] as const) {
    await openForm(page, `collections/${form}`)
    asked = answered = 0
    await change()
    // A form asks within a quarter of a second of an answer, if it does.
    const isSilent = () => asked > 0 && asked === answered && Date.now() - last > 1_000
    await expect.poll(isSilent, form).toBe(true)
  }
  await page.request.delete(`/api/pages/${ofPage.id}`)
})

// CAT-67
test("a page that can't be published says what is missing, and a press on it opens the field", async ({
  page,
}) => {
  const name = word()
  const { id } = await saved(page, "pages?draft=true", {
    title: `Unfinished ${name}`,
    hero: {
      type: "lowImpact",
      links: [{ link: { type: "custom", label: "See all", url: "/no-such-page" } }],
    },
    layout: [
      { blockType: "content" },
      {
        blockType: "content",
        columns: [{ enableLink: true, link: { type: "custom", label: "Here", url: "/nowhere" } }],
      },
    ],
  })
  await openForm(page, `collections/pages/${id}`)
  await title(page).fill("")
  await publish(page).click()
  const missing = page.locator(".banner").filter({ hasText: "isn’t published yet" })
  await expect(missing.getByRole("listitem")).toHaveText([
    "Title: Type the title. It is the page’s heading.",
    /^Hero › Link 1 › .*“See all” leads nowhere: the store has no page at \/no-such-page\.$/,
    /^Content › .*“Here” leads nowhere: the store has no page at \/nowhere\.$/,
  ])
  // Under a tab that is closed, in a row that is closed.
  await missing.getByRole("button").nth(2).click()
  await expect(page.locator("#field-layout__1__columns__0__link__url")).toBeFocused()
  await missing.getByRole("button").first().click()
  await expect(title(page)).toBeFocused()

  // The draft saves itself all the same, and what is mended is named no more.
  await page.keyboard.type(`Finished ${name}`)
  await expect(missing.getByRole("listitem")).toHaveCount(2)
  await expect
    .poll(async () => (await (await page.request.get(`/api/pages/${id}?draft=true`)).json()).title)
    .toBe(`Finished ${name}`)
  await expect(missing.getByRole("listitem")).toHaveCount(2)
  for (const at of [0, 1]) {
    await missing.getByRole("button").first().click()
    await expect(page.locator("input:focus")).toHaveValue(at === 0 ? "/no-such-page" : "/nowhere")
    await page.keyboard.press("ControlOrMeta+A")
    await page.keyboard.type("/about")
  }
  await expect(missing).toHaveCount(0)
  await expect(publish(page)).toBeEnabled()
  await publish(page).click()
  await expect(success(page)).toBeVisible()
  await page.request.delete(`/api/pages/${id}`)
})

// The store sends what the fields hold first, and then the parts that it draws for them, such as the price's. On a slow
// line somebody types between the two, and what the panel can't draw yet it puts back.
test("a price that is typed while the end of an answer is still on its way keeps each digit", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const own = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      const response = await own(input, init)
      const line = window as unknown as { isHeld?: boolean; handOver?: () => void }
      if (!line.isHeld || !new Headers(init?.headers).has("next-action")) return response
      const body = await response.text()
      const end = body.indexOf("\n", body.indexOf("\n1:{") + 1) + 1
      const bytes = new TextEncoder()
      line.isHeld = false
      const inTwo = new ReadableStream({
        start(sent) {
          sent.enqueue(bytes.encode(body.slice(0, end)))
          line.handOver = () => {
            sent.enqueue(bytes.encode(body.slice(end)))
            sent.close()
          }
        },
      })
      return new Response(inTwo, response)
    }
  })
  const { id } = await saved(page, "products?draft=true", { title: `Half ${word()}` })
  await openForm(page, `collections/products/${id}`)
  await page
    .locator(".tabs-field__tab-button")
    .filter({ hasText: "Price, stock and parcel" })
    .click()
  const price = page.getByLabel("Price, ₹")
  await expect(price).toBeVisible()
  await page.evaluate(() => Object.assign(window, { isHeld: true }))
  await title(page).fill(`Half ${word()}`)
  await page.waitForFunction(() => "handOver" in window)
  await price.pressSequentially("1499", { delay: 100 })
  await page.evaluate(() => (window as unknown as { handOver: () => void }).handOver())
  await price.blur()
  await expect(price).toHaveValue("1,499")
})
