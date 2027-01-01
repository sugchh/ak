import type { Request } from "@playwright/test"
import sharp from "sharp"

import { diaryOf, expect, signIn, test, type Page } from "../fixtures"
import { discAt } from "../../stack/uploads"
import { waitForStillPage } from "./checks"

// How a product's page shows its photographs, and what the store's resizer hands out (CAT-56, CAT-57, PRD-23 and
// PRD-26). product.e2e.spec.ts has the gallery itself.

const DIARY = "/products/sky-blue-floral-diary"
/** The first photograph of the store's own sample diary. */
const FIRST = "sky-blue-floral-diary-1.webp"
const first = (page: Page) =>
  page.getByRole("main").getByRole("region", { name: "Photos" }).getByRole("img").first()

/** The widths at which a page asks the resizer for one file, each time that it asks. */
function widthsOf(page: Page, file: string) {
  const widths: string[] = []
  page.on("request", (request: Request) => {
    const { pathname, searchParams } = new URL(request.url())
    if (pathname === "/_next/image" && searchParams.get("url")?.includes(file))
      widths.push(searchParams.get("w")!)
  })
  return widths
}

/** Waits until each photograph that the page shows at this width is drawn. */
const allDrawn = (page: Page) =>
  expect
    .poll(() =>
      page.getByRole("main").evaluate((main) => {
        const shown = [...main.querySelectorAll("img")].filter((img) => img.checkVisibility())
        return shown.filter((img) => !img.complete || img.naturalWidth === 0).length
      })
    )
    .toBe(0)

// Next.js asks for it in the page's head, by a list of widths of its own, and then the photograph asks by another.
// On a laptop its thumbnail shows beside it.
test("a product's first photograph is downloaded once, at one width", async ({ page }) => {
  const widths = widthsOf(page, FIRST)
  const answer = await page.goto(DIARY)
  const [head] = (await answer!.text()).split("</head>")
  expect(head!.match(/<link rel="preload" as="image"/g)).toHaveLength(1)
  await waitForStillPage(page)
  await allDrawn(page)
  expect(widths).toHaveLength(1)
})

// The words stand where the photograph would, and they are all that a shopper has of it then.
test("a photograph that doesn't load shows its words in its place", async ({ page }) => {
  await page.route(/\/_next\/image/, (route) => route.abort())
  await page.goto(DIARY)
  await waitForStillPage(page)
  const photograph = first(page)
  await expect(photograph).toHaveAccessibleName(/^Sky Blue Floral Diary standing closed/)
  const box = (await photograph.boundingBox())!
  expect(box.width / box.height).toBeCloseTo(4 / 5, 2)
  /** How many dots of the photograph's place are as dark as its words. */
  const inked = async () => {
    const { data } = await sharp(await photograph.screenshot())
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true })
    return data.filter((grey) => grey < 110).length
  }
  const withWords = await inked()
  await photograph.evaluate((img) => (img.style.color = "transparent"))
  expect(withWords - (await inked())).toBeGreaterThan(300)
})

test("the point that the store owner marked stays in view where a page cuts the photograph", async ({
  page,
  admin,
  browser,
}) => {
  const owner = await (await browser.newContext()).newPage()
  await signIn(owner, admin)
  const name = `marked-${test.info().project.name}-${Date.now()}`
  const file = {
    name: `${name}.webp`,
    mimeType: "image/webp",
    buffer: await discAt(0.95, 0.5, { width: 1500, height: 500 }).webp().toBuffer(),
  }
  const added = await owner.request.post("/api/media", {
    multipart: { file, _payload: JSON.stringify({ alt: "A red disc", focalX: 95, focalY: 50 }) },
  })
  await expect(added).toBeOK()
  const { id: image } = (await added.json()).doc
  const made = await owner.request.post("/api/products", {
    data: {
      ...(await diaryOf(owner.request)),
      title: name,
      slug: name,
      photographs: [{ image }],
    },
  })
  await expect(made).toBeOK()

  await page.goto(`/products/${name}`)
  await waitForStillPage(page)
  await allDrawn(page)
  const { data } = await sharp(await first(page).screenshot())
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  let red = 0
  for (let at = 0; at < data.length; at += 3) if (data[at]! > 160 && data[at + 2]! < 90) red += 1
  // The disc is a tenth of the photograph's height across its middle to its edge, and the height is all there.
  const radius = (await first(page).boundingBox())!.height / 10
  expect(
    red / (Math.PI * radius ** 2 * (page.viewportSize()!.width < 700 ? 2.625 ** 2 : 1))
  ).toBeGreaterThan(0.9)
  await expect(await owner.request.delete(`/api/products/${(await made.json()).doc.id}`)).toBeOK()
  await expect(await owner.request.delete(`/api/media/${image}`)).toBeOK()
})

// CAT-57
test("the resizer serves the store's own photographs alone, and follows no redirect", async ({
  page,
}) => {
  const resized = async (address: string) => {
    const answer = await page.request.get(
      `/_next/image?${new URLSearchParams({ url: address, w: "640", q: "75" })}`
    )
    return { status: answer.status(), type: answer.headers()["content-type"] }
  }
  expect(await resized(`/api/media/file/${FIRST}`)).toEqual({
    status: 200,
    type: expect.stringMatching(/^image\//),
  })
  for (const other of [
    "https://example.com/picture.jpg",
    "//example.com/picture.jpg",
    "http://127.0.0.1:4110/health",
    "http://localhost:3200/icon.png",
    "/favicon.ico",
    "/icon.png",
    "/api/users/me",
    "/api/media/file/../../users/me",
    "/api/media/../users/me",
    "file:///etc/passwd",
  ])
    expect((await resized(other)).status, other).toBe(400)
  for (const none of ["/api/media/file/no-such.webp", "/api/media/file/..%2F..%2Fusers%2Fme"])
    expect((await resized(none)).status, none).toBeGreaterThanOrEqual(400)
  // Next.js leads an address with a slash at its end to the one without it, and the photograph is there.
  const led = await page.request.get(`/api/media/file/${FIRST}/`, { maxRedirects: 0 })
  expect(led.status()).toBe(308)
  expect((await resized(`/api/media/file/${FIRST}/`)).status).toBeGreaterThanOrEqual(400)
})
