import { expect, it } from "vitest"

import { problemWith } from "./before-sending"

// CAT-36, as the admin panel says it before anything is sent. Payload's API holds the same by itself
// (tests/int/photographs.int.spec.ts).

const MB = 1024 * 1024
const file = (name: string, { size = MB, type = "image/jpeg" } = {}) => ({ name, size, type })
const many = (count: number) => Array.from({ length: count }, (_, at) => file(`${at}.jpg`))

it("twelve photographs of up to 10 MB may be added at a time", () => {
  expect(problemWith(many(12))).toBeNull()
  expect(problemWith([file("largest.webp", { size: 10 * MB, type: "image/webp" })])).toBeNull()
  expect(problemWith(many(13))).toBe(
    "You chose 13 photographs, and 12 can be added at a time. Choose 12 or fewer, then add the others."
  )
})

it("one that is too large is named, and so is one that is no JPEG, PNG or WebP", () => {
  const large = file("IMG_2041.jpg", { size: 10 * MB + 1 })
  expect(problemWith([...many(2), large])).toBe(
    "IMG_2041.jpg is larger than 10 MB. Save a smaller copy of it, then add that one."
  )
  const heic = file("IMG_2042.HEIC", { type: "image/heic" })
  expect(problemWith([...many(2), heic])).toMatch(/^IMG_2042\.HEIC is a HEIC, .*Most Compatible/)
  // Some browsers know no type for it.
  expect(problemWith([file("IMG_2043.heic", { type: "" })])).toMatch(/Most Compatible/)
  expect(problemWith([file("notes.pdf", { type: "application/pdf" })])).toBe(
    "notes.pdf is no JPEG, PNG or WebP photograph."
  )
})
