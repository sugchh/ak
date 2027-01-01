// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { expect, it } from "vitest"

import { OWN_LINKS, OWN_PAGES, WRITTEN_PAGES } from "./own-pages"
import { isPaying } from "./paying"

// A link of the frame shows only when its page exists. So the lists of the pages have to hold the files of
// src/app, and no other.
const APP = path.resolve(import.meta.dirname, "../app")

/** The folder of each page file, and its address. */
const pageFiles = () =>
  readdirSync(APP, { recursive: true, encoding: "utf8" })
    .filter((file) => path.basename(file) === "page.tsx")
    .map((file) => {
      const inside = path.dirname(file)
      const parts = inside.split(path.sep)
      // The admin panel's own page answers /admin and everything under it.
      const named = parts.filter((part) => !/^(\.|\(.+\)|\[\[\.\.\..+\]\])$/.test(part))
      return { folder: inside, address: `/${named.join("/")}` }
    })

/** The address of each page file, but for those that take any name, such as /products/[slug]. */
const written = () =>
  pageFiles()
    .map(({ address }) => address)
    .filter((address) => !address.includes("["))

it("the pages that the code draws are those with a page file", () => {
  expect([...OWN_PAGES, ...WRITTEN_PAGES].sort()).toEqual(written().sort())
})

// The frame places these links by itself, and hides each while its page is missing. So a wrong letter in one
// would hide it for good, and nothing would say so.
it("each link that the frame places by itself leads to a page, or to one that a later step builds", () => {
  const LATER = {
    "/search": "step 4",
    "/help": "step 7",
    "/login": "step 8",
    "/account": "step 8",
    "/bag": "step 10",
  }
  const missing = OWN_LINKS.filter((link) => !written().includes(link))
  expect(missing.sort()).toEqual(Object.keys(LATER).sort())
})

// Two ways to say the same: a page's own error page, which stands beside it or over its folder, and the one
// for a page that couldn't load at all, which goes by the address (lib/paying.ts).
it("the address of a page follows a payment when its error page asks about one, and no other does", () => {
  const asksItself = (folder: string): boolean => {
    const file = path.join(APP, folder, "error.tsx")
    if (existsSync(file)) return readFileSync(file, "utf8").includes("WERE_YOU_PAYING")
    return folder !== "." && asksItself(path.dirname(folder))
  }
  // The checkout's step brings the first such page (FRM-14).
  expect(isPaying("/checkout")).toBe(true)
  for (const { folder, address } of pageFiles()) {
    expect(isPaying(address.replace(/\[.+?\]/g, "12")), address).toBe(asksItself(folder))
  }
})
