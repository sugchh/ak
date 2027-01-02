import { randomUUID } from "node:crypto"

import type { Request } from "@playwright/test"
import sharp from "sharp"

import { expect, type Page, signIn, test } from "./fixtures"
import { login } from "../helpers/login"
import { openForm, saved } from "./panel"
import { storeFaultsOf } from "./pages/checks"
import { photograph } from "../stack/photograph.mjs"
import { productCalled } from "../stack/product"
import { heading, line, linkWith, richText, say } from "../stack/rich-text"
import { KEYS } from "../stack/settings.mjs"

test.describe("Admin Panel", () => {
  // One after the other, since many of them save a draft over About, which the others open.
  test.describe.configure({ mode: "default" })

  test.beforeEach(async ({ page, admin }) => {
    await login({ page, user: admin })
  })

  test("can navigate to dashboard", async ({ page }) => {
    await page.goto("/admin")
    await expect(page).toHaveURL("/admin")
    const dashboardArtifact = page.locator('span[title="Dashboard"]').first()
    await expect(dashboardArtifact).toBeVisible()
  })

  test("can navigate to list view", async ({ page }) => {
    await page.goto("/admin/collections/users")
    // The list writes its own page and length after the address.
    await expect(page).toHaveURL(/\/admin\/collections\/users(\?|$)/)
    const listViewArtifact = page.locator("h1", { hasText: "Users" }).first()
    await expect(listViewArtifact).toBeVisible()
  })

  test("can navigate to edit view", async ({ page }) => {
    await page.goto("/admin/collections/users/create")
    await expect(page).toHaveURL(/\/admin\/collections\/users\/[a-zA-Z0-9-_]+/)
    const editViewArtifact = page.locator('input[name="email"]')
    await expect(editViewArtifact).toBeVisible()
  })

  // The store writes it again, without what its file said of itself (CAT-36), so its bytes are others.
  test("a photograph is uploaded, and the store serves it as it looked", async ({ page }) => {
    const [name, buffer] = [`${randomUUID()}.webp`, await photograph(200)]
    await page.goto("/admin/collections/media/create")
    await page.locator('input[type="file"]').setInputFiles({ name, buffer, mimeType: "image/webp" })
    await page.locator('input[name="alt"]').fill("A bowl")
    await page.locator("#action-save").click()
    await expect(page.getByText("Media successfully created")).toBeVisible()
    await expect(page).toHaveURL(/\/admin\/collections\/media\/\d+/)

    const served = await (await page.request.get(`/api/media/file/${name}`)).body()
    expect(await sharp(served).metadata()).toMatchObject({
      format: "webp",
      width: 1200,
      height: 1200,
    })
    const dotsOf = (file: Buffer) => sharp(file).removeAlpha().raw().toBuffer()
    const [before, after] = [await dotsOf(buffer), await dotsOf(served)]
    const apart = before.reduce((sum, dot, at) => sum + Math.abs(dot - after[at]!), 0)
    expect(apart / before.length, "of 255, for each dot").toBeLessThan(4)
  })

  // Payload saves the first draft of these two while it draws the form, and Next.js refuses to have a page
  // drawn again from there (hooks/redrawFrame.ts).
  for (const collection of ["pages", "crafts"]) {
    test(`the form of a new document opens, in ${collection}`, async ({ page }) => {
      await page.goto(`/admin/collections/${collection}/create`)
      await expect(page).toHaveURL(new RegExp(`/admin/collections/${collection}/\\d+$`))
      await expect(page.locator("input#field-title")).toBeVisible()
    })
  }

  // CAT-61: after each save the form of a product says what shoppers see, and it asks before unsaved work is lost.
  test("a product is saved on a press alone", async ({ page }) => {
    const pressed = productCalled(`Pressed ${randomUUID()}`, { sku: null })
    const { id } = await saved(page, "products", pressed)
    await openForm(page, `collections/products/${id}`)
    await page.locator("input#field-title").fill("Typed and not pressed")
    await page.waitForTimeout(3_000)
    const newest = async () =>
      (await (await page.request.get(`/api/products/${id}?draft=true`)).json()).title
    expect(await newest()).toMatch(/^Pressed/)
    await page.locator("#action-save-draft").click()
    await expect.poll(newest).toBe("Typed and not pressed")

    await page.goto("/admin/collections/products/create")
    await expect(page.locator("input#field-title")).toBeVisible()
    await page.waitForTimeout(1_000)
    await expect(page).toHaveURL(/\/products\/create$/)
  })

  test("a page takes its address from its title, and the form says so", async ({ page }) => {
    await page.goto("/admin/collections/pages/create")
    await page.locator("input#field-title").fill("About our stall")
    await expect(page.locator("input#field-slug")).toHaveValue("about-our-stall")
    await expect(page.getByText("such as /about-the-stall for About the stall")).toBeVisible()
  })

  /**
   * Opens About as a visitor does after a save. Other cases save and open pages in this store too. So as this save ends,
   * About may be being drawn for somebody who came before it, and Next.js gives each visit that comes meanwhile the same
   * drawing, with the old words. One visit goes ahead and may be such a one. By its answer that drawing has ended, and a
   * drawing that is still to come reads the store after the save. So the next visit is new, each time: this is no
   * second try, and it fails where the store keeps an old drawing (src/lib/kept-pages.ts). kept-pages.e2e.spec.ts has
   * the store to itself, and holds the very first visit to the new words.
   */
  async function openAfterSave(visitor: Page) {
    await expect(await visitor.request.get("/about")).toBeOK()
    return visitor.goto("/about")
  }

  /** Opens the live preview of a page beside its form. The list of pages may hold it on a later page of its own. */
  async function openPreview(page: Page, slug: string) {
    const { doc, address } = await addressOf(page, "pages", slug)
    await page.goto(`/admin/collections/pages/${doc.id}`)
    const frame = page.locator("iframe#live-preview-iframe")
    // The form stands in the page before its scripts run, and a press so early does nothing.
    await expect(async () => {
      if (!(await frame.isVisible()))
        await page.getByRole("button", { name: "Live Preview" }).click()
      await expect(frame).toBeVisible({ timeout: 2_000 })
    }).toPass()
    const preview = frame.contentFrame()
    // A draft over the page may have another title.
    await expect(preview.getByRole("heading", { level: 1 })).toBeVisible()
    return { doc, address, preview }
  }

  // The store's pages listen for the admin panel on a draft alone (src/app/(store)/layout.tsx).
  test("the live preview shows a draft as it saves itself", async ({ page }) => {
    const { preview } = await openPreview(page, "about")

    await page.locator('input[name="title"]').fill("A draft about the stall")
    await expect(preview.getByRole("heading", { name: "A draft about the stall" })).toBeVisible()
    await page.locator('input[name="hero.greeting"]').fill("Aaiye!")
    await expect(preview.getByText("Aaiye!")).toBeVisible()
  })

  // CAT-61 and CAT-64, all the way on the one real page that there is. No other case reads About's notice, whose words
  // this one changes for shoppers and then brings back.
  test("About is typed as a draft beside the real page, published, and brought back as it was", async ({
    page,
    admin,
    browser,
  }) => {
    test.setTimeout(120_000)
    const visitor = await (await browser.newContext()).newPage()
    const old = "We answer every message ourselves, in the order they come."
    const added = ` Also on Sundays, ${randomUUID().slice(0, 8)}.`
    /** What a shopper reads in the notice at the next visit. */
    const shown = async () => {
      await openAfterSave(visitor)
      return visitor.getByRole("main").getByRole("note").innerText()
    }
    expect(await shown()).toBe(old)
    // Another case may have left a draft over About, which would be published with this one.
    const { doc, address } = await addressOf(page, "pages", "about")
    const published = await (await page.request.get(`${address}?depth=0`)).json()
    await expect(await page.request.patch(`${address}?depth=0`, { data: published })).toBeOK()

    const { preview } = await openPreview(page, "about")
    const notice = preview.getByRole("main").getByRole("note")
    const frame = page.locator("iframe#live-preview-iframe")
    await page
      .locator(".tabs-field__tab-button")
      .filter({ hasText: /^Content/ })
      .click()
    const words = page.locator("#layout-row-3 .rich-text-lexical p").last()
    await words.click()
    await page.keyboard.press("End")
    await page.keyboard.type(added)
    const typedAt = Date.now()
    await expect(notice).toContainText(added.trim())
    expect(Date.now() - typedAt, "how long the page took to follow").toBeLessThan(2_000)

    for (const [device, width] of [
      ["Phone", 390],
      ["Laptop", 1280],
    ] as const) {
      await page.locator(".live-preview-toolbar-controls__breakpoint").click()
      await page.getByRole("button", { name: device, exact: true }).click()
      await expect
        .poll(() => frame.evaluate((own: HTMLIFrameElement) => own.contentWindow!.innerWidth))
        .toBe(width)
      await expect(notice).toContainText(added.trim())
    }

    // Nobody but who is signed in to the panel sees it: no visitor, and not this browser once its session is gone.
    expect(await shown()).toBe(old)
    await page.context().clearCookies({ name: "payload-token" })
    const same = await page.context().newPage()
    await same.goto("/about")
    await expect(same.getByRole("main").getByRole("note")).toHaveText(old)
    await signIn(page, admin)
    await same.reload()
    await expect(same.getByRole("main").getByRole("note")).toContainText(added.trim())
    await same.close()

    await page.locator("#action-save").click()
    await expect(page.getByText("successfully").first()).toBeVisible()
    try {
      expect(await shown()).toBe(`${old}${added}`)
    } finally {
      const { docs } = await (
        await page.request.get(
          `/api/pages/versions?where[parent][equals]=${doc.id}&sort=-updatedAt&depth=0&limit=10`
        )
      ).json()
      const before = docs.find(
        ({ version }: { version: object & { _status: string } }) =>
          version._status === "published" && !JSON.stringify(version).includes("Also on Sundays")
      )
      await page.goto(`/admin/collections/pages/${doc.id}/versions/${before.id}`)
      await page.getByRole("button", { name: /Restore this version/i }).click()
      await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click()
      await expect(page).toHaveURL(new RegExp(`/pages/${doc.id}$`))
      expect(await shown()).toBe(old)
    }
  })

  test("the live preview shows what is typed in a page's rich text", async ({ page }) => {
    const { preview } = await openPreview(page, "about")
    await page.locator(".rich-text-lexical p").first().click()
    await page.keyboard.press("ControlOrMeta+A")
    const words = `We sell silk from Bengal, ${randomUUID().slice(0, 8)}`
    await page.keyboard.type(words)
    await expect(preview.getByText(words)).toBeVisible()
  })

  // The form saves a draft at each pause, with whatever nobody has filled in yet.
  test("the live preview shows a page whose title, button, heading and photograph aren't there yet", async ({
    page,
  }) => {
    const { doc, address, preview } = await openPreview(page, "about")
    const empty = { link: { type: "custom", url: "/about", label: null, appearance: "default" } }
    const save = async (data: object) =>
      expect(await page.request.patch(`${address}?draft=true&autosave=true`, { data })).toBeOK()
    await save({
      title: null,
      hero: { ...doc.hero, greeting: "Aaiye, sab log!", links: [empty] },
      layout: [
        { blockType: "band", heading: null },
        { blockType: "mediaBlock", media: null },
        ...doc.layout,
      ],
    })
    // The preview reads the page again as its form saves itself, and here the store saved it.
    await page.locator("iframe#live-preview-iframe").evaluate((frame: HTMLIFrameElement) => {
      frame.contentWindow!.location.reload()
    })
    await expect(preview.getByText("Aaiye, sab log!")).toBeVisible()
    await expect(preview.getByText("Who runs the stall")).toBeVisible()
    await expect(
      preview.getByRole("main").getByRole("link", { name: "See what’s new" })
    ).toHaveCount(0)
    await save({ title: doc.title, hero: doc.hero, layout: doc.layout })
  })

  /** Saves a draft over About, and opens it as the admin panel's preview does. Visitors never see it. */
  async function previewAbout(page: Page, data: object) {
    const { address } = await addressOf(page, "pages", "about")
    await expect(await page.request.patch(`${address}?draft=true`, { data })).toBeOK()
    const { PREVIEW_SECRET: previewSecret } = KEYS
    await page.goto(`/next/preview?${new URLSearchParams({ path: "/about", previewSecret })}`)
    await expect(page).toHaveURL("/about")
    return page.getByRole("main")
  }

  // The X in either field empties it, and the form saves that as a draft before another is chosen.
  test("the preview shows a statement whose icon, and a notice whose style, was cleared", async ({
    page,
  }) => {
    const main = await previewAbout(page, {
      layout: [
        {
          blockType: "statements",
          heading: "How the stall works",
          statements: [{ icon: null, title: "Bought from the makers" }],
        },
        { blockType: "banner", style: null, content: richText(line(say("Closed on Friday"))) },
      ],
    })
    await expect(main.getByRole("heading", { name: "Bought from the makers" })).toBeVisible()
    await expect(main.getByRole("note").getByText("Closed on Friday")).toBeVisible()
    await expect(main.locator("svg.lucide-hand")).toBeVisible()
  })

  // The newest draft of a page says nothing of what a visitor can open.
  test("the preview keeps a link to a published page that has a newer draft, and shows none to an unpublished one", async ({
    page,
  }) => {
    const { doc } = await addressOf(page, "pages", "about")
    const make = async (title: string, _status: "published" | "draft") => {
      const data = {
        title: `${title}, ${randomUUID().slice(0, 8)}`,
        hero: { type: "none" },
        layout: [{ blockType: "content" }],
        _status,
      }
      const made = await page.request.post("/api/pages", { data })
      await expect(made).toBeOK()
      return (await made.json()).doc as { id: number; title: string; slug: string }
    }
    const [open, shut] = [await make("Open", "published"), await make("Shut", "draft")]
    // A visitor finds it at its old address until the draft is published.
    const newer = { title: "A draft", slug: `${open.slug}-moved` }
    await expect(
      await page.request.patch(`/api/pages/${open.id}?draft=true`, { data: newer })
    ).toBeOK()

    const button = ({ id, title }: typeof open) => ({
      link: {
        type: "reference",
        label: `To ${title}`,
        reference: { relationTo: "pages", value: id },
      },
    })
    const inWords = ({ id, title }: typeof open) =>
      linkWith(`Read ${title}`, {
        linkType: "internal",
        newTab: false,
        doc: { relationTo: "pages", value: id },
      })
    const main = await previewAbout(page, {
      hero: { ...doc.hero, links: [button(open), button(shut)] },
      layout: [
        {
          blockType: "content",
          columns: [{ size: "full", richText: richText(line(inWords(open)), line(inWords(shut))) }],
        },
      ],
    })
    await expect(main.getByText(`Read ${shut.title}`)).toBeVisible()
    for (const name of [`To ${open.title}`, `Read ${open.title}`]) {
      await expect(main.getByRole("link", { name })).toHaveAttribute("href", `/${open.slug}`)
    }
    await expect(main.getByRole("link", { name: shut.title })).toHaveCount(0)
    for (const { id } of [open, shut])
      await expect(await page.request.delete(`/api/pages/${id}`)).toBeOK()
  })

  // As far apart as they stand in About's own opening: 12 px on a phone, and 20 px on a laptop.
  for (const type of ["none", "lowImpact", "highImpact"]) {
    test(`the title stands apart from the first words in an opening of the kind ${type}`, async ({
      page,
    }) => {
      const { doc } = await addressOf(page, "pages", "about")
      const open = (...children: Parameters<typeof richText>) =>
        previewAbout(page, {
          title: "About the stall",
          hero: { type, media: doc.hero.photographs[0].id, richText: richText(...children) },
        })
      const first = line(say("We sell pieces from the crafts of India."))
      for (const [width, apart] of [
        [360, 12],
        [1280, 20],
      ] as const) {
        await page.setViewportSize({ width, height: 800 })
        const main = await open(first)
        const title = (await main.getByRole("heading", { level: 1 }).boundingBox())!
        const words = (await main.getByText("We sell pieces").boundingBox())!
        expect(words.y - title.y - title.height, `${width} px`).toBeCloseTo(apart, 0)
      }
      // Words that bring a title of their own keep the space that a heading has among them.
      const main = await open(heading("h1", "Our stall"), first)
      const title = (await main.getByRole("heading", { level: 1 }).boundingBox())!
      const words = (await main.getByText("We sell pieces").boundingBox())!
      expect(words.y - title.y - title.height).toBeCloseTo(16, 0)
    })
  }

  // CAT-63. Each section with nothing, one thing, as many as it is drawn with, and three times as many, but
  // for the photographs, of which there are six at most. Visitors never see the draft.
  for (const { many, photographs, paragraphs, statements } of [
    { many: "nothing", photographs: 0, paragraphs: 0, statements: 0 },
    { many: "one of each", photographs: 1, paragraphs: 1, statements: 1 },
    { many: "about half", photographs: 4, paragraphs: 2, statements: 2 },
    { many: "three times as much as drawn", photographs: 6, paragraphs: 9, statements: 9 },
  ]) {
    test(`About holds ${many} in its sections, on a phone and on a laptop`, async ({ page }) => {
      test.setTimeout(120_000)
      const { doc, address } = await addressOf(page, "pages", "about")
      const { docs: media } = await (await page.request.get("/api/media?limit=1")).json()
      const each = <Thing>(count: number, thing: (at: number) => Thing) =>
        Array.from({ length: count }, (_, at) => thing(at))
      const words = "It helps artisans from different regions of India earn a decent livelihood."
      const saved = await page.request.patch(`${address}?draft=true`, {
        data: {
          title: "About the stall",
          hero: {
            ...doc.hero,
            greeting: photographs > 0 ? "Namaskar!" : "",
            photographs: each(photographs, () => media[0].id),
          },
          layout: [
            {
              blockType: "band",
              heading: paragraphs > 0 ? "Everyone who runs the stall, and why they started it" : "",
              richText: richText(...each(paragraphs, () => line(say(words)))),
            },
            {
              blockType: "statements",
              heading: "How the stall works",
              statements: each(statements, (at) => ({
                icon: "box",
                title: at % 2 ? "Wrapped" : "Photographed by us just as each piece is",
                text: at % 3 ? words : "",
              })),
            },
          ],
        },
      })
      await expect(saved).toBeOK()
      const { PREVIEW_SECRET: previewSecret } = KEYS
      for (const width of [360, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(`/next/preview?${new URLSearchParams({ path: "/about", previewSecret })}`)
        await expect(page).toHaveURL("/about")
        const main = page.getByRole("main")
        await expect(main.getByRole("img")).toHaveCount(photographs)
        await expect(main.getByRole("heading", { level: 3 })).toHaveCount(statements)
        // The opening, and each section that holds something.
        await expect(main.locator("section")).toHaveCount(
          [paragraphs, statements].filter(Boolean).length
        )
        expect(await storeFaultsOf(page), `${width} px`).toEqual([])
      }
    })
  }

  // The page is drawn ahead of its visits and kept, so a change has to have it drawn again. The seed gives
  // this case a link of its own (tests/stack/seed.ts), and the case puts it back.
  test("a link changed in the settings changes the store's pages at the next visit", async ({
    page,
    browser,
  }) => {
    const visitor = await (await browser.newContext()).newPage()
    const stall = visitor
      .getByRole("contentinfo")
      .getByRole("navigation", { name: "The stall" })
      .getByRole("link")
    const save = async (label: string, url: string) => {
      await page.locator('input[name="columns.1.links.1.link.label"]').fill(label)
      await page.locator('input[name="columns.1.links.1.link.url"]').fill(url)
      const saved = page.waitForResponse(
        (answer) =>
          /\/api\/globals\/footer/.test(answer.url()) && answer.request().method() === "POST"
      )
      await page.locator("#action-save").click()
      return (await saved).status()
    }
    const [old, changed] = ["New this week", `Today, ${randomUUID().slice(0, 8)}`]

    await visitor.goto("/about")
    await expect(stall).toHaveText(["About the stall", old])
    await page.goto("/admin/globals/footer")

    expect(await save(changed, "/products/apron")).toBe(200)
    await openAfterSave(visitor)
    await expect(stall).toHaveText(["About the stall", changed])
    await expect(stall.last()).toHaveAttribute("href", "/products/apron")

    // The form refuses an address that is no path of the store and no safe address, and says why.
    expect(await save(changed, "javascript:alert(1)")).toBe(400)
    await expect(page.getByText("Type a path of this store").first()).toBeVisible()

    expect(await save(old, "/products/tray-7")).toBe(200)
    await openAfterSave(visitor)
    await expect(stall).toHaveText(["About the stall", old])
  })

  // CAT-22: a form that was opened before the first save says so, and isn't taken for an old one. Its words stay as
  // the store has them, since other cases read them.
  test("a setting that nobody had saved is saved from its form, and saved again", async ({
    page,
  }) => {
    await openForm(page, "globals/business")
    const field = page.locator("input#field-legalName")
    for (let press = 0; press < 2; press += 1) {
      const words = await field.inputValue()
      await field.fill(`${words} and more`)
      await field.fill(words)
      const answer = page.waitForResponse(/\/api\/globals\/business\?/)
      await page.locator("#action-save").click()
      expect((await answer).status()).toBe(200)
      await expect(page.locator("#action-save")).toBeDisabled()
    }
  })

  // FRM-9. Every page's name is in small letters, and a file keeps the name that it was uploaded with. This case
  // takes the footer's link of the case above, and puts it back.
  test("a link to a file with capital letters in its name opens that file", async ({
    page,
    browser,
  }) => {
    const name = `Size-Chart-${randomUUID()}.webp`
    const file = { name, mimeType: "image/webp", buffer: await photograph(120) }
    const _payload = JSON.stringify({ alt: "A size chart" })
    await expect(await page.request.post("/api/media", { multipart: { file, _payload } })).toBeOK()
    const { columns } = await (await page.request.get("/api/globals/footer?depth=0")).json()
    const lead = async (to: object) => {
      const changed = structuredClone(columns)
      Object.assign(changed[1].links[1].link, to)
      await expect(
        await page.request.post("/api/globals/footer", { data: { columns: changed } })
      ).toBeOK()
    }
    const visitor = await (await browser.newContext()).newPage()
    try {
      await lead({ label: "Size chart", url: `/api/media/file/${name}` })
      await openAfterSave(visitor)
      await visitor.getByRole("contentinfo").getByRole("link", { name: "Size chart" }).click()
      await expect(visitor).toHaveURL(`/api/media/file/${name}`)
      // The browser draws the file by itself, as its one picture.
      await expect(visitor.locator("body > img")).toBeVisible()
    } finally {
      await lead({})
    }
  })

  test("a product's SEO tab shows the address that a shopper opens", async ({ page, baseURL }) => {
    // No other case opens this one's form. Payload keeps a form locked for whoever else opened it last.
    const slug = "sky-blue-floral-diary"
    const { doc } = await addressOf(page, "products", slug)
    await page.goto(`/admin/collections/products/${doc.id}`)
    await page.getByRole("button", { name: "SEO" }).click()
    await expect(page.getByText(`${baseURL}/products/${slug}`)).toBeVisible()
  })

  // No other case reads the name of About's last photograph, or looks at its colour.
  test("a photograph that is changed changes the page that shows it at the next visit", async ({
    page,
    browser,
  }) => {
    const visitor = await (await browser.newContext()).newPage()
    const shown = async () => {
      expect((await openAfterSave(visitor))?.status()).toBe(200)
      const photographs = visitor.getByRole("main").getByRole("img")
      return photographs.evaluateAll((all) => all.map((each) => (each as HTMLImageElement).alt))
    }
    const { doc: about } = await addressOf(page, "pages", "about")
    const print = about.hero.photographs.at(-1) as { id: number; alt: string; filename: string }
    const fileOf = async (hue: number, name: string) => ({
      name,
      mimeType: "image/webp",
      buffer: await photograph(hue),
    })
    const save = async (alt: string, file?: Awaited<ReturnType<typeof fileOf>>) =>
      expect(
        await page.request.patch(`/api/media/${print.id}`, {
          ...(file
            ? { multipart: { file, _payload: JSON.stringify({ alt }) } }
            : { data: { alt } }),
        })
      ).toBeOK()
    /** Whether the picture that the page shows, once it is there, is more red or more blue. */
    const colour = async (alt: string) => {
      const image = visitor.getByRole("main").getByRole("img", { name: alt })
      await image.scrollIntoViewIfNeeded()
      await expect
        .poll(() => image.evaluate((each: HTMLImageElement) => each.naturalWidth))
        .toBeGreaterThan(0)
      return image.evaluate((each: HTMLImageElement) => {
        const point = new OffscreenCanvas(1, 1).getContext("2d")!
        point.drawImage(each, 0, 0, 1, 1)
        const [red, , blue] = point.getImageData(0, 0, 1, 1).data
        return red! > blue! ? "red" : "blue"
      })
    }

    const old = { alt: print.alt, file: await fileOf(260, print.filename) }
    expect(await shown()).toContain(old.alt)
    expect(await colour(old.alt)).toBe("blue")
    const changed = `A pen stand, ${randomUUID().slice(0, 8)}`
    try {
      await save(changed)
      expect(await shown()).toContain(changed)
      await save(changed, await fileOf(10, `${randomUUID()}.webp`))
      expect(await shown()).toContain(changed)
      expect(await colour(changed)).toBe("red")
      // The first file's name is free again, as it is kept when the store owner crops a photograph. A server and
      // a browser each keep the picture that they had under it, a blue one.
      await save(changed, await fileOf(40, print.filename))
      expect(await shown()).toContain(changed)
      expect(await colour(changed)).toBe("red")
    } finally {
      await save(old.alt, old.file)
    }
    expect(await shown()).toContain(old.alt)
  })

  // A moment after each change the form asks the store about its fields, and it gives a save no wait. So the
  // question can leave before the save, and its answer, which knows of no refusal, can come after one.
  for (const { what, open, field, wrong, right, words } of [
    {
      what: "a setting",
      open: (page: Page) => page.goto("/admin/globals/header"),
      field: "links.0.link.url",
      wrong: "javascript:alert(1)",
      right: "/shop",
      words: /^Type a path of this store/,
    },
    {
      what: "a collection",
      open: async (page: Page) => {
        // The list opens on the newest, and other cases make item types meanwhile.
        await page.goto("/admin/collections/itemTypes?search=Tray")
        await page.getByRole("link", { name: "Tray", exact: true }).click()
      },
      field: "title",
      wrong: "",
      right: "Tray",
      words: /^This field is required/,
    },
  ]) {
    test(`the reason for a refused save stays beside its field in ${what}, whatever answer comes late`, async ({
      page,
    }) => {
      await open(page)
      const input = page.locator(`input[name="${field}"]`)
      await expect(input).toHaveValue(right)
      const isQuestion = (request: Request) =>
        request.method() === "POST" && Boolean(request.postData()?.includes('"form-state"'))
      const { promise: isRefused, resolve: answer } = Promise.withResolvers<void>()
      await page.route(
        (url) => url.pathname.startsWith("/admin/"),
        async (route) => {
          if (isQuestion(route.request())) await isRefused
          await route.continue()
        }
      )
      const asked = page.waitForRequest(isQuestion)
      const answered = page.waitForResponse((late) => isQuestion(late.request()))
      await input.fill(wrong)
      await asked
      await page.locator("#action-save").click()
      const reason = page.getByText(words)
      await expect(reason).toBeVisible()

      answer()
      await (await answered).finished()
      await page.waitForTimeout(500)
      await expect(reason).toBeVisible()

      // It goes with what it was about.
      await input.fill(right)
      await expect(reason).toBeHidden()
    })
  }

  const addressOf = async (page: Page, collection: string, slug: string) => {
    const found = await page.request.get(`/api/${collection}?where[slug][equals]=${slug}&depth=1`)
    const [doc] = (await found.json()).docs
    return { doc, address: `/api/${collection}/${doc.id}` }
  }
})
