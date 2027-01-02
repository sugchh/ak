import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OPENED_AT } from "./opened-at"
import { guardPanel, noteForm, NOT_REACHED, SIGNED_OUT } from "./panel-line"
import { draftReasonsAt, noteFields, reasonsAt } from "./refused-fields"
import { keepTyped, noteTyped } from "./unsaved"

// CAT-33 and CAT-22: what stands between the admin panel and the store. Payload's own forms and lists read each answer,
// so a failure has to come to them as an answer of the store's, in plain words.

const ask = vi.fn<typeof fetch>()
const say = vi.fn<(words: string) => void>()
/** Whether what was typed in the panel's forms is whoever's is signed in now, or they know that it isn't. */
const isTheirs = vi.fn<(id: unknown) => boolean>()
let panel: ReturnType<typeof guardPanel>

const json = (body: object, status = 200) => Response.json(body, { status })
const ME = { user: { id: 1, roles: ["admin"] }, exp: 1 }
/** What the store answers, by the path that is asked. */
function answerWith(answers: Record<string, () => Response | Promise<Response>>) {
  ask.mockImplementation((input) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input, location.href)
    return Promise.resolve(answers[pathname]?.() ?? json({}, 404))
  })
}
const cut = () => Promise.reject(new TypeError("Failed to fetch"))
const form = (data: object) => {
  const body = new FormData()
  body.append("_payload", JSON.stringify(data))
  return body
}
const save = (data: object, asked = "") =>
  panel.fetch(`/api/pages/5${asked}`, { method: "PATCH", body: form(data) })
/** What the admin panel reads of an answer. */
const read = async (answer: Response) => ({
  status: answer.status,
  ...((await answer.json()) as object),
})

beforeEach(() => {
  ask.mockReset()
  say.mockReset()
  isTheirs.mockReset().mockReturnValue(true)
  panel = guardPanel(ask, say, isTheirs)
})
afterEach(() => {
  vi.restoreAllMocks()
  history.replaceState(null, "", "/")
})

describe("a press that the store doesn't answer", () => {
  it.each([
    ["the line is cut", cut],
    [
      "a server in front of the store answers in its place",
      () => new Response("<h1>", { status: 502 }),
    ],
  ])("says so in a form when %s", async (_, lost) => {
    answerWith({ "/api/pages/5": lost })
    expect(await read(await save({ title: "A" }))).toEqual({
      status: 503,
      errors: [{ message: NOT_REACHED }],
    })
  })

  it("says so in a list, which reads what was done to each row", async () => {
    answerWith({ "/api/products": cut })
    const gone = await panel.fetch("/api/products?where[id][in]=1", { method: "DELETE" })
    expect(await read(gone)).toEqual({
      status: 503,
      message: "Nothing was changed.",
      docs: [],
      errors: [{ message: NOT_REACHED }],
    })
  })

  it("says so by itself where the panel reads something, and lets that fail", async () => {
    answerWith({ "/api/crafts": cut })
    await expect(panel.fetch("/api/crafts?limit=10")).rejects.toThrow("Failed to fetch")
    expect(say).toHaveBeenCalledExactlyOnceWith(NOT_REACHED)
  })

  it("says nothing of what nobody pressed, such as the width of a column that the panel remembers", async () => {
    answerWith({ "/api/payload-preferences/products-list": cut })
    await panel.fetch("/api/payload-preferences/products-list", { method: "POST" })
    // Payload's form waits for this one for ever once it fails, and every later save with it.
    expect((await panel.fetch("/api/payload-preferences/products-list")).status).toBe(503)
    expect(say).not.toHaveBeenCalled()
  })

  it("says why a version isn't brought back, which its page doesn't", async () => {
    const back = () => panel.fetch("/api/pages/versions/7?draft=false", { method: "post" })
    answerWith({ "/api/pages/versions/7": cut })
    await back()
    answerWith({
      "/api/pages/versions/7": () => json({ errors: [{ message: "“Here” leads nowhere." }] }, 400),
    })
    await back()
    expect(say.mock.calls).toEqual([[NOT_REACHED], ["“Here” leads nowhere."]])
  })

  it("leaves a request that the panel gave up itself as it is", async () => {
    const stop = new AbortController()
    stop.abort()
    answerWith({ "/api/crafts": cut })
    await expect(panel.fetch("/api/crafts", { signal: stop.signal })).rejects.toThrow()
    expect(say).not.toHaveBeenCalled()
  })
})

