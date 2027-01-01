import { expect, it } from "vitest"

import { addressIn, isMoving, nameAt } from "./folders"

it("a product has its name in the folder of products, and an address anywhere else names none", () => {
  expect(addressIn("products", "indigo-saree")).toBe("/products/indigo-saree")
  expect(nameAt("products", "/products/indigo-saree")).toBe("indigo-saree")
  for (const other of ["/products", "/products/", "/products/a/b", "/about", "/a/products/b", ""])
    expect(nameAt("products", other), other).toBeNull()
})

it("only the lists that have such a folder may move", () => {
  expect(isMoving("products")).toBe(true)
  for (const other of ["crafts", "constructor", ""]) expect(isMoving(other), other).toBe(false)
})
