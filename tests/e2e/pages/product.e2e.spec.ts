import type { Locator } from "@playwright/test"

import { diaryOf, expect, ownSku, signIn, test, type Page } from "../fixtures"
import { photograph } from "../../stack/photograph.mjs"
import { KEYS } from "../../stack/settings.mjs"
import { faultsOf, heard, listen, storeFaultsOf, waitForStillPage } from "./checks"

// A product's page as the drawings of a saree and of the sold diary have it, with the diary of the store's own sample
// data. The numbers are the drawings' own (SareeLaptop, SoldPieceLaptop, SareePhone and SoldPiecePhone).
const DIARY = "/products/sky-blue-floral-diary"
const main = (page: Page) => page.getByRole("main")
/** The admin panel's preview of a product, which opens for the store owner alone. */
const previewOf = (slug: string) =>
  `/next/preview?${new URLSearchParams({
    path: `/products/${slug}`,
    previewSecret: KEYS.PREVIEW_SECRET,
  })}`
const open = async (page: Page) => {
  await page.goto(DIARY)
  await waitForStillPage(page)
  await page.evaluate(() => document.fonts.ready)
}
const partsOf = (page: Page) => {
  const photos = main(page).getByRole("region", { name: "Photos" })
  return {
    photos,
    title: main(page).getByRole("heading", { level: 1 }),
    price: main(page).getByText("₹750", { exact: true }).first(),
    about: main(page).getByRole("region", { name: "About this piece" }),
    seller: main(page).locator("details"),
    /** What leads to each photograph at this width: a dot on a phone, and a thumbnail on a wider screen. */
    thumbnails: main(page).getByRole("button", { name: /Photo \d of 3$/ }),
  }
}
const box = async (part: Locator) => (await part.boundingBox())!

const DRAWN = {
  laptop: {
    size: { width: 1440, height: 900 },
    // The photograph beside its thumbnails, and the sheet of its words level with its top.
    photo: { x: 150, width: 558, corner: "24px" },
    sheet: { x: 732, width: 644, corner: "24px", padding: "32px" },
    title: "39.9968px",
    price: "23.9984px",
    term: 168,
  },
  phone: {
    size: { width: 390, height: 844 },
    photo: { x: 20, width: 350, corner: "16px" },
    sheet: { x: 20, width: 350, corner: "16px", padding: "16px" },
    title: "30px",
    price: "20px",
    term: 104,
  },
} as const

async function expectDrawn(page: Page, drawn: (typeof DRAWN)[keyof typeof DRAWN]) {
  await page.setViewportSize(drawn.size)
  await open(page)
  const { photos, title, price, about } = partsOf(page)
  const photo = photos.getByRole("img").first()
  const at = await box(photo)
  expect([at.x, at.width, at.height]).toEqual([
    drawn.photo.x,
    drawn.photo.width,
    drawn.photo.width * 1.25,
  ])
  await expect(photo).toHaveCSS("border-radius", drawn.photo.corner)
  await expect(title).toHaveCSS("font-size", drawn.title)
  await expect(price).toHaveCSS("font-size", drawn.price)

  const sheet = await box(about)
  expect([sheet.x, sheet.width]).toEqual([drawn.sheet.x, drawn.sheet.width])
  await expect(about).toHaveCSS("border-radius", drawn.sheet.corner)
  await expect(about).toHaveCSS("padding-left", drawn.sheet.padding)
  await expect(about).toHaveCSS("background-color", "rgb(255, 251, 244)")
  expect((await box(about.getByRole("term").first())).width).toBe(drawn.term)
  const words = await box(about.getByRole("definition").first())
  expect(words.x).toBe(drawn.sheet.x + parseFloat(drawn.sheet.padding) + drawn.term + 16)
}

test("stands on a laptop as its drawings have it", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has drawings of its own")
  await expectDrawn(page, DRAWN.laptop)
  // The words' first sheet starts level with the photograph.
  const sheet = partsOf(page).title.locator("xpath=ancestor::div[contains(@class, 'bg-cotton')]")
  expect((await box(sheet)).y).toBeCloseTo((await box(partsOf(page).photos)).y, 0)
})

test("stands on a phone as its drawings have it", async ({ page, isMobile }) => {
  test.skip(!isMobile, "a laptop has drawings of its own")
  await expectDrawn(page, DRAWN.phone)
})