// The panel can't draw a part that hasn't come, and puts back each letter that is typed until it has.
it("gives the panel what a server function answers once all of it is here", async () => {
  let end = () => {}
  const inTwo = new ReadableStream<Uint8Array>({
    start(sent) {
      sent.enqueue(new TextEncoder().encode("first "))
      end = () => {
        sent.enqueue(new TextEncoder().encode("last"))
        sent.close()
      }
    },
  })
  answerWith({ "/admin/collections/products/5": () => new Response(inTwo) })
  let isGiven = false
  const given = panel
    .fetch("/admin/collections/products/5", { method: "POST", headers: { "next-action": "4f" } })
    .then((response) => {
      isGiven = true
      return response.text()
    })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(isGiven).toBe(false)
  end()
  expect(await given).toBe("first last")
})

describe("a press once the session has ended", () => {
  const refused = () =>
    json({ errors: [{ message: "You are not allowed to perform this action." }] }, 403)

  it("says so in a form and in a list", async () => {
    const me = () => json({ user: null })
    answerWith({ "/api/pages/5": refused, "/api/pages": refused, "/api/users/me": me })
    expect(await read(await save({}))).toEqual({
      status: 403,
      errors: [{ message: `${SIGNED_OUT}, then save.` }],
    })
    const gone = await panel.fetch("/api/pages?where[id][in]=1", { method: "DELETE" })
    expect(await read(gone)).toMatchObject({
      status: 403,
      errors: [{ message: `${SIGNED_OUT}, then try again.` }],
    })
  })

  it("says so where a shopper has signed in since, in the same browser", async () => {
    const me = () => json({ user: { id: 2, roles: ["customer"] } })
    answerWith({ "/api/pages/5": refused, "/api/users/me": me })
    expect(await read(await save({}))).toMatchObject({
      errors: [{ message: `${SIGNED_OUT}, then save.` }],
    })
  })

  it("keeps the store's own words for who is signed in, and for who signs in", async () => {
    const wrong = () => json({ errors: [{ message: "The email or password is incorrect." }] }, 401)
    answerWith({
      "/api/pages/5": refused,
      "/api/users/me": () => json(ME),
      "/api/users/login": wrong,
    })
    expect(await read(await save({}))).toMatchObject({
      errors: [{ message: "You are not allowed to perform this action." }],
    })
    const login = await panel.fetch("/api/users/login", { method: "POST", body: form({}) })
    expect(await read(login)).toMatchObject({
      errors: [{ message: "The email or password is incorrect." }],
    })
  })

  // Payload leaves the form for its page of who was signed out, when the store renews no session.
  it("keeps the form that is open when the panel asks for a longer session", async () => {
    answerWith({ "/api/users/me": () => json(ME) })
    await panel.fetch("/api/users/me")
    answerWith({ "/api/users/refresh-token": refused, "/api/users/me": () => json({ user: null }) })
    const renewed = await panel.fetch("/api/users/refresh-token?refresh", { method: "post" })
    expect(await read(renewed)).toEqual({ status: 200, ...ME })
    expect(say).toHaveBeenCalledExactlyOnceWith(`${SIGNED_OUT}, then save.`)
    answerWith({ "/api/users/refresh-token": cut })
    expect((await panel.fetch("/api/users/refresh-token", { method: "post" })).status).toBe(200)
  })
})

// Two people who may both open the panel can use one browser. What one typed would be saved in the other's name.
describe("a form that was kept once the session ended", () => {
  const saved = () => json({ doc: {} })
  const signedOut = { "/api/pages/5": () => json({}, 403), "/api/users/me": () => json({}) }
  const SAVES = [
    ["by itself", "?draft=true&autosave=true"],
    ["by a press", "?draft=true"],
  ] as const
  const sent = () => ask.mock.calls.filter(([, init]) => init?.method === "PATCH").length

  it.each(SAVES)(
    "isn't saved %s before somebody else has read whose words it holds",
    async (_, asked) => {
      answerWith(signedOut)
      await save({}, asked)
      isTheirs.mockReturnValue(false)
      answerWith({ "/api/pages/5": saved, "/api/users/me": () => json(ME) })
      for (const each of [1, 2]) expect((await save({}, asked)).status, String(each)).toBe(409)
      expect(isTheirs).toHaveBeenLastCalledWith(1)
      expect(sent()).toBe(1)
      isTheirs.mockReturnValue(true)
      expect((await save({}, asked)).status).toBe(200)
    }
  )

  it.each(SAVES)(
    "isn't saved %s while the store doesn't say who is signed in",
    async (_, asked) => {
      answerWith(signedOut)
      await save({}, asked)
      answerWith({ "/api/pages/5": saved, "/api/users/me": cut })
      expect((await save({}, asked)).status).toBe(503)
      expect(sent()).toBe(1)
    }
  )

  it("is asked of no more once its own owner is back", async () => {
    answerWith(signedOut)
    await save({})
    answerWith({ "/api/pages/5": saved, "/api/users/me": () => json(ME) })
    await save({})
    isTheirs.mockClear()
    await save({})
    expect(isTheirs).not.toHaveBeenCalled()
  })
})

