import { setTimeout as wait } from "node:timers/promises"

import { withDatabase } from "../stack/database.mjs"
import { STORE_DATABASE } from "../stack/settings.mjs"
import { expect, signIn, test, type Page } from "./fixtures"
import { saved, word } from "./panel"

// A page that the store keeps shows the newest words at the first visit after a save (src/lib/kept-pages.ts). These
// cases have the store to themselves, by a project of their own (playwright.config.ts). Each has to know what was under
// way as something was saved, and holds pages for a moment, which another case would meet.
test.describe.configure({ mode: "default" })

test.beforeEach(({ page, admin }) => signIn(page, admin))

/** What a visitor's browser is sent for About, and whether the store had kept it or drew it now. */
async function visit(page: Page) {
  const answer = await page.request.get("/about")
  await expect(answer).toBeOK()
  return { words: await answer.text(), isKept: answer.headers()["x-nextjs-cache"] === "HIT" }
}

/** A published document of a list, whole: a part of one would be saved with whatever draft stands over it. */
async function published(page: Page, list: string, where: string) {
  const answer = await page.request.get(`/api/${list}?where${where}&depth=0`)
  const [doc] = (await answer.json()).docs
  return { doc, save: (more: object = {}) => saved(page, `${list}/${doc.id}`, { ...doc, ...more }) }
}

/**
 * The frame's links as somebody would type them. A link that is chosen has the frame read the page that it leads to,
 * and so the same tables as About's own words.
 */
async function typedFrame(page: Page) {
  const [header, footer] = await Promise.all(
    ["header", "footer"].map(async (slug) => {
      const old = await (await page.request.get(`/api/globals/${slug}?depth=0`)).json()
      const typed = JSON.parse(JSON.stringify(old), (_, value) =>
        value?.type === "reference"
          ? { ...value, type: "custom", url: "/about", reference: null }
          : value
      )
      const save = (data: object) => saved(page, `globals/${slug}`, data)
      await save(typed)
      return { typed, save, putBack: () => save(old) }
    })
  )
  return { footer: footer!, putBack: () => Promise.all([header!.putBack(), footer!.putBack()]) }
}

/** The footer's "New this week" leads to this one (tests/stack/seed.ts), and shows while shoppers can see it. */
const TRAY = { where: "[slug][equals]=tray-7", address: "/products/tray-7" }

type Change = Readonly<{
  save: () => Promise<unknown>
  putBack: () => Promise<unknown>
  /** Whether what a visitor is sent holds the change. */
  isNew: (words: string) => boolean
}>

/**
 * One of each kind of thing that About shows. The page's own words and its frame are read side by side, and `waitsFor`
 * is a table that only the other of the two needs. So while nobody can read that one, a drawing stands there with the
 * old words read, and the save goes on. Each change begins with a save, so no page is kept.
 */
const CHANGES: Record<string, { waitsFor: string; change: (page: Page) => Promise<Change> }> = {
  "a photograph": {
    waitsFor: "header",
    change: async (page) => {
      const { doc: about } = await published(page, "pages", "[slug][equals]=about")
      const last = about.hero.photographs.at(-1)
      const { doc, save } = await published(page, "media", `[id][equals]=${last}`)
      await save()
      const alt = `A pen stand, ${word()}`
      return {
        save: () => save({ alt }),
        putBack: () => save({ alt: doc.alt }),
        isNew: (words) => words.includes(alt),
      }
    },
  },
  "a page": {
    waitsFor: "header",
    change: async (page) => {
      const { save } = await published(page, "pages", "[slug][equals]=about")
      await save()
      const title = `About the stall, ${word()}`
      return { save: () => save({ title }), putBack: save, isNew: (words) => words.includes(title) }
    },
  },
  "a setting": {
    waitsFor: "pages_blocks_band",
    change: async (page) => {
      const { footer, putBack } = await typedFrame(page)
      const changed = structuredClone(footer.typed)
      const label = `New today, ${word()}`
      changed.columns[1].links[1].link.label = label
      return { save: () => footer.save(changed), putBack, isNew: (words) => words.includes(label) }
    },
  },
  "a product": {
    waitsFor: "pages_blocks_band",
    change: async (page) => {
      const { putBack } = await typedFrame(page)
      const { save } = await published(page, "products", TRAY.where)
      return {
        save: () => save({ _status: "draft" }),
        putBack: () => Promise.all([putBack(), save()]),
        isNew: (words) => !words.includes(TRAY.address),
      }
    },
  },
  // No page shows a craft's own words yet. A product whose craft isn't published is hidden, and so is a link to it.
  "a craft": {
    waitsFor: "pages_blocks_band",
    change: async (page) => {
      const { putBack } = await typedFrame(page)
      const { doc: tray } = await published(page, "products", TRAY.where)
      const { save } = await published(page, "crafts", `[id][equals]=${tray.craft}`)
      return {
        save: () => save({ _status: "draft" }),
        putBack: () => Promise.all([putBack(), save()]),
        isNew: (words) => !words.includes(TRAY.address),
      }
    },
  },
}

/** Opens About, and gives what comes of it. Its drawing stands at that table until `meanwhile` has ended. */
const visitDuring = (page: Page, table: string, meanwhile: () => Promise<unknown>) =>
  withDatabase(`${STORE_DATABASE}?application_name=holder`, async (database) => {
    const holder = await database.connect()
    try {
      await holder.query(`begin; lock table ${table} in access exclusive mode`)
      const late = visit(page)
      // It stands there once a question of the store's waits for a lock, and no other is at work for a while.
      for (let looks = 0; looks < 30;) {
        const { rows } = await database.query(
          `select count(*) filter (where wait_event_type = 'Lock') > 0
              and count(*) filter (where state = 'active' and wait_event_type is distinct from 'Lock') = 0 as stands
            from pg_stat_activity where datname = current_database() and application_name <> 'holder'`
        )
        looks = rows[0].stands ? looks + 1 : 0
        await wait(10)
      }
      await meanwhile()
      await holder.query("rollback")
      return await late
    } finally {
      holder.release(true)
    }
  })

for (const [what, { waitsFor, change }] of Object.entries(CHANGES)) {
  test(`${what} that is saved while About is being drawn shows at the first visit after that drawing`, async ({
    page,
  }) => {
    const { save, putBack, isNew } = await change(page)
    try {
      const late = await visitDuring(page, waitsFor, save)
      expect(isNew(late.words), "what was drawn meanwhile has the new words").toBe(false)

      expect(isNew((await visit(page)).words), "the first visit after it has them").toBe(true)
      expect((await visit(page)).isKept, "the page is kept again").toBe(true)
    } finally {
      await putBack()
    }
  })

  test(`${what} that is saved while nothing is drawn shows at the very next visit`, async ({
    page,
  }) => {
    const { save, putBack, isNew } = await change(page)
    try {
      await visit(page)
      const before = await visit(page)
      expect(before.isKept, "the page was kept").toBe(true)
      expect(isNew(before.words), "it had the new words").toBe(false)

      await save()
      expect(isNew((await visit(page)).words), "the very next visit has them").toBe(true)
      expect((await visit(page)).isKept, "the page is kept again").toBe(true)
    } finally {
      await putBack()
    }
  })
}