// CAT-1 and CAT-4
test("says what the store holds of a product, its price in rupees", async ({ page }) => {
  await open(page)
  await expect(page).toHaveTitle("Sky Blue Floral Diary | ArtisanKatha")
  const { title, price, about, seller } = partsOf(page)
  await expect(title).toHaveText("Sky Blue Floral Diary")
  await expect(price).toBeVisible()
  const shown = main(page)
  await expect(shown.getByText("Kantha from Birbhum, West Bengal.")).toBeVisible()
  await expect(shown.getByText("incl. GST")).toBeVisible()
  await expect(shown.getByText("3 left in this batch")).toBeVisible()
  await expect(about.getByText("A vivid sky-blue diary cover")).toBeVisible()
  const terms = await about.getByRole("term").allTextContents()
  expect(terms).toEqual(["Material", "Length", "Width", "What’s included", "Care"])
  await expect(about.getByRole("definition").first()).toHaveText("Textile and paper")

  const facts = seller.getByRole("definition")
  await expect(facts.first()).toBeHidden()
  await seller.getByText("Seller details").click()
  await expect(facts).toHaveText([
    "Diary",
    "1\u00a0piece",
    "₹750 inclusive of all taxes",
    "India",
    "KANTHA-DIA-001",
  ])
  await expect(facts.last()).toBeVisible()
})

// CAT-3, as the drawings of a saree, a made-to-order piece, an assorted one, one with options and a sold one have it:
// a tag beside the price, and a small batch's count there instead.
const [COTTON, KAJAL] = ["rgb(255, 251, 244)", "rgb(34, 28, 22)"]
const [RANI, CLEAR] = ["rgb(199, 51, 106)", "rgba(0, 0, 0, 0)"]
const [NEEM, NEEM_SOFT] = ["rgb(47, 93, 58)", "rgb(227, 236, 223)"]
const NOTE = "Each set is a little different. We’ll pick one for you."
const TAGS = {
  "One of a kind": {
    data: { stockNature: "one_of_a_kind", inventory: 1 },
    look: { color: RANI, "background-color": COTTON, "border-top-color": RANI },
    under: ["The piece in the photos is the one you get."],
  },
  "Made to order": {
    data: { stockNature: "made_to_order", daysToMake: { from: 21, to: 28 } },
    look: { color: COTTON, "background-color": RANI, "border-top-color": RANI },
    under: ["Made after you order."],
  },
  "Assorted design": {
    data: { stockNature: "assorted", assortedNote: NOTE, inventory: 3 },
    look: { color: NEEM, "background-color": NEEM_SOFT, "border-top-color": CLEAR },
    under: ["3 left in this batch", NOTE],
  },
  "Sold out": {
    data: { inventory: 0 },
    look: { color: KAJAL, "background-color": COTTON, "border-top-color": KAJAL },
    under: [],
  },
} as const

