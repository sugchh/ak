import { describe, expect, it } from "vitest"

import { AGAIN, hasChanged, withoutFolds } from "./form-answers"

// The form asked with one row open and one closed, and the answer repeats it. Its third row is new to the form.
const asked = {
  layout: { rows: [{ id: "a" }, { id: "b", collapsed: true }] },
  title: { value: "" },
}
const answer = {
  state: {
    layout: {
      rows: [
        { id: "a", collapsed: true },
        { id: "b", collapsed: true },
        { id: "new", collapsed: true },
      ],
      value: 3,
    },
    title: { valid: false },
  },
  lockedState: null,
}

it("an answer says of a row that the form has nothing of its being closed", () => {
  expect(withoutFolds(asked, answer)).toEqual({
    state: {
      layout: { rows: [{ id: "a" }, { id: "b" }, { id: "new", collapsed: true }], value: 3 },
      title: { valid: false },
    },
    lockedState: null,
  })
})

it("an answer with no form in it stays as it is", () => {
  for (const other of [undefined, null, { state: null }, "words"])
    expect(withoutFolds(asked, other)).toEqual(other)
  expect(withoutFolds(undefined, answer)).toEqual(answer)
})

describe("whether a form has changed since it asked", () => {
  const before = { title: { value: "Jar" }, sizes: { value: 1, rows: [{ id: "a" }] } }

  it.each([
    ["a letter", { ...before, title: { value: "Jars" } }],
    [
      "a row",
      { ...before, sizes: { value: 1, rows: [{ id: "b" }] }, "sizes.0.id": { value: "b" } },
    ],
  ])("says so of %s", (_, now) => {
    expect(hasChanged(before, now)).toBe(true)
  })

  it.each([
    ["a mark", { ...before, title: { value: "Jar", valid: false } }],
    ["what has the form ask again", { ...before, [AGAIN]: { initialValue: 1 } }],
    // The form asks about its fields without the file itself.
    ["a file", { ...before, file: { value: new File(["a"], "a.jpg") } }],
  ])("says nothing of %s", (_, now) => {
    expect(hasChanged({ ...before, file: {} }, now)).toBe(false)
  })
})
