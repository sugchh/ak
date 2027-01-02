import type { Request } from "@playwright/test"

import { expect, signIn, test, type Page } from "./fixtures"
import { answerAbout, notice, openForm, saved, success, title, word } from "./panel"

// The question before a form of the admin panel is left with something unsaved (CAT-21), by each way out of it. Each
// case has documents of its own.

/** What each page has asked for and not been given yet. */
const asked = new WeakMap<Page, Set<Request>>()
test.beforeEach(({ page, admin }) => {
  const open = new Set<Request>()
  asked.set(page, open)
  page.on("request", (request) => open.add(request))
  page.on("requestfinished", (request) => open.delete(request))
  page.on("requestfailed", (request) => open.delete(request))
  return signIn(page, admin)
})

type Owner = Readonly<{ email: string; password: string }>
const question = (page: Page) =>
  page.getByRole("dialog").filter({ hasText: "Your changes have not been saved" })
const stay = (page: Page) => question(page).getByRole("button", { name: "Stay on this page" })
const leave = (page: Page) => question(page).getByRole("button", { name: "Leave anyway" })
/**
 * Payload shows a page at Back as it was left, and reads it again, which takes what is typed in the first moment. It is
 * done once the page has asked for nothing for half a second. Playwright's own "networkidle" says so of a page that was
 * idle once, whatever it asks for after that.
 */
async function isReadAgain(page: Page) {
  let last = Date.now()
  const idle = () => {
    if (asked.get(page)!.size > 0) last = Date.now()
    return Date.now() - last
  }
  await expect.poll(idle, { intervals: [50] }).toBeGreaterThan(500)
}
/** A step in the tab's history, as its button takes it. Playwright's own waits for a page that may not come. */
const step = (page: Page, by: -1 | 1) => page.evaluate((way) => history.go(way), by)

/** Types a title, and waits until the store has locked the form for whoever types, which it does as the form asks. */
async function typeTitle(page: Page, words: string) {
  const answer = answerAbout(page, words)
  await title(page).fill(words)
  await answer
}

/** Presses the link over every form that leads to the dashboard. */
const goHome = (page: Page) => page.locator('a[href="/admin"]').first().click()
const isHome = (page: Page) => expect(page).toHaveURL(/\/admin$/)

/** A product as a draft with its title alone, in a list of its own, which is where Back leads from its form. */
async function openFromList(page: Page) {
  const name = `Left ${word()}`
  await saved(page, "products?draft=true", { title: name, _status: "draft" })
  await page.goto(`/admin/collections/products?search=${name.replace(" ", "+")}`)
  await page.getByRole("link", { name }).click()
  await expect(page.locator('form[data-form-ready="true"]').first()).toBeVisible()
  await expect(title(page)).toHaveValue(name)
  return name
}

test("Back and Forward ask first, and the form keeps what was typed until somebody agrees", async ({
  page,
}) => {
  const name = await openFromList(page)
  const form = page.url()
  // Nothing is lost here, so nothing is asked.
  await step(page, -1)
  await expect(page).toHaveURL(/\/products\?/)
  await page.getByRole("link", { name }).click()
  await expect(title(page)).toHaveValue(name)
  await goHome(page)
  await isHome(page)
  await step(page, -1)
  await expect(title(page)).toHaveValue(name)
  await isReadAgain(page)

  await title(page).fill("Typed and not saved")
  for (const way of [-1, 1] as const) {
    await step(page, way)
    await expect(question(page)).toBeVisible()
    await stay(page).click()
    await expect(question(page)).toBeHidden()
    await expect(page).toHaveURL(form)
    await expect(title(page)).toHaveValue("Typed and not saved")
  }
  // Twice in a row is one question, and Esc is the answer that loses nothing.
  await step(page, -1)
  await expect(question(page)).toBeVisible()
  await step(page, -1)
  await page.keyboard.press("Escape")
  await expect(question(page)).toBeHidden()
  await expect(title(page)).toHaveValue("Typed and not saved")

  await step(page, 1)
  await leave(page).click()
  await isHome(page)
  await expect(title(page)).toHaveCount(0)
  await step(page, -1)
  await expect(title(page)).toHaveValue(name)
  await isReadAgain(page)
  await title(page).fill("Typed again")
  await step(page, -1)
  await leave(page).click()
  await expect(page).toHaveURL(/\/products\?/)
  await expect(page.getByRole("link", { name })).toBeVisible()
})

