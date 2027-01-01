import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it } from "vitest"

import type { Media, Product } from "@/payload-types"

import { Gallery } from "./gallery"

// A product's photographs as the page draws them. tests/e2e/pages/product.e2e.spec.ts has them in a browser.

const photograph = (id: number, more: Partial<Media> = {}): Media => ({
  id,
  alt: `Photograph ${id}`,
  url: `/api/media/file/${id}.webp`,
  width: 1200,
  height: 400,
  updatedAt: "2027-01-01T00:00:00.000Z",
  createdAt: "2027-01-01T00:00:00.000Z",
  ...more,
})
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
async function draw(photographs: Product["photographs"]) {
  const page = document.createElement("div")
  await act(async () => createRoot(page).render(<Gallery product={{ photographs } as Product} />))
  const row = page.querySelector("section")!
  return {
    photographs: [...row.querySelectorAll("img")],
    thumbnails: [...page.querySelectorAll("button img")],
    names: [
      ...new Set([...page.querySelectorAll("button:has(img)")].map((each) => each.ariaLabel)),
    ],
  }
}

// CAT-25
it("the photographs stand in the store owner's order, and the one marked as the main has its name", async () => {
  const first = await draw([{ image: photograph(1) }, { image: photograph(2), shows: "reverse" }])
  expect(first.photographs.map(({ alt }) => alt)).toEqual(["Photograph 1", "Photograph 2"])
  expect(first.names).toEqual(["The main photo. Photo 1 of 2", "The reverse. Photo 2 of 2"])
  const marked = await draw([
    { image: photograph(3), shows: "detail" },
    { image: photograph(4), main: true },
  ])
  expect(marked.photographs.map(({ alt }) => alt)).toEqual(["Photograph 3", "Photograph 4"])
  expect(marked.names).toEqual(["Up close. Photo 1 of 2", "The main photo. Photo 2 of 2"])
})

// CAT-56: each stands in a box of 4 by 5, which the browser fills.
it("a photograph is cut round its marked point, large and as a thumbnail, and round its middle without one", async () => {
  const { photographs, thumbnails } = await draw([
    // Three times as wide as it is high, so 4 fifteenths of its width show: from 46.7% to 73.3% of it, of the 73.3%
    // that the cut can move.
    { image: photograph(1, { focalX: 60, focalY: 20 }) },
    // As near to the edge as a cut can go.
    { image: photograph(2, { focalX: 97, focalY: 50 }) },
    // Three times as high as it is wide.
    { image: photograph(3, { width: 400, height: 1200, focalX: 10, focalY: 5 }) },
    { image: photograph(4, { focalX: 50, focalY: 50 }) },
    { image: photograph(5) },
  ])
  const at = (image: Element) => (image as HTMLImageElement).style.objectPosition
  const positions = ["63.6% 50%", "100% 50%", "50% 0%", "", ""]
  expect(photographs.map(at)).toEqual(positions)
  // The same photographs stand in the row of thumbnails on a tablet, and in the column of them on a laptop.
  expect(thumbnails.map(at)).toEqual([...positions, ...positions])
})
