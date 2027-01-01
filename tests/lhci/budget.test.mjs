import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { test } from "node:test"

import { STAYS_HERE } from "../stack/settings.mjs"
import {
  lcpFromSlowedLoad,
  limitsOf,
  PAGES,
  pagesOfPart,
  ROWS,
  slowdownFor,
  slowedUrlOf,
  STOREFRONT_URL,
  urlOf,
} from "./budgets.mjs"

// How the speed budget slows each page, what each of Lighthouse CI's two passes loads and reads, and
// the parts that GitHub runs it in. From the old store's tests/lhci/budget.test.mjs.
const require = createRequire(import.meta.url)
const HOME = `${STOREFRONT_URL}/`
const SHOP = `${STOREFRONT_URL}/shop`
const PRODUCT = `${STOREFRONT_URL}/products/sky-blue-floral-diary`
const LOGIN = `${STOREFRONT_URL}/login`

// The store has few pages yet, and its rows load by their kind. So these rows load here as if their pages were
// built: one with a photograph, one that streams, and the product's, which has limits of its own. Once a page is
// built, its row is among PAGES already.
const BUILT = [...PAGES]
for (const { waits, ...row } of ROWS)
  if (waits && [HOME, SHOP, PRODUCT, LOGIN].includes(urlOf(row))) PAGES.push(row)

test("a runner faster than the laptop gets the laptop's 4x, not more", () => {
  assert.equal(slowdownFor(4437), 4)
})

test("a slower runner gets less than 4x, to a tenth", () => {
  assert.equal(slowdownFor(2109.5), 2.8)
})

test("no runner gets less than 1x", () => {
  assert.equal(slowdownFor(500), 1)
})

test("a row waits for its page while a step has still to bring it, and says which", () => {
  for (const { path, step, waits } of ROWS) assert.equal(Boolean(waits), step !== undefined, path)
  assert.ok(BUILT.every(({ waits }) => !waits))
})

test("a page is held to its row, and to what every page shares", () => {
  const own = { path: "/shop", script: 155, transfer: 800, photo: true }
  const shared = { lcp: 2000, tbt: 200, cls: 0.05, fonts: 84, image: 120, others: 0 }
  assert.deepEqual(limitsOf(own), { ...shared, ...own })
  assert.equal(limitsOf({ ...own, lcp: 1800 }).lcp, 1800)
})

/** lighthouserc.cjs as Lighthouse CI reads it in the pass of one throttling method. */
function configFor(throttling, part) {
  process.env.LHCI_CPU_SLOWDOWN = "4"
  process.env.LHCI_THROTTLING = throttling
  if (part) process.env.LHCI_PART = part
  else delete process.env.LHCI_PART
  const file = require.resolve("./lighthouserc.cjs")
  delete require.cache[file]
  return require(file).ci
}

test("every page loads on Lighthouse's estimate", () => {
  assert.deepEqual(configFor("simulate").collect.url, PAGES.map(urlOf))
})

test("a page whose largest paint is a photograph, or streams in, loads again with Chrome slowed", () => {
  const { url } = configFor("devtools").collect
  assert.deepEqual(url, PAGES.filter(lcpFromSlowedLoad).map(slowedUrlOf))
  assert.ok(url.includes(`${HOME}#slowed`))
  assert.ok(url.includes(`${PRODUCT}#slowed`))
})

// tests/e2e/pages/checks.e2e.spec.ts proves that the switch does what it says.
test("Chrome finds no other host than this machine (DEV-13)", () => {
  for (const throttling of ["simulate", "devtools"]) {
    const { args } = configFor(throttling).collect.puppeteerLaunchOptions
    assert.ok(args.includes(STAYS_HERE), throttling)
  }
})

const linesOf = (audit, url) =>
  configFor("simulate")
    .assert.assertMatrix.filter(
      (entry) => audit in entry.assertions && new RegExp(entry.matchingUrlPattern).test(url)
    )
    .map((entry) => entry.assertions[audit])

test("a photograph's page takes its LCP from the slowed load, and its TBT from the estimate", () => {
  // Two lines each: a warning past the row, and a failure past the row and a quarter.
  assert.equal(linesOf("largest-contentful-paint", SHOP).length, 0)
  assert.equal(linesOf("largest-contentful-paint", `${SHOP}#slowed`).length, 2)
  assert.equal(linesOf("total-blocking-time", SHOP).length, 2)
  assert.equal(linesOf("total-blocking-time", `${SHOP}#slowed`).length, 0)
})