describe("a form that saves itself", () => {
  it.each([
    ["the store isn't reached", { "/api/pages/5": cut }, NOT_REACHED],
    [
      "the session has ended",
      { "/api/pages/5": () => json({}, 403), "/api/users/me": () => json({ user: null }) },
      `${SIGNED_OUT}, then save.`,
    ],
    [
      "another tab has saved",
      { "/api/pages/5": () => json({ errors: [{ message: "This page changed." }] }, 409) },
      "This page changed.",
    ],
  ])("says once that %s, however often it tries", async (_, answers, words) => {
    answerWith(answers)
    const draft = await save({}, "?draft=true&autosave=true")
    expect(await draft.json()).toEqual({ errors: [] })
    expect(say).toHaveBeenCalledExactlyOnceWith(words)
  })

  it("leaves what is wrong with a field to the form", async () => {
    const wrong = { errors: [{ data: { errors: [{ path: "slug", message: "Taken" }] } }] }
    answerWith({ "/api/pages/5": () => json(wrong, 400) })
    expect(await (await save({}, "?autosave=true")).json()).toEqual(wrong)
    expect(say).not.toHaveBeenCalled()
  })
})

describe("the state that a form was opened on", () => {
  const sent = () => ask.mock.calls.map(([, init]) => new Headers(init?.headers).get(OPENED_AT))
  const savedAt = (updatedAt: string) => ({ "/api/pages/5": () => json({ doc: { updatedAt } }) })

  it("goes with each save of a form, and with nothing else", async () => {
    answerWith(savedAt("t2"))
    await save({ updatedAt: "t1" })
    await panel.fetch("/api/pages/5", {
      method: "PATCH",
      body: JSON.stringify({ updatedAt: "t1" }),
    })
    await panel.fetch("/api/pages", { method: "POST", body: form({ updatedAt: "t1" }) })
    expect(sent()).toEqual(["t1", null, null])
  })

  it("is the form's own last save where the next one leaves before the form has heard of it", async () => {
    answerWith(savedAt("t2"))
    await save({ updatedAt: "t1" }, "?autosave=true")
    answerWith(savedAt("t3"))
    await save({ updatedAt: "t1" }, "?autosave=true")
    await save({ updatedAt: "t2" })
    await save({ updatedAt: "t0" })
    expect(sent()).toEqual(["t1", "t2", "t3", "t0"])
  })

  // Payload's Unpublish sends no form, and then puts the old state back into the one that is open.
  it("goes with a press beside the form too, and the form goes on from there", async () => {
    noteForm("/api/pages/5", "t1")
    answerWith(savedAt("t2"))
    const body = JSON.stringify({ _status: "draft" })
    await panel.fetch("/api/pages/5?unpublishAllLocales=false", { method: "patch", body })
    await save({ updatedAt: "t1" })
    noteForm("/api/pages/5", undefined)
    await panel.fetch("/api/pages/5", { method: "patch", body })
    expect(sent()).toEqual(["t1", "t2", null])
  })

  it("is that of the save before it, which a press waits for", async () => {
    const first = Promise.withResolvers<Response>()
    answerWith({ "/api/pages/5": () => first.promise })
    const draft = save({ updatedAt: "t1" }, "?autosave=true")
    const publish = save({ updatedAt: "t1" })
    await new Promise((done) => setTimeout(done, 20))
    expect(ask).toHaveBeenCalledOnce()
    answerWith(savedAt("t3"))
    first.resolve(json({ doc: { updatedAt: "t2" } }))
    await Promise.all([draft, publish])
    expect(sent()).toEqual(["t1", "t2"])
  })

  it("is none yet for a setting that nobody had saved", async () => {
    answerWith({ "/api/globals/header": () => json({ result: { updatedAt: "t1" } }) })
    const setting = () =>
      panel.fetch("/api/globals/header?depth=0", { method: "post", body: form({ links: [] }) })
    await setting()
    await setting()
    expect(sent()).toEqual(["never", "t1"])
  })
})