for (const [words, { data, look, under }] of Object.entries(TAGS))
  test(`says "${words}" in a tag beside the price, as its drawings have it`, async ({
    page,
    admin,
    browser,
    isMobile,
  }) => {
    const owner = await (await browser.newContext()).newPage()
    await signIn(owner, admin)
    const slug = `tag-${words.replaceAll(" ", "-").toLowerCase()}-${test.info().project.name}`
    const sku = await ownSku(owner.request)
    const whole = { ...(await diaryOf(owner.request)), ...data, slug, sku, _status: "published" }
    const made = await owner.request.post("/api/products", { data: whole })
    await expect(made).toBeOK()
    await page.setViewportSize(DRAWN[isMobile ? "phone" : "laptop"].size)
    await page.goto(`/products/${slug}`)
    await page.evaluate(() => document.fonts.ready)

    const tag = main(page).getByText(words, { exact: true })
    const drawn = { "border-radius": "8px", "font-size": "12px", "text-transform": "uppercase" }
    for (const [name, value] of Object.entries({ ...look, ...drawn }))
      await expect(tag).toHaveCSS(name, value)
    const lineOf = (part: Locator) => part.locator("xpath=ancestor-or-self::p")
    const row = lineOf(tag)
    await expect(row).toContainText("₹750 incl. GST")
    const [at, tax] = [await box(tag), await box(row.getByText("incl. GST"))]
    expect(at.height).toBe(24)
    expect(at.x - (tax.x + tax.width)).toBeCloseTo(16, 0)
    expect(Math.abs(at.y + at.height / 2 - (tax.y + tax.height / 2))).toBeLessThan(3)

    // What the tag means, and how many are left, each on a line of its own under it.
    let above = await box(row)
    for (const line of under) {
      const next = await box(lineOf(main(page).getByText(line, { exact: true })))
      expect(next.y - (above.y + above.height), line).toBeCloseTo(isMobile ? 12 : 8, 0)
      expect(next.x, line).toBe(above.x)
      above = next
    }
    await expect(main(page).getByText(/ left in this batch|^In stock$/)).toHaveCount(
      words === "Assorted design" ? 1 : 0
    )
    expect(await faultsOf(page)).toEqual([])

    // Forced colours take the fill away, and leave the edge.
    await page.emulateMedia({ forcedColors: "active" })
    await expect(tag).toHaveCSS("border-top-style", "solid")
    await expect(tag).toHaveCSS("border-top-width", /^1(\.5)?px$/)
    const edge = await tag.evaluate((each) => {
      const { borderTopColor, backgroundColor } = getComputedStyle(each)
      return { colour: borderTopColor, ground: backgroundColor }
    })
    expect(edge.colour).toMatch(/^rgb\(/)
    expect(edge.colour).not.toBe(edge.ground)
    await expect(await owner.request.delete(`/api/products/${(await made.json()).doc.id}`)).toBeOK()
  })

test("says how many of a small batch are left beside the price, with no tag", async ({ page }) => {
  await open(page)
  const count = main(page).getByText("3 left in this batch")
  const row = count.locator("xpath=ancestor::p")
  await expect(row).toHaveText("₹750 incl. GST3 left in this batch")
  await expect(count.locator("..")).toHaveCSS("background-color", "rgb(249, 242, 229)")
})

// CAT-1: in the order that the store owner gave them.
test("shows each photograph in the store owner's order, by a dot, a thumbnail or the keyboard", async ({
  page,
  isMobile,
}) => {
  await listen(page)
  await open(page)
  const { photos, thumbnails } = partsOf(page)
  const alts = await photos
    .getByRole("img")
    .evaluateAll((all) => all.map((each) => (each as HTMLImageElement).alt))
  expect(alts.map((alt) => /standing closed|from the back|open, showing/.exec(alt)?.[0])).toEqual([
    "standing closed",
    "from the back",
    "open, showing",
  ])
  /** Which photograph fills the row, from 0. */
  const inView = () =>
    photos.evaluate((row) => Math.round((row.scrollLeft / row.clientWidth) * 100) / 100)
  expect(await inView()).toBe(0)

  await expect(thumbnails).toHaveCount(3)
  await expect(thumbnails.first()).toHaveAttribute("aria-current", "true")
  const second = isMobile ? "Photo 2 of 3" : "The reverse. Photo 2 of 3"
  const toSecond = () => main(page).getByRole("button", { name: second, exact: true }).click()
  await toSecond()
  await expect.poll(inView).toBe(1)
  await expect(thumbnails.nth(1)).toHaveAttribute("aria-current", "true")
  await expect(main(page).locator("button[aria-current]:visible")).toHaveCount(1)
  await expect.poll(() => heard(page)).toContain("Photo 2 of 3")
  if (isMobile) {
    // A finger beside a small dot means that one: the nearest along the row, and as far over and under it as 44 px reach.
    const dots = await thumbnails.locator("span").evaluateAll((all) =>
      all.map((dot) => {
        const { x, y, width, height } = dot.getBoundingClientRect()
        return { x: x + width / 2, y: y + height / 2 }
      })
    )
    for (const [at, aside, above] of [
      [2, -9, 20],
      [0, 9, -20],
      [2, 20, 0],
    ] as const) {
      const { x, y } = dots[at]!
      await page.touchscreen.tap(x + aside, y - above)
      await expect.poll(inView).toBe(at)
      await toSecond()
      await expect.poll(inView).toBe(1)
    }
  }
  await photos.focus()
  const before = await inView()
  await page.keyboard.press("ArrowRight")
  await expect.poll(inView).toBe(before + 1)
  await expect.poll(() => heard(page)).toContain(`Photo ${before + 2} of 3`)
})

test("an address that names no product is a page not found", async ({ page }) => {
  expect((await page.goto("/products/no-such-product"))?.status()).toBe(404)
})

// A page holds whatever the store owner fills in, and leaves out what isn't there yet. Shoppers see a product once it is
// whole (CAT-7), so one with a name alone opens in the admin panel's preview.
test("stands with a name alone, sold, made to order, and with three times as much as usual", async ({
  page,
  admin,
  browser,
  isMobile,
}) => {
  test.setTimeout(120_000)
  const owner = await (await browser.newContext({ viewport: page.viewportSize() })).newPage()
  await signIn(owner, admin)
  const { photographs, ...diary } = await diaryOf(owner.request)
  const words = "Keep the paper and cover dry, and remove loose dust gently with a soft dry brush. "
  const each = <Thing>(count: number, thing: (at: number) => Thing) =>
    Array.from({ length: count }, (_, at) => thing(at))
  const image = photographs[0].image
  const made: number[] = []
  for (const [says, data] of [
    ["Sold out", { title: "A bowl" }],
    ["Sold out", { ...diary, photographs: [{ image }], inventory: 0 }],
    [
      "Made after you order.",
      { ...diary, stockNature: "made_to_order", daysToMake: { from: 21, to: 28 }, photographs },
    ],
    [
      "The piece in the photos is the one you get.",
      {
        ...diary,
        title: "Multicolour Handembroidered Peacock & Lotus Kantha Bedspread with Pillowcases",
        subtitle: words,
        stockNature: "one_of_a_kind",
        inventory: 1,
        priceInINR: 99999999,
        description: each(6, () => words.repeat(3)).join("\n\n"),
        photographs: each(9, () => ({ image })),
        sizes: each(6, (at) => ({ measure: "length", centimetres: at + 1, of: "each pillowcase" })),
        otherFacts: each(6, () => ({ name: "Embroidery", value: words })),
        included: each(9, () => ({
          quantity: 12,
          item: "embroidered pillowcases",
          note: "folded",
        })),
        care: words.repeat(6),
      },
    ],
  ] as const) {
    const name = `state-${made.length}-${isMobile ? "phone" : "laptop"}`
    const saved = await owner.request.post("/api/products", {
      data: { ...data, slug: name, sku: await ownSku(owner.request), _status: "published" },
    })
    await expect(saved).toBeOK()
    made.push((await saved.json()).doc.id)
    const isWhole = made.length > 1
    const reader = isWhole ? page : owner
    for (const width of isMobile ? [360, 768] : [1024, 1440]) {
      await reader.setViewportSize({ width, height: 800 })
      expect((await page.goto(`/products/${name}`))?.status()).toBe(isWhole ? 200 : 404)
      if (!isWhole) await owner.goto(previewOf(name))
      await expect(main(reader).getByText(says)).toBeVisible()
      expect(await storeFaultsOf(reader), `${name} at ${width} px`).toEqual([])
    }
  }
  await main(page).getByText("Seller details").click()
  await expect(main(page).getByText("₹9,99,999.99 inclusive of all taxes")).toBeVisible()
  for (const id of made) await expect(await owner.request.delete(`/api/products/${id}`)).toBeOK()
})

// LST-43: no card says it either, so the cards that #16 brings are held to it here too.
test("never says when a product arrived, on sale, made to order or sold", async ({
  page,
  admin,
  browser,
}) => {
  const owner = await (await browser.newContext()).newPage()
  await signIn(owner, admin)
  const diary = await diaryOf(owner.request)
  /** All that the page says, to whoever reads it and to a screen reader. */
  const said = () =>
    page.locator("main, [role=dialog], dialog").evaluateAll((parts) =>
      parts
        .map((part) => {
          const own = part.cloneNode(true) as Element
          for (const unread of own.querySelectorAll("script, style, noscript")) unread.remove()
          const names = [...own.querySelectorAll("[aria-label], [alt], [title], [datetime]")]
          const read = ["aria-label", "alt", "title", "datetime"]
          return [
            own.textContent,
            ...names.flatMap((each) => read.map((name) => each.getAttribute(name) ?? "")),
          ].join(" ")
        })
        .join(" ")
    )
  for (const [state, data] of Object.entries({
    "on sale": { inventory: 3 },
    "made to order": { stockNature: "made_to_order", daysToMake: { from: 21, to: 28 } },
    sold: { inventory: 0 },
  })) {
    const name = state.replaceAll(" ", "-")
    const slug = `arrived-${name}-${test.info().project.name}`
    const made = await owner.request.post("/api/products", {
      data: {
        ...diary,
        ...data,
        slug,
        sku: await ownSku(owner.request),
        arrivedOn: "2026-11-17T00:00:00.000Z",
        _status: "published",
      },
    })
    await expect(made).toBeOK()
    await page.goto(`/products/${slug}`)
    await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible()
    const words = await said()
    expect(words, state).toContain(diary.title)
    expect(words, state).not.toMatch(/unpacked|arriv|\bnew in\b|\bjust in\b/i)
    expect(words, state).not.toMatch(/\b17(th)?\s+nov|\bnov\w*\s+17\b|2026-11-17|\b17[/.]11\b/i)
    const { doc } = await made.json()
    await expect(await owner.request.delete(`/api/products/${doc.id}`)).toBeOK()
  }
})

// CAT-5: what a shopper pays of a product with options is the price of the option.
test("a product with options has the price of the first that is left, and never its own", async ({
  page,
  admin,
  browser,
}) => {
  const owner = await (await browser.newContext()).newPage()
  await signIn(owner, admin)
  const save = async (list: string, data: object): Promise<number> => {
    const saved = await owner.request.post(`/api/${list}`, { data })
    await expect(saved).toBeOK()
    return (await saved.json()).doc.id
  }
  const slug = `with-options-${test.info().project.name}`
  const variantType = await save("variantTypes", { name: slug, label: "Blouse piece" })
  const product = await save("products", {
    ...(await diaryOf(owner.request)),
    title: "A saree with options",
    slug,
    enableVariants: true,
    variantTypes: [variantType],
    inventory: 9,
    priceInINR: 500000,
    _status: "published",
  })
  for (const [label, inventory, priceInINR] of [
    ["Included", 0, 380000],
    ["Not included", 2, 330000],
  ] as const) {
    const option = await save("variantOptions", { label, value: label, variantType })
    const sold = { inventory, priceInINR, sku: await ownSku(owner.request), _status: "published" }
    await save("variants", { product, options: [option], ...sold })
  }
  await page.goto(`/products/${slug}`)
  await expect(main(page).getByText("₹3,300", { exact: true }).first()).toBeVisible()
  await expect(main(page).getByText("2 left in this batch")).toBeVisible()
  await expect(main(page).getByText("₹5,000")).toHaveCount(0)
  await expect(await owner.request.delete(`/api/products/${product}`)).toBeOK()
})

// PRD-40 and CAT-70, until ticket #16 brings the choice: "One saree and one blouse piece." of the one that is left.
test("a product with options says what the one that it shows is, measures and includes", async ({
  page,
  admin,
  browser,
}) => {
  const owner = await (await browser.newContext()).newPage()
  await signIn(owner, admin)
  const save = async (list: string, data: object): Promise<number> => {
    const saved = await owner.request.post(`/api/${list}`, { data })
    await expect(saved).toBeOK()
    return (await saved.json()).doc.id
  }
  const slug = `with-its-blouse-${test.info().project.name}`
  const variantType = await save("variantTypes", { name: slug, label: "Blouse piece" })
  const product = await save("products", {
    ...(await diaryOf(owner.request)),
    title: "A saree with its blouse piece",
    slug,
    ...{ enableVariants: true, variantTypes: [variantType], _status: "published" },
    sizes: [{ measure: "length", centimetres: 550 }],
    otherFacts: [
      { name: "Pattern", value: "Floral stripes" },
      { name: "Blouse piece", value: "Ask us" },
    ],
    included: [{ quantity: 1, item: "saree" }],
    notIncluded: ["blouse piece"],
  })
  const parcel = { grams: 4217 }
  const both = { included: [...["saree", "blouse piece"].map((item) => ({ quantity: 1, item }))] }
  for (const [label, inventory, own] of [
    ["Not included", 0, {}],
    ["Included", 2, { ...both, parcel }],
  ] as const) {
    const option = await save("variantOptions", { label, value: label, variantType })
    const sold = { inventory, priceInINR: 380000, sku: await ownSku(owner.request) }
    await save("variants", { product, options: [option], ...sold, ...own, _status: "published" })
  }
  const answer = await page.goto(`/products/${slug}`)
  const facts = main(page).locator("dl").first().locator(":scope > div")
  await expect(facts.filter({ hasText: /^Length/ })).toHaveText("Length550 cm")
  await expect(facts.filter({ hasText: /^Blouse piece/ })).toHaveText("Blouse pieceIncluded")
  await expect(facts.filter({ hasText: /^What’s included/ })).toHaveText(
    "What’s includedOne saree and one blouse piece."
  )
  await main(page).getByText("Seller details").click()
  await expect(main(page).getByText("2 pieces")).toBeVisible()
  // Its weight is for the courier alone.
  expect(await answer!.text()).not.toContain("4217")
  await expect(await owner.request.delete(`/api/products/${product}`)).toBeOK()
})

// CAT-9 and CAT-55, and PRD-10 in src/lib/seo/json-ld.test.tsx.
test("leaves out a photograph without its words, and sends no count that it doesn't show", async ({
  page,
  admin,
  browser,
}) => {
  const owner = await (await browser.newContext()).newPage()
  await signIn(owner, admin)
  const file = { name: "wordless.webp", mimeType: "image/webp", buffer: await photograph(120) }
  const multipart = { file, _payload: JSON.stringify({ alt: " " }) }
  const wordless = (await (await owner.request.post("/api/media", { multipart })).json()).doc
  const { photographs, ...diary } = await diaryOf(owner.request)
  const slug = `plenty-${test.info().project.name}`
  const saved = await owner.request.post("/api/products", {
    data: {
      ...diary,
      slug,
      // A number that no other part of the page holds by chance.
      inventory: 84217,
      photographs: [photographs[0], { image: wordless.id, shows: "detail" }, photographs[1]],
      _status: "published",
    },
  })
  await expect(saved).toBeOK()
  const sent = (await page.goto(`/products/${slug}`))!
  expect(await sent.text()).not.toContain("84217")
  await expect(main(page).getByText("In stock", { exact: true })).toBeVisible()
  expect(await page.content()).not.toContain("84217")
  await expect(partsOf(page).photos.getByRole("img")).toHaveCount(2)
  expect(await page.content()).not.toContain("wordless")

  const told = await page
    .locator("script[type='application/ld+json']")
    .evaluateAll((all) => all.map((each) => JSON.parse(each.textContent ?? "") as object))
  expect(told).toContainEqual(
    expect.objectContaining({
      "@type": "Product",
      name: "Sky Blue Floral Diary",
      offers: expect.objectContaining({
        price: "750",
        availability: "https://schema.org/InStock",
      }),
    })
  )
  const { doc } = await saved.json()
  await expect(await owner.request.delete(`/api/products/${doc.id}`)).toBeOK()
  await expect(await owner.request.delete(`/api/media/${wordless.id}`)).toBeOK()
})

// A shopper who has signed in reads no more than a stranger, whatever the address asks for.
test("a draft opens for no shopper, not by the admin panel's preview either", async ({
  page,
  shopper,
  admin,
  browser,
}) => {
  const owner = await (await browser.newContext()).newPage()
  await signIn(owner, admin)
  const title = `Unseen ${test.info().project.name} ${Date.now()}`
  const made = await owner.request.post("/api/products?draft=true", { data: { title } })
  await expect(made).toBeOK()
  const { id, slug } = (await made.json()).doc
  const preview = previewOf(slug)

  await signIn(page, shopper)
  expect((await page.goto(`/products/${slug}`))?.status()).toBe(404)
  const refused = await page.request.get(preview, { maxRedirects: 0 })
  expect(refused.status()).toBe(403)
  expect((await page.goto(`/products/${slug}`))?.status()).toBe(404)

  // The store owner's own preview shows it.
  await owner.goto(preview)
  await expect(owner.getByRole("heading", { level: 1 })).toHaveText(title)
  await expect(await owner.request.delete(`/api/products/${id}`)).toBeOK()
})
