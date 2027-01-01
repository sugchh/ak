/** The kinds of picture that the store takes, each with the ending that its files have. */
export const KINDS = {
  jpeg: { type: "image/jpeg", ending: "jpg" },
  png: { type: "image/png", ending: "png" },
  webp: { type: "image/webp", ending: "webp" },
} as const
export type Kind = keyof typeof KINDS

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
/** What an iPhone's HEIC calls itself. An AVIF is built the same way, under other names. */
const HEIC = /^(hei[cxms]|hev[cxms])$/
const AVIF = /^avi[fs]$/

/** The names that a file in the family of HEIC, AVIF and MP4 gives itself in its first box, or none. */
function brandsOf(bytes: Buffer): string[] {
  if (bytes.length < 12 || bytes.toString("latin1", 4, 8) !== "ftyp") return []
  const end = Math.min(bytes.readUInt32BE(0), bytes.length)
  const brands = [bytes.toString("latin1", 8, 12)]
  for (let at = 16; at + 4 <= end; at += 4) brands.push(bytes.toString("latin1", at, at + 4))
  return brands
}

/**
 * What a file is, read from its first bytes and never from its name or the type that a browser says (CAT-36). Nothing
 * opens a HEIC here: it is only known for what it is, so that the form can say what to do with it.
 */
export function kindOf(bytes: Buffer): Kind | "heic" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "jpeg"
  if (bytes.subarray(0, 8).equals(PNG)) return "png"
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP")
    return "webp"
  const brands = brandsOf(bytes)
  return !brands.some((brand) => AVIF.test(brand)) && brands.some((brand) => HEIC.test(brand))
    ? "heic"
    : null
}