// Such a one doesn't say which way a step went, so the guard takes each for Back.
test("Back asks in a browser without the Navigation API too", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "navigation", { value: undefined }))
  const name = await openFromList(page)
  await title(page).fill("Typed and not saved")
  await step(page, -1)
  await stay(page).click()
  await expect(title(page)).toHaveValue("Typed and not saved")
  await step(page, -1)
  await leave(page).click()
  await expect(page.getByRole("link", { name })).toBeVisible()
  await expect(title(page)).toHaveCount(0)
})

test("a reload and a closed tab ask in the browser's own words, and only while something is unsaved", async ({
  page,
}) => {
  await openFromList(page)
  const asked: string[] = []
  page.on("dialog", async (dialog) => {
    asked.push(dialog.type())
    await dialog.dismiss()
  })
  await title(page).fill("Typed and not saved")
  await page.evaluate(() => location.reload())
  await expect.poll(() => asked).toEqual(["beforeunload"])
  await page.close({ runBeforeUnload: true })
  await expect.poll(() => asked).toEqual(["beforeunload", "beforeunload"])
  expect(page.isClosed()).toBe(false)
  await expect(title(page)).toHaveValue("Typed and not saved")

  await page.locator("#action-save-draft").click()
  await expect(page.getByText(/^Saved as a draft|^Saved, but/)).toBeVisible()
  await page.close({ runBeforeUnload: true })
  await expect.poll(() => page.isClosed()).toBe(true)
  expect(asked).toHaveLength(2)
})

test("a drawer asks by every way out of it, and the form under it keeps its own", async ({
  page,
}) => {
  await openFromList(page)
  await title(page).fill("Typed under it")
  await page.getByRole("button", { name: "Facts", exact: true }).click()
  const add = page.locator("#field-materials").getByRole("button", { name: /Add new/i })
  const drawer = page.locator("dialog.doc-drawer")
  const name = drawer.locator("input#field-title")

  // Untouched, it closes at once.
  await add.click()
  await expect(name).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)

  await add.click()
  await name.fill("Shola pith")
  // An open list of choices takes the key for itself.
  await drawer.locator("#field-claims input").first().click()
  await expect(drawer.locator(".rs__menu")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(drawer.locator(".rs__menu")).toHaveCount(0)
  await expect(question(page)).toBeHidden()

  const ways: Record<string, () => Promise<void>> = {
    Esc: () => page.keyboard.press("Escape"),
    "a press beside it": () => page.mouse.click(8, 400),
    "its cross": () => drawer.locator(".doc-drawer__header-close").click(),
    Back: () => step(page, -1),
  }
  for (const [way, go] of Object.entries(ways)) {
    await go()
    await expect(question(page), way).toBeVisible()
    await expect(question(page), way).toHaveCount(1)
    await stay(page).click()
    await expect(question(page), way).toBeHidden()
    await expect(name, way).toHaveValue("Shola pith")
  }
  await page.keyboard.press("Escape")
  await leave(page).click()
  await expect(drawer).toHaveCount(0)
  await expect(title(page)).toHaveValue("Typed under it")
  const found = await page.request.get("/api/materials?where[title][equals]=Shola pith")
  expect((await found.json()).docs).toEqual([])
})

test("a new document in the place of the one in a drawer asks first", async ({ page }) => {
  const { id } = await saved(page, "products?draft=true", { title: `Under ${word()}` })
  await openForm(page, `collections/products/${id}`)
  await page.getByRole("button", { name: "Facts", exact: true }).click()
  await page
    .locator("#field-materials")
    .getByRole("button", { name: /Add new/i })
    .click()
  const drawer = page.locator("dialog.doc-drawer")
  const name = drawer.locator("input#field-title")
  await name.fill(`Clay ${word()}`)
  await drawer.locator("#action-save").click()
  // The form stays open on what it has made, with its own menu.
  await expect(drawer.locator(".doc-controls__dots")).toBeVisible()
  await name.fill("Terracotta")
  await drawer.locator(".doc-controls__dots").click()
  await page.locator("button#action-create").click()
  await stay(page).click()
  await expect(name).toHaveValue("Terracotta")
  await drawer.locator(".doc-controls__dots").click()
  await page.locator("button#action-create").click()
  await leave(page).click()
  await expect(name).toHaveValue("")
})

