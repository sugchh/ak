import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"

import { RupeesCell } from "./rupees-cell"

type Props = Parameters<typeof RupeesCell>[0]
const shown = (cellData: unknown, rowData: object = {}) =>
  renderToStaticMarkup(<RupeesCell {...({ cellData, rowData } as Props)} />)

// CAT-4: an amount in one of the admin panel's lists.
it("writes an amount as a shopper reads it, and a dash for none", () => {
  expect(shown(149900)).toBe("₹1,499")
  expect(shown(12500000)).toBe("₹1,25,000")
  expect(shown(0)).toBe("₹0")
  expect(shown(null)).toBe("–")
  // A draft may hold an amount that the store would refuse.
  expect(shown(149999.9)).toBe("–")
})

// CAT-5: the price that a shopper pays is then the option's, whatever the product still holds.
it("says where the price of a product with options is", () => {
  expect(shown(149900, { enableVariants: true })).toBe("In its options")
  expect(shown(null, { enableVariants: true })).toBe("In its options")
  expect(shown(149900, { enableVariants: false })).toBe("₹1,499")
})
