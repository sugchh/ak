import { PagePhotograph } from "@/components/information/page-photograph"
import { GalleryTrack } from "@/components/product/gallery-track"
import { mainOf } from "@/lib/photographs/main"
import { shownPhotographs } from "@/lib/product"
import type { Product } from "@/payload-types"

type Shows = NonNullable<NonNullable<Product["photographs"]>[number]["shows"]>

/** What each photograph is called, beside its place, but for the main one: "The reverse. Photo 2 of 3". */
const NAMES: Readonly<Record<Shows, string>> = {
  full: "The piece in full.",
  detail: "Up close.",
  scale: "For scale.",
  reverse: "The reverse.",
  label: "The label.",
  context: "In its setting.",
}
const MAIN = "The main photo."

// How wide a photograph can be: six of the page's twelve columns from 1,024 px, less the thumbnails' column, and a
// phone's whole column inside its margins.
const SIZES =
  "(min-width: 90rem) 558px, (min-width: 64rem) calc(50vw - 138px), (min-width: 40rem) 32rem, calc(100vw - 2.5rem)"

/**
 * A product's photographs in the store owner's order, each cropped to 4 by 5 in the same place, whatever their number.
 * The first is fetched before anything else on the page. One without its words is left out (CAT-9), and a product
 * without any, which only the admin panel's preview shows, has its khadi well.
 */
export function Gallery({ product }: Readonly<{ product: Product }>) {
  const shown = shownPhotographs(product)
  if (shown.length === 0) return <div className="aspect-piece rounded-md bg-khadi lg:rounded-lg" />
  const main = mainOf(shown)
  return (
    <GalleryTrack
      names={shown.map((each) => (each === main ? MAIN : NAMES[each.shows ?? "full"]))}
      slides={shown.map(({ id, image }, index) => (
        <PagePhotograph
          key={id}
          media={image}
          sizes={SIZES}
          fetch={index === 0 ? "first" : "lazy"}
          className="size-full rounded-md bg-khadi object-cover hairline sm:max-lg:rounded-thumb lg:rounded-lg"
        />
      ))}
      thumbnails={shown.map(({ id, image }, index) => (
        <PagePhotograph
          key={id}
          media={image}
          // The first one's is the file that the page has already, so that it is downloaded once (PRD-26).
          sizes={index === 0 ? SIZES : "64px"}
          // Its button says what it shows.
          isNamed={false}
          className="block h-20 w-16 rounded-thumb bg-khadi object-cover hairline"
        />
      ))}
    />
  )
}