// Words that somebody searches by are nothing that a form loses.
test("a list to choose from closes without a question, whatever was searched for", async ({
  page,
}) => {
  await openForm(page, "collections/products/create")
  await page.getByRole("button", { name: "Add Photograph" }).click()
  await page.getByRole("button", { name: "Choose from existing" }).click()
  const drawer = page.locator("dialog.drawer")
  await drawer.locator('input[placeholder^="Search"]').first().fill("owl")
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
  await expect(question(page)).toBeHidden()
})

// It saves itself half a second after a pause, so this is what it couldn't save.
test("a form that saves itself asks too, while the store doesn't take what was typed", async ({
  page,
}) => {
  const name = `Saves itself ${word()}`
  const { id } = await saved(page, "pages", {
    title: name,
    hero: { type: "none" },
    layout: [{ blockType: "content" }],
    _status: "published",
  })
  await page.goto("/admin/collections/pages")
  await page.getByRole("link", { name }).click()
  await expect(title(page)).toHaveValue(name)
  await page.route(/autosave=true/, (route) => route.abort())
  await title(page).fill("Typed while the line was down")
  await step(page, -1)
  await stay(page).click()
  await expect(title(page)).toHaveValue("Typed while the line was down")
  const asked: string[] = []
  page.once("dialog", async (dialog) => {
    asked.push(dialog.type())
    await dialog.dismiss()
  })
  await page.evaluate(() => location.reload())
  await expect.poll(() => asked).toEqual(["beforeunload"])
  await goHome(page)
  await expect(question(page)).toBeVisible()
  await leave(page).click()
  await isHome(page)
  await page.request.delete(`/api/pages/${id}`)
})

/** Signs out in another tab of the same browser, and gives that tab. */
async function signOutElsewhere(page: Page) {
  const other = await page.context().newPage()
  await other.goto("/admin")
  const out = other.locator('a[href="/admin/logout"]').first()
  // The menu is closed on a laptop, until somebody opens it.
  await out.evaluate((link: HTMLElement) => link.click())
  await expect(other).toHaveURL(/\/admin\/login/)
  return other
}
async function signInThere(other: Page, { email, password }: Owner) {
  await expect(other).toHaveURL(/\/admin\/login/)
  await other.locator("#field-email").fill(email)
  await other.locator("#field-password").fill(password)
  await other.locator('button[type="submit"]').click()
  await isHome(other)
}

// Payload leaves a form for its page to sign in by itself, and what was typed went with it (CAT-33).
test.describe("when the session ends, what was typed stays", () => {
  const SAYS = "You’ve been signed out. Sign in again in another tab, then save here."

  test("as somebody signs out in another tab, and it is saved once they are back", async ({
    page,
    admin,
  }) => {
    await openFromList(page)
    await title(page).fill("Typed before it ended")
    const other = await signOutElsewhere(page)
    await expect(notice(page, SAYS)).toBeVisible()
    await expect(title(page)).toHaveValue("Typed before it ended")
    await goHome(page)
    await stay(page).click()

    await signInThere(other, admin)
    await page.locator("#action-save-draft").click()
    await expect(success(page)).toBeVisible()
    await expect(title(page)).toHaveValue("Typed before it ended")
  })

  test("as its time runs out", async ({ page }) => {
    await page.clock.install()
    await openFromList(page)
    await title(page).fill("Typed before it ended")
    await page.clock.fastForward(15 * 24 * 60 * 60 * 1000)
    await expect(notice(page, SAYS)).toBeVisible()
    await expect(title(page)).toHaveValue("Typed before it ended")
    await expect(page).toHaveURL(/\/products\/\d+$/)
  })
})