// Chrome shares the runner's two CPUs with the store, which only ever adds blocking time to a load.
test("blocking time is read from the best of three loads, and LCP from their median", () => {
  const methods = (audit, url) => [
    ...new Set(linesOf(audit, url).map(([, { aggregationMethod }]) => aggregationMethod)),
  ]
  assert.deepEqual(methods("total-blocking-time", SHOP), ["optimistic"])
  assert.deepEqual(methods("largest-contentful-paint", `${SHOP}#slowed`), ["median"])
  assert.deepEqual(methods("cumulative-layout-shift", SHOP), ["median"])
})

// React shows what streams in 300 ms after the first paint, and by then the scripts have run.
test("a page that streams takes its LCP from the slowed load, and its TBT from the estimate", () => {
  assert.equal(linesOf("largest-contentful-paint", LOGIN).length, 0)
  assert.equal(linesOf("largest-contentful-paint", `${LOGIN}#slowed`).length, 2)
  assert.equal(linesOf("total-blocking-time", LOGIN).length, 2)
  assert.equal(linesOf("total-blocking-time", `${LOGIN}#slowed`).length, 0)
})

test("the product's blocking time still warns past 200 ms and fails past 250 ms", () => {
  assert.deepEqual(
    linesOf("total-blocking-time", PRODUCT).map(([level, { maxNumericValue }]) => [
      level,
      maxNumericValue,
    ]),
    [
      ["warn", 200],
      ["error", 250],
    ]
  )
})

test("a paint warns past its limit and fails past the limit and a quarter", () => {
  const lines = linesOf("largest-contentful-paint", `${PRODUCT}#slowed`)
  const { lcp } = limitsOf(PAGES.find((page) => urlOf(page) === PRODUCT))
  assert.deepEqual(
    lines.map(([level, { maxNumericValue }]) => [level, maxNumericValue]),
    [
      ["warn", lcp],
      ["error", lcp * 1.25],
    ]
  )
})

// GitHub runs the speed budget as the parts its workflow lists, a job each.
const workflow = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8")
const PARTS = (workflow.match(/^ {8}part: \[(.+)\]$/m)?.[1] ?? "")
  .split(", ")
  .map((part) => part.replaceAll('"', ""))
const parts = PARTS.map((part) => pagesOfPart(BUILT, part))

test("the workflow's parts load every row once, each in the budget's order", () => {
  assert.notDeepEqual(PARTS, [""])
  const inOrder = (pages) => BUILT.filter((page) => pages.includes(page))
  assert.deepEqual(inOrder(parts.flat()), BUILT)
  assert.equal(parts.flat().length, BUILT.length)
  for (const part of parts) assert.deepEqual(part, inOrder(part))
})

// The second pass loads the part's rows with a photograph or a stream, and Lighthouse CI stops on a
// pass with no address.
test("every part has a row to load with Chrome slowed", () => {
  for (const [i, part] of parts.entries()) assert.ok(part.some(lcpFromSlowedLoad), PARTS[i])
})

test("a part's passes load its own rows, and its assertions name no other row", () => {
  const part = pagesOfPart(PAGES, "2/4")
  assert.deepEqual(configFor("simulate", "2/4").collect.url, part.map(urlOf))
  assert.deepEqual(
    configFor("devtools", "2/4").collect.url,
    part.filter(lcpFromSlowedLoad).map(slowedUrlOf)
  )
  const others = PAGES.filter((page) => !part.includes(page)).map(urlOf)
  for (const { matchingUrlPattern } of configFor("simulate", "2/4").assert.assertMatrix) {
    assert.ok(!others.some((url) => new RegExp(matchingUrlPattern).test(url)), matchingUrlPattern)
  }
})

test("with no part named every row loads, and a part that isn't one of n is refused", () => {
  assert.equal(pagesOfPart(PAGES, undefined), PAGES)
  for (const named of ["0/4", "5/4", "2", "two", "1/0"]) {
    assert.throws(() => pagesOfPart(PAGES, named), /LHCI_PART is/, named)
  }
})
