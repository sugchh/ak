import { afterEach, expect, it } from "vitest"

import {
  draftReasonsAt,
  heardAnswer,
  heardDraftRefusal,
  heardRefusal,
  noteFields,
  reasonsAt,
  reasonsNow,
} from "./refused-fields"

// What is wrong in a form, as the store last said it of the words that the form holds now.
const PAGE = "/api/pages/5"
const form = (title: string, url: string) => ({
  title: { value: title },
  "link.url": { value: url },
})
const TITLE = { path: "title", message: "Type the title." }
const LINK = { path: "link.url", message: "It leads nowhere." }
/** What the form names over itself while it holds these. */
const named = (fields: ReturnType<typeof form>) =>
  reasonsNow(reasonsAt(PAGE), fields).map(({ path }) => path)

afterEach(() => noteFields(PAGE, undefined))

it("names each field of a refusal until the field is changed", () => {
  noteFields(PAGE, form("", "/nowhere"))
  heardRefusal(PAGE, [LINK, TITLE])
  // In the order of the form.
  expect(named(form("", "/nowhere"))).toEqual(["title", "link.url"])
  expect(named(form("Finished", "/nowhere"))).toEqual(["link.url"])
  heardRefusal(PAGE, [])
  expect(named(form("", "/nowhere"))).toEqual([])
})

it("names a field that is still wrong after a change, once the store has looked at it", () => {
  const before = form("", "/nowhere")
  noteFields(PAGE, before)
  heardRefusal(PAGE, [TITLE, LINK])
  const now = form("", "/not-here")
  noteFields(PAGE, now)
  heardAnswer(PAGE, now, {
    title: { valid: false, errorMessage: TITLE.message },
    "link.url": { valid: false, errorMessage: LINK.message },
  })
  expect(named(now)).toEqual(["title", "link.url"])
  heardAnswer(PAGE, now, { title: {}, "link.url": {} })
  expect(named(now)).toEqual([])
})

it("takes nothing from an answer about a field that was changed since the form asked", () => {
  const asked = form("", "/nowhere")
  noteFields(PAGE, form("Finished", "/nowhere"))
  heardAnswer(PAGE, asked, { title: { valid: false, errorMessage: TITLE.message }, "link.url": {} })
  expect(named(form("Finished", "/nowhere"))).toEqual([])
  expect(named(form("", "/nowhere"))).toEqual([])
})

it("keeps nothing of a form that doesn't say what it holds", () => {
  heardRefusal(PAGE, [TITLE])
  heardAnswer(PAGE, form("", ""), { title: { valid: false, errorMessage: TITLE.message } })
  expect(reasonsAt(PAGE)).toEqual([])
})

it("forgets what was wrong in a form that is closed", () => {
  noteFields(PAGE, form("", ""))
  heardRefusal(PAGE, [TITLE])
  noteFields(PAGE, undefined)
  expect(reasonsAt(PAGE)).toEqual([])
})

// A draft saves itself while somebody types on, so the refusal is about what was sent.
it("keeps why a draft was refused apart, with what the draft held", () => {
  noteFields(PAGE, form("Jar two", "/nowhere"))
  heardDraftRefusal(PAGE, [TITLE, LINK], { title: "Jar", link: { url: "/nowhere" } })
  const now = (title: string) =>
    reasonsNow(draftReasonsAt(PAGE), form(title, "/nowhere")).map(({ path }) => path)
  expect(now("Jar")).toEqual(["title", "link.url"])
  expect(now("Jar two")).toEqual(["link.url"])
  expect(reasonsAt(PAGE), "the form names what a publish needs").toEqual([])
  heardDraftRefusal(PAGE, [], {})
  expect(now("Jar")).toEqual([])
})
