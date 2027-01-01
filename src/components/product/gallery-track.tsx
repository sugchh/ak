"use client"

import type { ReactNode } from "react"

import { PHOTOS } from "@/lib/product-words"
import { photoName } from "@/lib/slide-track"
import { useSlideTrack } from "@/lib/use-slide-track"

/** A cotton sheet round the photographs, from 640 to 1,023 px (PieceTablet). */
const SHEET = "sm:max-lg:rounded-lg sm:max-lg:bg-cotton sm:max-lg:p-3 sm:max-lg:shadow-rest"
// The dots and the thumbnails mark the place, so the scrollbar hides, unless the script is off.
const ROW =
  "flex w-full touch-manipulation snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-md [scrollbar-width:none] motion-safe:scroll-smooth sm:max-lg:mx-auto sm:max-lg:max-w-[calc(min(60svh,40rem)*4/5)] sm:max-lg:rounded-thumb lg:rounded-lg noscript:[scrollbar-width:auto]"

/**
 * The gallery's island, over the row of a product's photographs: dots under it on a phone, a row of thumbnails under it
 * from 640 px, and a column of them at its left from 1,024 px. The browser scrolls and snaps the row under a swipe or
 * the arrow keys, with or without this script. The photographs come drawn from the server, so the island holds no
 * image code. Ticket #16 brings the captions and the full-screen photograph.
 */
export function GalleryTrack({
  names,
  slides,
  thumbnails,
}: Readonly<{
  /** What each photograph shows: "The reverse." */
  names: readonly string[]
  slides: readonly ReactNode[]
  thumbnails: readonly ReactNode[]
}>) {
  const count = slides.length
  const { track, show, row } = useSlideTrack(count)
  const isShown = (index: number) => index === track.shown

  /** A button for each photograph, the one shown inside a kajal ring. */
  const thumbnailButtons = (place: string) => (
    <div className={`${place} noscript:hidden`}>
      {thumbnails.map((thumbnail, index) => (
        <button
          key={index}
          type="button"
          aria-label={`${names[index] ?? ""} ${photoName(index, count)}`}
          aria-current={isShown(index) ? "true" : undefined}
          onClick={() => show(index)}
          className={`shrink-0 touch-manipulation rounded-md border-2 p-0.75 ${isShown(index) ? "border-kajal" : "border-transparent"}`}
        >
          {thumbnail}
        </button>
      ))}
    </div>
  )

  return (
    <div className="lg:flex lg:items-start lg:gap-3">
      {/* Before the row, in the tab order as on the screen. */}
      {thumbnailButtons("hidden lg:flex lg:flex-col lg:gap-3")}
      <div className="min-w-0 flex-1">
        <div className={SHEET}>
          <section
            {...row}
            aria-roledescription="carousel"
            aria-label={PHOTOS}
            // The row takes the focus, so the arrow keys can scroll it.
            tabIndex={0}
            className={ROW}
          >
            {slides.map((slide, index) => (
              <div
                key={index}
                role="group"
                aria-roledescription="slide"
                aria-label={`${index + 1} of ${count}`}
                className="aspect-piece w-full shrink-0 snap-center"
              >
                {slide}
              </div>
            ))}
          </section>
        </div>
        {count > 1 && (
          <>
            {/* They show the place, and a swipe changes it. */}
            <div
              aria-hidden="true"
              className="mt-3 flex h-6 items-center justify-center gap-4.5 sm:hidden noscript:hidden"
            >
              {slides.map((_, index) => (
                <span
                  key={index}
                  className={`h-1.5 rounded-pill ${isShown(index) ? "w-5 bg-kajal" : "w-1.5 bg-sutli"}`}
                />
              ))}
            </div>
            {thumbnailButtons("mt-3 hidden flex-wrap justify-center gap-3 sm:flex lg:hidden")}
          </>
        )}
      </div>
      <p role="status" className="sr-only">
        {track.rested === null ? "" : photoName(track.rested, count)}
      </p>
    </div>
  )
}