// Payload locks a form in the name of whoever types in it, and the tab forgets who that is as the session ends. It took
// the form's own owner for somebody else then, and "Go back" in that question leaves without asking (CAT-21).
test.describe("a form that was kept as the session ended is still its owner's once they are back", () => {
  /** Signs in again in the other tab, and comes back to this one. */
  async function comeBack(page: Page, other: Page, owner: Owner) {
    await signInThere(other, owner)
    // Each tab of Playwright's has the focus all the time, so this one is told that somebody came back to it.
    const isKnown = page.waitForResponse(/\/api\/users\/me/).catch(() => null)
    await page.evaluate(() => window.dispatchEvent(new Event("focus")))
    await Promise.race([isKnown, page.waitForTimeout(2_000)])
    await isReadAgain(page)
  }
  async function expectOwn(page: Page) {
    await page.locator("#action-save-draft").click()
    await expect(success(page)).toBeVisible()
    // Payload answers each change, and by the second answer it has shown what the first one said.
    for (const words of ["Typed after it", "Typed after it, twice"]) await typeTitle(page, words)
    await expect(page.getByText("Document locked")).toBeHidden()
    await expect(title(page)).toHaveValue("Typed after it, twice")
  }

  test("after a sign-out in another tab", async ({ page, admin }) => {
    await openFromList(page)
    await typeTitle(page, "Typed before it ended")
    const other = await signOutElsewhere(page)
    await expect(notice(page, "You’ve been signed out.")).toBeVisible()
    await comeBack(page, other, admin)
    await expectOwn(page)
  })

  test("after its time ran out", async ({ page, context, admin }) => {
    await page.clock.install()
    await openFromList(page)
    await typeTitle(page, "Typed before it ended")
    await page.clock.fastForward(15 * 24 * 60 * 60 * 1000)
    await expect(notice(page, "You’ve been signed out.")).toBeVisible()
    // The store's own clock stood still meanwhile, and the next session is counted by it.
    await page.clock.setSystemTime(new Date())
    const other = await context.newPage()
    await other.goto("/admin")
    await comeBack(page, other, admin)
    await expectOwn(page)
  })
})

// Two people may look after one store in one browser. The store keeps who changed a price, and the form that one of them
// left would be saved in the name of the other.
test.describe("a form that somebody else comes back to", () => {
  const whose = (page: Page) => page.getByRole("dialog").filter({ hasText: "Somebody else typed" })
  /** Payload keeps a form locked for five minutes after the last letter, and nobody else saves it until then. */
  async function unlock(page: Page) {
    const [list, id] = page.url().split("/").slice(-2)
    const own = `where[document.relationTo][equals]=${list}&where[document.value][equals]=${id}`
    const gone = await page.request.delete(`/api/payload-locked-documents?${own}`)
    await expect(gone).toBeOK()
    expect((await gone.json()).docs.length).toBeGreaterThan(0)
  }
  const kept = async (page: Page, route: string) =>
    (await (await page.request.get(`/api/${route}?draft=true&depth=0`)).json()).title

  test("says whose words it holds, and is saved in the other's name once they want that", async ({
    page,
    admin,
    colleague,
  }) => {
    const name = await openFromList(page)
    const route = `products/${page.url().split("/").at(-1)}`
    await typeTitle(page, "Typed by the first")
    await unlock(page)
    const other = await signOutElsewhere(page)
    await expect(notice(page, "You’ve been signed out.")).toBeVisible()
    await signInThere(other, colleague)
    await page.evaluate(() => window.dispatchEvent(new Event("focus")))
    await expect(whose(page)).toContainText(
      `${admin.email} typed what isn’t saved here, and you are signed in as ${colleague.email}.`
    )
    expect(await kept(page, route)).toBe(name)
    await whose(page).getByRole("button", { name: "Keep it" }).click()
    await expect(title(page)).toHaveValue("Typed by the first")
    await page.locator("#action-save-draft").click()
    await expect(success(page)).toBeVisible()
    expect(await kept(page, route)).toBe("Typed by the first")
  })

  /** A page whose last words weren't saved as its owner was signed out, and somebody else in the other tab. */
  async function leaveHalfSaved(page: Page, colleague: Owner) {
    const name = `Left ${word()}`
    const { id } = await saved(page, "pages", {
      title: name,
      hero: { type: "none" },
      layout: [{ blockType: "content" }],
      _status: "published",
    })
    await openForm(page, `collections/pages/${id}`)
    await page.route(/autosave=true/, (route) => route.abort())
    await typeTitle(page, "Typed by the first")
    await expect(notice(page, "The store wasn’t reached.")).toBeVisible()
    await unlock(page)
    const other = await signOutElsewhere(page)
    await expect(notice(page, "You’ve been signed out.")).toBeVisible()
    await page.unroute(/autosave=true/)
    await signInThere(other, colleague)
    return { name, route: `pages/${id}` }
  }

  test("saves nothing by itself at their first letter, before they have read that", async ({
    page,
    colleague,
  }) => {
    const { name, route } = await leaveHalfSaved(page, colleague)
    const sent: string[] = []
    page.on("request", (request) => {
      if (request.url().includes("autosave=true")) sent.push(request.url())
    })
    // At once, and with nothing that tells the tab that somebody has come back to it.
    await title(page).press("End")
    await title(page).pressSequentially("!")
    await expect(whose(page)).toBeVisible()
    await page.waitForTimeout(1_500)
    expect(sent).toEqual([])
    expect(await kept(page, route)).toBe(name)

    await whose(page).getByRole("button", { name: "Keep it" }).click()
    await title(page).press("End")
    await title(page).pressSequentially("!")
    await expect.poll(() => kept(page, route)).toBe("Typed by the first!!")
  })

  // No page to sign in tells this tab of it, such as one in the shop.
  test("says so too where the tab never heard that the first one had signed out", async ({
    page,
    colleague,
  }) => {
    await openFromList(page)
    await typeTitle(page, "Typed by the first")
    await expect(await page.request.post("/api/users/logout")).toBeOK()
    await signIn(page, colleague)
    await page.evaluate(() => window.dispatchEvent(new Event("focus")))
    await expect(whose(page)).toBeVisible()
  })

  test("is read again without what the first one typed, once they want that", async ({
    page,
    colleague,
  }) => {
    const { name, route } = await leaveHalfSaved(page, colleague)
    await page.evaluate(() => window.dispatchEvent(new Event("focus")))
    await whose(page)
      .getByRole("button", { name: /^Leave it/ })
      .click()
    await expect(title(page)).toHaveValue(name)
    expect(await kept(page, route)).toBe(name)
  })
})