describe("a page of the panel", () => {
  const open = (address: string, headers: Record<string, string> = { rsc: "1" }) =>
    panel.fetch(address, { headers })
  const isPending = async (wait: Promise<unknown>) =>
    Promise.race([wait.then(() => false), new Promise((done) => setTimeout(done, 20, true))])

  it("that isn't reached leaves the one that is open, and says so", async () => {
    answerWith({ "/admin/collections/products": cut })
    const replace = vi.spyOn(history, "replaceState")
    expect(await isPending(open("/admin/collections/products?search=mat"))).toBe(true)
    expect(say).toHaveBeenCalledExactlyOnceWith(NOT_REACHED)
    // The router waits for it no longer, and its bar goes.
    expect(replace).toHaveBeenCalledOnce()
  })

  it("that is fetched ahead may fail in silence", async () => {
    answerWith({ "/admin/collections/products": cut })
    const ahead = open("/admin/collections/products", { rsc: "1", "next-router-prefetch": "1" })
    await expect(ahead).rejects.toThrow()
    expect(say).not.toHaveBeenCalled()
  })

  it("says why it is the page to sign in, where nobody asked for that one", async () => {
    answerWith({ "/admin/login": () => new Response("") })
    await open("/admin/login?redirect=%2Fadmin%2Fcollections%2Fproducts")
    expect(say).toHaveBeenCalledExactlyOnceWith(`${SIGNED_OUT}, then try again.`)
    await open("/admin/login")
    expect(say).toHaveBeenCalledOnce()
  })

  // Payload leaves the form for it by itself, when the session runs out and when somebody signs out in another tab.
  it("doesn't take the place of a form that holds something unsaved, and says what to do", async () => {
    answerWith({
      "/admin/login": () => new Response(""),
      "/admin/logout-inactivity": () => new Response(""),
    })
    noteTyped("a drawer")
    for (const address of ["/admin/login", "/admin/logout-inactivity?redirect=%2Fadmin"]) {
      expect(await isPending(open(address)), address).toBe(true)
      expect(say).toHaveBeenLastCalledWith(
        "You’ve been signed out. Sign in again in another tab, then save here."
      )
    }
    expect(ask).not.toHaveBeenCalled()
    // Somebody who agreed to lose it has pressed a link, and the store sends them on to sign in.
    expect(await isPending(open("/admin/login?redirect=%2Fadmin"))).toBe(false)
    keepTyped(() => false)
    expect(await isPending(open("/admin/login"))).toBe(false)
  })

  // What it shows of a customer stands there for whoever uses the browser next.
  it.each(["/admin/account", "/admin/collections/orders", "/admin/collections/users/7"])(
    "takes the place of a form that shows a customer's details, as of %s",
    async (address) => {
      history.replaceState(null, "", address)
      const refused = () => json({}, 403)
      answerWith({
        "/admin/login": () => new Response(""),
        "/api/users/me": () => json({}),
        "/api/users/refresh-token": refused,
      })
      noteTyped("a drawer")
      expect(await isPending(open("/admin/login"))).toBe(false)
      // Payload leaves the form by itself once it learns that the session has ended.
      const renewed = await panel.fetch("/api/users/refresh-token?refresh", { method: "post" })
      expect(renewed.status).toBe(403)
      keepTyped(() => false)
    }
  )
})

describe("which fields the store refused", () => {
  const TITLE = { path: "title", message: "Type the title." }
  const refuse = () => json({ errors: [{ data: { errors: [TITLE] }, message: "Invalid" }] }, 400)
  const named = () => reasonsAt("/api/pages/5").map(({ path }) => path)
  const draft = () => json({ doc: { _status: "draft" } })
  beforeEach(() => noteFields("/api/pages/5", { title: { value: "" } }))
  afterEach(() => noteFields("/api/pages/5", undefined))

  it("is known from a refused publish until the page is published", async () => {
    answerWith({ "/api/pages/5": refuse })
    await save({ title: "", _status: "published" })
    expect(named()).toEqual(["title"])
    answerWith({ "/api/pages/5": draft })
    await save({ title: "", _status: "draft" }, "?autosave=true&draft=true")
    expect(named(), "a draft that saves itself").toEqual(["title"])
    answerWith({ "/api/pages/5": () => json({ errors: [{ message: "Wait a moment" }] }, 409) })
    await save({ title: "", _status: "published" })
    expect(named(), "a refusal that names no field").toEqual(["title"])
    answerWith({ "/api/pages/5": () => json({ doc: { _status: "published" } }) })
    await save({ title: "A", _status: "published" })
    expect(named()).toEqual([])
  })

  it("is known apart for a draft, until a draft is saved", async () => {
    const ofDraft = () => draftReasonsAt("/api/pages/5").map(({ path }) => path)
    for (const asked of ["?autosave=true&draft=true", "?draft=true"]) {
      answerWith({ "/api/pages/5": refuse })
      await save({ title: "", _status: "draft" }, asked)
      expect([named(), ofDraft()]).toEqual([[], ["title"]])
      answerWith({ "/api/pages/5": draft })
      await save({ title: "A", _status: "draft" }, asked)
      expect(ofDraft()).toEqual([])
    }
  })
})
