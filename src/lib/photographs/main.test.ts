import { expect, it } from "vitest"

import { mainOf } from "./main"

// CAT-25
it("the main photograph of a product is the one that is marked, or else the first", () => {
  const [front, back, detail] = [
    { id: "front", main: null },
    { id: "back", main: false },
    { id: "detail", main: null },
  ] as const
  expect(mainOf([front, back, detail])).toBe(front)
  const marked = { ...detail, main: true }
  expect(mainOf([front, back, marked])).toBe(marked)
  const none: (typeof marked)[] = []
  expect(mainOf(none)).toBeUndefined()
})