// What it shows would stand there for whoever uses the browser next.
test.describe("a form that shows a customer's details is not kept", () => {
  async function typeInAccount(page: Page, shopper: Owner) {
    const found = `/api/users?where[email][equals]=${shopper.email}&depth=0`
    const { docs } = await (await page.request.get(found)).json()
    await openForm(page, `collections/users/${docs[0].id}`)
    await expect(page.locator("input#field-email")).toHaveValue(shopper.email)
    await page.locator("input#field-name").fill("Typed and not saved")
    await isReadAgain(page)
  }
  const isGone = async (page: Page, shopper: Owner) => {
    await expect(page).toHaveURL(/\/admin\/(login|logout-inactivity)/)
    await expect(page.locator("input#field-name")).toHaveCount(0)
    await expect(page.locator("body")).not.toContainText(shopper.email)
  }

  test("after a sign-out in another tab", async ({ page, shopper }) => {
    await typeInAccount(page, shopper)
    await signOutElsewhere(page)
    await isGone(page, shopper)
  })

  test("after its time ran out", async ({ page, shopper }) => {
    await page.clock.install()
    await typeInAccount(page, shopper)
    await page.clock.fastForward(15 * 24 * 60 * 60 * 1000)
    await isGone(page, shopper)
  })
})

// A form that says nothing of itself: Payload's own for several documents at once.
test("what was typed for several products at once isn't lost by a press of Esc", async ({
  page,
}) => {
  const name = `Several ${word()}`
  for (const each of ["one", "two"])
    await saved(page, "products?draft=true", { title: `${name} ${each}`, _status: "draft" })
  await page.goto(`/admin/collections/products?search=${name.replace(" ", "+")}`)
  await expect(page.locator("tbody tr")).toHaveCount(2)
  await page.locator("thead input[type=checkbox]").check()
  await page.getByRole("button", { name: "Edit", exact: true }).click()
  const drawer = page.locator("dialog.drawer")
  await drawer.locator(".field-select input").first().click()
  await drawer.getByText("Subtitle", { exact: true }).click()
  const subtitle = drawer.locator("input#field-subtitle")
  await subtitle.fill("Typed for both")
  await page.keyboard.press("Escape")
  await stay(page).click()
  await expect(subtitle).toHaveValue("Typed for both")
  await page.keyboard.press("Escape")
  await leave(page).click()
  await expect(drawer).toHaveCount(0)
})
