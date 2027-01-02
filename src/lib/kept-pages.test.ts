// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { IncrementalCache } from "next/dist/server/lib/incremental-cache"
import NextsCache from "next/dist/server/lib/incremental-cache/file-system-cache"
import { nodeFs } from "next/dist/server/lib/node-fs-methods"
import RenderResult from "next/dist/server/render-result"
import ResponseCache, { type ResponseCacheEntry } from "next/dist/server/response-cache"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import KeptPages from "./kept-pages"

// What stands between a visit and a drawing here is Next.js's own, as it runs in the store. So a case fails as well once
// an update of Next.js takes away what kept-pages.ts stands on, or changes it. One more thing it stands on is seen in
// the running store alone: that each request gets a handler of its own (tests/e2e/kept-pages.e2e.spec.ts).

/** What each save marks (hooks/redrawFrame.ts). Next.js writes a page's own marks into a header that it keeps. */
const MARK = "_N_T_/(store)/layout"
const HEADERS = { "x-next-cache-tags": `_N_T_/layout,${MARK}` }

type Kept = NonNullable<ResponseCacheEntry["value"]>
type Handler = typeof KeptPages | typeof NextsCache

const folder = mkdtempSync(path.join(tmpdir(), "kept-pages-"))
afterAll(() => rmSync(folder, { recursive: true }))

/** What Next.js makes for each request, before it draws anything. */
const request = (handler: Handler = KeptPages) =>
  new IncrementalCache({
    dev: false,
    minimalMode: false,
    requestHeaders: {},
    fs: nodeFs,
    flushToDisk: true,
    serverDistDir: path.join(folder, "server"),
    maxMemoryCacheSize: 1_000_000,
    previewProps: { previewModeId: "", previewModeSigningKey: "", previewModeEncryptionKey: "" },
    // Nothing was drawn as this store was built.
    prerenderManifest: { routes: {}, dynamicRoutes: {}, notFoundRoutes: [] } as never,
    CurCacheHandler: handler,
  })

let words = "old"
const save = async (changed: string) => {
  words = changed
  await request().revalidateTag(MARK)
}

const kept = (kind: string, more: object) =>
  ({ kind, headers: HEADERS, status: 200, ...more }) as unknown as Kept
const page = (read: string, more: object = {}) =>
  kept("APP_PAGE", {
    html: RenderResult.fromStatic(read, "text/html; charset=utf-8"),
    rscData: Buffer.from(read),
    ...more,
  })
/** What a drawing that read these words gives Next.js to keep. */
const KINDS = {
  "a page": (read: string) => page(read),
  "a page that says there is none": (read: string) => page(read, { status: 404 }),
  "a page that leads to another": (read: string) => page(read, { status: 308 }),
  "a file that a route draws": (read: string) => kept("APP_ROUTE", { body: Buffer.from(read) }),
}

type Visit = Readonly<{
  what?: keyof typeof KINDS
  /** Runs while the page is drawn, once the drawing has read the store. */
  meanwhile?: () => unknown
  handler?: Handler
}>
const stores = Object.fromEntries(
  ["APP_PAGE", "APP_ROUTE"].map((kind) => [
    kind,
    new ResponseCache({
      minimalMode: false,
      route: { kind: kind as never, sourceRoute: "/(store)/about/page" },
    }),
  ])
)
/** Opens an address, and gives what the visitor reads once the store has done all that the visit asks of it. */
async function visit(address: string, { what = "a page", meanwhile, handler }: Visit = {}) {
  const draw = async () => {
    const value = KINDS[what](words)
    await meanwhile?.()
    return { value, cacheControl: { revalidate: 3600, expire: 31_536_000 } }
  }
  const routeKind = KINDS[what]("").kind
  let end: Promise<unknown> | undefined
  const sent = (await stores[routeKind]!.get(address, draw, {
    routeKind: routeKind as never,
    incrementalCache: request(handler),
    waitUntil: (promise) => void (end = promise),
  })) as { value: { html: RenderResult } | { body: Buffer } }
  await end
  return "body" in sent.value ? sent.value.body.toString() : sent.value.html.toUnchunkedString()
}

// Each look at Next.js's clock is a millisecond after the one before, as two steps of a real visit are.
let now = performance.now()
const clock = vi.spyOn(performance, "now")
beforeEach(async () => {
  clock.mockImplementation(() => (now += 1))
  await save("old")
})

describe("something is saved while it is drawn, and the next visit draws it again:", () => {
  for (const what of Object.keys(KINDS) as (keyof typeof KINDS)[]) {
    it(what, async () => {
      expect(await visit(`/${what}`, { what, meanwhile: () => save("new") })).toBe("old")
      expect(await visit(`/${what}`, { what })).toBe("new")
    })
  }

  it("twice, and the page is drawn until it has the second", async () => {
    await visit("/twice", { meanwhile: () => save("newer") })
    expect(await visit("/twice", { meanwhile: () => save("newest") })).toBe("newer")
    expect(await visit("/twice")).toBe("newest")
  })

  it("in the very millisecond in which the drawing ends", async () => {
    await visit("/at-once", { meanwhile: () => clock.mockReturnValue(now) })
    await save("new")
    clock.mockImplementation(() => (now += 1))
    expect(await visit("/at-once")).toBe("new")
  })

  // Next.js files the page before it once more, so that it isn't asked for it at each visit.
  it("and the drawing fails", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined)
    await visit("/fails")
    now += 3_600_000
    const meanwhile = async () => {
      await save("new")
      throw new Error("The database is away")
    }
    expect(await visit("/fails", { meanwhile }), "a page an hour old is sent as it is").toBe("old")
    expect(said).toHaveBeenCalledOnce()
    said.mockRestore()
    expect(await visit("/fails")).toBe("new")
  })

  for (const [way, hours] of [
    ["back", -1],
    ["forward", 1],
  ] as const) {
    it(`and the machine's clock is set ${way}`, async () => {
      const real = Date.now()
      const machine = vi.spyOn(Date, "now").mockReturnValue(real + hours * 3_600_000)
      await visit(`/set-${way}`, { meanwhile: () => save("new") })
      expect(await visit(`/set-${way}`)).toBe("new")
      machine.mockRestore()
    })
  }
})

it("a page that no save overtook is drawn once, and once after each save", async () => {
  const draws = vi.fn()
  for (const read of ["old", "old", "new", "new"]) {
    if (read !== words) await save(read)
    expect(await visit("/kept", { meanwhile: draws })).toBe(read)
  }
  expect(draws).toHaveBeenCalledTimes(2)
})

// The store reads nothing that it shows through either of them (docs/adr/0012).
it("what a fetch or unstable_cache keeps is left to Next.js", async () => {
  const keptBy = async (handler: Handler) => {
    const late = request(handler)
    await save("new")
    const data = { headers: {}, body: "old", url: "" }
    const tags = [MARK]
    await late.set("asked", { kind: "FETCH", data, revalidate: 3600 } as never, {
      fetchCache: true,
      tags,
    })
    return request(handler).get("asked", { kind: "FETCH" as never, tags })
  }
  const byNext = await keptBy(NextsCache)
  expect(byNext).toMatchObject({ value: { data: { body: "old" } } })
  expect(await keptBy(KeptPages)).toEqual(byNext)
})

it("Next.js still keeps an overtaken page by itself, or kept-pages.ts can go (docs/adr/0012)", async () => {
  const handler = NextsCache
  await visit("/by-next", { handler, meanwhile: () => save("new") })
  expect(await visit("/by-next", { handler })).toBe("old")
})
