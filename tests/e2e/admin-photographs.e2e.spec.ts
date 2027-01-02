import sharp from "sharp"

import { login } from "../helpers/login"
import { discAt, picture } from "../stack/uploads"
import { diaryOf, expect, test, type Page } from "./fixtures"
import { notice, openForm, saved, word } from "./panel"

// How the store owner looks after photographs in the admin panel (step 2, CAT-25, CAT-26, CAT-36, CAT-56 and CAT-58).
// Each case has photographs and products of its own, so that none changes what another reads.

test.beforeEach(async ({ page, admin }) => {
  await login({ page, user: admin })
})

const nameOf = (words: string) => `${words}-${word()}`
async function add(page: Page, name: string, buffer: Buffer, alt = name) {
  const file = { name: `${name}.webp`, mimeType: "image/webp", buffer }
  const added = await page.request.post("/api/media", {
    multipart: { file, _payload: JSON.stringify({ alt }) },
  })
  await expect(added).toBeOK()
  return (await added.json()).doc as { id: number; filename: string }
}
async function product(page: Page, title: string, photographs: object[]) {
  const diary = await diaryOf(page.request)
  return saved(page, "products", { ...diary, title, slug: title.toLowerCase(), photographs })
}
const hasLoaded = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0

// CAT-25. The order is the one of the form, and the page follows it.
test("moving a photograph on a product's form moves it in the shop, and the form says so", async ({
  page,
  browser,
}) => {
  const title = nameOf("Three-views")
  const photographs = []
  for (const alt of ["The front", "The side", "The back"])
    photographs.push({
      image: (await add(page, nameOf("view"), await picture().webp().toBuffer(), alt)).id,
    })
  const { id, slug } = await product(page, title, photographs)
  const visitor = await (await browser.newContext()).newPage()
  const shown = async () => {
    await visitor.goto(`/products/${slug}`)
    return visitor
      .getByRole("region", { name: "Photos" })
      .getByRole("img")
      .evaluateAll((all) => all.map((each) => (each as HTMLImageElement).alt))
  }
  expect(await shown()).toEqual(["The front", "The side", "The back"])

  await page.goto(`/admin/collections/products/${id}`)
  await expect(page.getByText(/moving one here moves it there too/)).toBeVisible()
  await expect(page.getByText(/unless another is marked as the main photograph/)).toBeVisible()
  // Payload gives the button no name.
  await page.locator("#photographs-row-2 .array-actions__button").click()
  await page.getByRole("button", { name: "Move Up" }).click()
  const answer = page.waitForResponse(
    (answer) =>
      answer.url().includes(`/api/products/${id}`) && answer.request().method() === "PATCH"
  )
  await page.locator("#action-save").click()
  expect((await answer).status()).toBe(200)
  expect(await shown()).toEqual(["The front", "The back", "The side"])
})

// CAT-58: shoppers see the product without it, and the store owner goes on with what is left.
test("a product whose photograph is deleted takes a new count in the list, and is published from its form", async ({
  page,
}) => {
  const title = nameOf("Left")
  const [front, side] = [
    await add(page, nameOf("front"), await picture().webp().toBuffer()),
    await add(page, nameOf("side"), await picture().webp().toBuffer()),
  ]
  const { id } = await product(page, title, [{ image: front.id }, { image: side.id }])
  await expect(await page.request.delete(`/api/media/${side.id}`)).toBeOK()
  await page.goto(`/admin/collections/products?search=${title}`)
  const count = page.getByRole("textbox", { name: `Stock count of ${title}` })
  await count.fill("41")
  await count.press("Enter")
  await expect(notice(page, `${title}: 41 in stock.`)).toBeVisible()
  await openForm(page, `collections/products/${id}`)
  await expect(page.locator("#photographs-row-0")).toBeVisible()
  await expect(page.locator("#photographs-row-1")).toHaveCount(0)
  await page.locator("input#field-subtitle").fill("Seen from the front")
  await page.locator("#action-save").click()
  await expect(notice(page, "Saved. This product is on sale")).toBeVisible()
})

// CAT-26
test("the list of products shows each one's main photograph, small", async ({ page }) => {
  const title = nameOf("Listed")
  const [front, side] = [
    await add(page, nameOf("front"), await picture(900, 900).webp().toBuffer()),
    await add(page, nameOf("side"), await picture(900, 900).webp().toBuffer()),
  ]
  await product(page, title, [{ image: front.id }, { image: side.id, main: true }])
  await page.goto(`/admin/collections/products?search=${title}`)
  const row = page.getByRole("row", { name: title })
  const thumbnail = row.getByRole("img", { name: side.filename })
  await expect(thumbnail).toBeVisible()
  expect(await thumbnail.evaluate(hasLoaded)).toBe(true)
  // The small copy, and not the photograph itself (CAT-38).
  expect(
    await thumbnail.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])
  ).toEqual([320, 400])
})

