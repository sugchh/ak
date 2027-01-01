import { expect, it } from "vitest"

import { isChanges, isCounted, isSaved, isStep, refusalIn } from "./panel-checks"

// What comes from outside is looked at before a part of the admin panel believes it (CODING_STANDARDS.md, "A type says
// what is true"). An answer that changed shows as none then, and not as a wrong value somewhere else.

const at = "2027-01-01T10:00:00.000Z"

it("who last changed each field, and when", () => {
  expect(isChanges({})).toBe(true)
  expect(isChanges({ priceInINR: { by: "Asha", at } })).toBe(true)
  for (const wrong of [
    null,
    [],
    "changes",
    { priceInINR: null },
    { priceInINR: { by: "Asha" } },
    { priceInINR: { by: 7, at } },
    { priceInINR: { by: "Asha", at: "yesterday" } },
  ])
    expect(isChanges(wrong), JSON.stringify(wrong)).toBe(false)
})

it("the count that the list of products saved, and when", () => {
  expect(isCounted({ count: 0, updatedAt: at })).toBe(true)
  for (const wrong of [null, {}, { count: 3 }, { updatedAt: at }, { count: "3", updatedAt: at }])
    expect(isCounted(wrong), JSON.stringify(wrong)).toBe(false)
})

it("where the browser stands in the tab's history", () => {
  expect(isStep({ index: 2, url: "https://example.test/" })).toBe(true)
  expect(isStep({ index: 0, url: null })).toBe(true)
  for (const wrong of [null, { index: 2 }, { index: "2", url: null }, { index: 2, url: 7 }])
    expect(isStep(wrong), JSON.stringify(wrong)).toBe(false)
})

it("a product or an option that was saved, with what Payload says of it", () => {
  const message = "Updated successfully."
  for (const doc of [{ id: 7 }, { id: 7, product: 3 }, { id: 7, product: { id: 3 } }])
    expect(isSaved({ doc, message })).toBe(true)
  for (const wrong of [
    null,
    { doc: { id: 7 } },
    { doc: { id: "7" }, message },
    { doc: null, message },
    { doc: { id: 7, product: "3" }, message },
    { doc: { id: 7, product: {} }, message },
  ])
    expect(isSaved(wrong), JSON.stringify(wrong)).toBe(false)
})

it("the first thing that a refusal says", () => {
  const two = { errors: [{ message: "Too late." }, { message: "And more." }] }
  expect(refusalIn(two)).toBe("Too late.")
  for (const none of [null, {}, { errors: [] }, { errors: "no" }, { errors: [{ message: 7 }] }])
    expect(refusalIn(none), JSON.stringify(none)).toBeUndefined()
})
