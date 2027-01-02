import { expect, type Page } from "@playwright/test"

import { faultsOf, storeFaultsOf } from "./checks"

type Row = {
  path: string
  /** Who opens it: a visitor, unless it is a page of a shopper's own. */
  as?: "shopper"
}

/** Every page that a shopper can open. tests/lhci/budgets.mjs says which step of docs/spec builds each next one. */
export const PAGES: Row[] = [{ path: "/about" }, { path: "/products/sky-blue-floral-diary" }]

/** Holds an open page to every automatic check. The store's own rules come last, since they enlarge its text. */
export async function expectNoFault(page: Page) {
  expect([...(await faultsOf(page)), ...(await storeFaultsOf(page))]).toEqual([])
}
