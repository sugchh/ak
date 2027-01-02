import { getImageProps } from "next/image"

import { curly } from "@/lib/curly"
import { photographAddress } from "@/lib/photograph-address"
import type { Media } from "@/payload-types"

/** A photograph with a size, which a file that is no picture, such as a film, has none of. */
export type Photograph = Media & { url: string; width: number; height: number }

/** Whether there is a photograph to draw: one that is gone is a bare number. */
export const isPhotograph = (media: Media | number | null | undefined): media is Photograph =>
  typeof media === "object" && Boolean(media?.url && media.width && media.height)

/** When the browser asks for a photograph: before the others, as the page loads, or as it comes near. */
export type PhotographFetch = "first" | "eager" | "lazy"

/**
 * Where a page cuts a photograph that its box is too narrow or too low for: round the point that the store owner marked,
 * as the small copy is cut (CAT-56), or nothing for the middle. CSS would put that point as near to the box's edge as it
 * stands to the photograph's own.
 */
function cutAt({ focalX, focalY, width, height }: Photograph, shape: number) {
  const [x, y] = [focalX ?? 50, focalY ?? 50]
  if (x === 50 && y === 50) return undefined
  /** How far along the way from its first part to its last, by how much of it shows. */
  const along = (point: number, shown: number) => {
    if (shown >= 1) return "50%"
    const start = Math.min(Math.max(point / 100 - shown / 2, 0), 1 - shown)
    return `${Math.round((start / (1 - shown)) * 1000) / 10}%`
  }
  const own = width / height
  return `${along(x, shape / own)} ${along(y, own / shape)}`
}

/** Every box on the store's pages that cuts a photograph is an upright 4 by 5. */
const UPRIGHT = 4 / 5

/** A photograph's looks on a page: whole and in its own shape, in a khadi well. */
const WHOLE = "h-auto w-full rounded-md bg-khadi hairline"

/**
 * A photograph that the store owner put on a page. It is written on the server as a plain img:
 * getImageProps works out what Next.js's own part would put on it, and a photograph hands the browser no
 * script.
 */
export function PagePhotograph({
  media,
  sizes,
  fetch = "lazy",
  className = WHOLE,
  isNamed = true,
}: Readonly<{
  media: Media | number
  sizes: string
  fetch?: PhotographFetch
  className?: string
  /** Whether a screen reader says what it shows. Nothing is said of one that stands in a named button. */
  isNamed?: boolean
}>) {
  if (!isPhotograph(media)) return null
  const alt = isNamed ? curly(media.alt) : ""
  const { props } = getImageProps({
    src: photographAddress(media),
    alt,
    width: media.width,
    height: media.height,
    sizes,
    quality: 75,
    loading: fetch === "lazy" ? "lazy" : "eager",
    fetchPriority: fetch === "first" ? "high" : undefined,
  })
  // Next.js makes the words of an image see-through, and they are all that shows of one that doesn't load (PRD-23).
  const style = { ...props.style, color: undefined, objectPosition: cutAt(media, UPRIGHT) }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- getImageProps wrote this img's attributes
    <img {...props} style={style} alt={alt} className={className} />
  )
}
