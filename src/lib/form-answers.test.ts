import { describe, expect, it } from "vitest"

import { AGAIN, hasChanged, ofNow } from "./form-answers"

const row = (id: string, more: object = {}) => ({ id, ...more })

describe("an answer about a form, as the form takes it in", () => {
  // Two sizes, of which the second is closed.
  const asked = {
    title: { value: "Jar" },
    place: { value: "Birbhum" },
    sizes: { value: 2, rows: [row("a"), row("b", { collapsed: true })] },
    "sizes.0.cm": { value: 11 },
    "sizes.1.cm": { value: 22 },
  }
  const sizes = { value: 2, rows: [row("a", { collapsed: true }), row("b", { collapsed: true })] }
  const state = {
    title: { value: "Jar", valid: false },
    place: { value: "Birbhum" },
    sizes,
    "sizes.0.cm": { value: 11 },
    "sizes.1.cm": { value: 22 },
    added: { rows: [row("new", { collapsed: true })], addedByServer: true },
  }
  /** What is left of it once the form holds this. */
  const left = (now?: object) => {
    const answer = ofNow({ state, lockedState: null }, asked, { ...asked, ...now })
    return Object.keys((answer as { state: object }).state)
  }

  it("says nothing of a row being closed that the form has already", () => {
    expect(ofNow({ state, lockedState: null }, asked, asked)).toEqual({
      state: { ...state, sizes: { value: 2, rows: [row("a"), row("b")] } },
      lockedState: null,
    })
  })

  it("says nothing of a field that was changed since, or of any row once one was added, moved or removed", () => {
    expect(left({ title: { value: "Jars" } })).toEqual(Object.keys(state).slice(1))
    for (const rows of [[row("a"), row("b"), row("c")], [row("b"), row("a")], [row("b")]])
      expect(left({ sizes: { value: rows.length, rows } })).toEqual(["title", "place", "added"])
  })

  it("stays as it is where there is no form in it, and where nobody knows what the form holds", () => {
    for (const other of [undefined, null, { state: null }, "words"])
      expect(ofNow(other, asked, asked)).toEqual(other)
    expect(ofNow({ state }, undefined, asked)).toEqual({ state })
    expect(ofNow({ state }, asked, undefined)).toEqual(ofNow({ state }, asked, asked))
  })
})

describe("whether a form has changed since it asked", () => {
  const before = { title: { value: "Jar" }, sizes: { value: 1, rows: [row("a")] }, file: {} }

  it.each([
    ["a letter", { ...before, title: { value: "Jars" } }],
    ["a row", { ...before, sizes: { value: 1, rows: [row("b")] } }],
  ])("says so of %s", (_, now) => {
    expect(hasChanged(before, now)).toBe(true)
  })

  it.each([
    ["a mark", { ...before, title: { value: "Jar", valid: false } }],
    [
      "a row that is opened",
      { ...before, sizes: { value: 1, rows: [row("a", { collapsed: false })] } },
    ],
    ["what has the form ask again", { ...before, [AGAIN]: { initialValue: 1 } }],
    // The form asks about its fields without the file itself.
    ["a file", { ...before, file: { value: new File(["a"], "a.jpg") } }],
  ])("says nothing of %s", (_, now) => {
    expect(hasChanged(before, now)).toBe(false)
  })
})