// CAT-36. Payload's own drawer takes any number, and leaves out what is no photograph without a word.
test("the drawer that takes many photographs says at once why it can't take some", async ({
  page,
}) => {
  await page.goto("/admin/collections/media")
  await page.getByRole("button", { name: "Bulk Upload" }).click()
  const buffer = await picture().webp().toBuffer()
  const files = (count: number) =>
    Array.from({ length: count }, (_, at) => ({
      name: `${at}.webp`,
      mimeType: "image/webp",
      buffer,
    }))
  const choose = async (chosen: ReturnType<typeof files>) => {
    const asked = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "Select a file" }).click()
    await (await asked).setFiles(chosen)
  }
  await choose(files(13))
  await expect(
    page.getByText("You chose 13 photographs, and 12 can be added at a time.")
  ).toBeVisible()
  const large = {
    name: "large.webp",
    mimeType: "image/webp",
    buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
  }
  await choose([...files(2), large])
  await expect(page.getByText("large.webp is larger than 10 MB.")).toBeVisible()
  await expect(page.getByText(/files to upload/i)).toHaveCount(0)
  await choose(files(12))
  await expect(page.getByText(/12 files to upload/i).first()).toBeVisible()
})

// What only the store can know of a file, it says beside it.
test("a photograph that the store refuses keeps its reason on the form", async ({ page }) => {
  await page.goto("/admin/collections/media/create")
  const buffer = (await picture(400, 400).jpeg().toBuffer()).subarray(0, 400)
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "half.jpg", mimeType: "image/jpeg", buffer })
  await page.locator("#action-save").click()
  await expect(page.getByText(/This photograph can’t be opened/).first()).toBeVisible()
})

test("of several photographs at once, the one that the store refuses stays, and its form says why", async ({
  page,
}) => {
  await page.goto("/admin/collections/media")
  await page.getByRole("button", { name: "Bulk Upload" }).click()
  const whole = await picture(400, 400).jpeg().toBuffer()
  const files = [whole, whole.subarray(0, 400)].map((buffer, at) => ({
    name: `${at}.jpg`,
    mimeType: "image/jpeg",
    buffer,
  }))
  const asked = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "Select a file" }).click()
  await (await asked).setFiles(files)
  await expect(page.getByText(/2 files to upload/i).first()).toBeVisible()
  await page.getByRole("button", { name: /^Save/ }).first().click()
  await expect(page.getByText(/1 file to upload/i).first()).toBeVisible()
  await expect(page.locator(".banner").getByText(/This photograph can’t be opened/)).toBeVisible()
})

// CAT-56
test("the store owner marks the point that stays in view, and the small copy is cut round it", async ({
  page,
}) => {
  const { id } = await add(page, nameOf("wide"), await discAt(0.9, 0.5).webp().toBuffer())
  await page.goto(`/admin/collections/media/${id}`)
  await page.getByRole("button", { name: "Edit Image" }).click()
  // After the two numbers of the crop, which have no name for a test to find them by either.
  await page.getByRole("spinbutton").nth(2).fill("90")
  await page.getByRole("button", { name: "Apply Changes" }).click()
  const answer = page.waitForResponse(
    (answer) => answer.url().includes(`/api/media/${id}`) && answer.request().method() === "PATCH"
  )
  await page.locator("#action-save").click()
  expect((await answer).status()).toBe(200)
  const { focalX, sizes } = await (await page.request.get(`/api/media/${id}`)).json()
  expect(focalX).toBe(90)
  const copy = await (await page.request.get(sizes.small.url)).body()
  const { data, info } = await sharp(copy).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  // The copy is the last 320 of the photograph's 1,200 pixels, so the disc's middle, at 1,080, is its 200th.
  expect([info.width, data[(200 * info.width + 200) * 3]! > 160]).toEqual([320, true])
})

// CAT-58
test("the list marks a photograph that nothing uses, and its form says where one shows", async ({
  page,
}) => {
  const [used, unused] = [
    await add(page, nameOf("used"), await picture().webp().toBuffer()),
    await add(page, nameOf("unused"), await picture().webp().toBuffer()),
  ]
  const title = nameOf("Shows-it")
  const { id } = await product(page, title, [{ image: used.id }])
  await page.goto("/admin/collections/media?limit=100&sort=-createdAt")
  await expect(page.getByRole("row", { name: used.filename })).toContainText(title)
  await expect(page.getByRole("row", { name: unused.filename })).toContainText("Not used")

  await page.getByRole("link", { name: "See them alone" }).click()
  await expect(page.getByRole("row", { name: unused.filename })).toBeVisible()
  await expect(page.getByRole("row", { name: used.filename })).toHaveCount(0)

  await page.goto(`/admin/collections/media/${used.id}`)
  await expect(page.getByRole("link", { name: title })).toHaveAttribute(
    "href",
    `/admin/collections/products/${id}`
  )
  await page.goto(`/admin/collections/media/${unused.id}`)
  await expect(page.getByText("Nothing uses this photograph.")).toBeVisible()
})
