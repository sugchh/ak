import { expect, it } from "vitest"

import { withoutFolds } from "./form-answers"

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
