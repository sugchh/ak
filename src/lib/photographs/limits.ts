// What the store takes of a photograph, for the admin panel in the browser and for the store behind it alike.

/** The kinds of picture that it takes, each with the ending that its files have. */
export const KINDS = {
  jpeg: { type: "image/jpeg", ending: "jpg" },
  png: { type: "image/png", ending: "png" },
  webp: { type: "image/webp", ending: "webp" },
} as const
export type Kind = keyof typeof KINDS
export const TYPES: string[] = Object.values(KINDS).map(({ type }) => type)

const MB = 1024 * 1024

/** How much of it (CAT-36). */
export const LIMITS = {
  bytes: 10 * MB,
  /** How many may be on their way at a time. */
  atATime: 12,
  /** How long a side may be, and how many pixels there may be in all. */
  side: 8_000,
  pixels: 40_000_000,
  /** How long it may take to open one (CAT-57). */
  seconds: 15,
} as const

/** What to do with an iPhone's own kind of file, after what names it. */
export const IS_HEIC =
  "is a HEIC, which browsers can’t show. On the iPhone, set Settings, Camera, Formats to Most Compatible, or share the photograph as a JPEG."

/** What the store owner reads when a photograph is refused. */
export const WORDS = {
  tooLarge: "A photograph can be 10 MB at most. Save a smaller copy of it, then add that one.",
  tooMany: "You can add 12 photographs at a time. Add the others once these are there.",
  empty: "This file is empty. Choose the photograph again.",
  heic: "This photograph is a HEIC, which browsers can’t show. On the iPhone, set Settings, Camera, Formats to Most Compatible, or share the photograph as a JPEG.",
  otherKind: "This file is no JPEG, PNG or WebP photograph, whatever its name says.",
  unreadable:
    "This photograph can’t be opened: its file is damaged. Save it again, then add that one.",
  tooSlow:
    "This photograph took longer than 15 seconds to open, so it wasn’t added. Save it again as an ordinary JPEG, then add that one.",
  tooWide: (width: number, height: number) =>
    `This photograph is ${inDigits(width)} by ${inDigits(height)} pixels. It can be ${inDigits(LIMITS.side)} on a side at most, and ${LIMITS.pixels / 1_000_000} megapixels in all. Save a smaller copy of it, then add that one.`,
} as const

const inDigits = (count: number) => count.toLocaleString("en-IN")
