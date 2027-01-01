import { IS_HEIC, LIMITS, MOST, TYPES } from "./limits"

type Chosen = Readonly<Pick<File, "name" | "size" | "type">>

/**
 * Why the store owner can't add the files that they chose, by what the browser says of each; or null. The store looks
 * at the bytes themselves once they come (rewrite.ts). This one saves the wait for a file that would be refused, and
 * Payload leaves out one of another kind without a word.
 */
export function problemWith(files: readonly Chosen[]): string | null {
  const isHeic = ({ name, type }: Chosen) =>
    /^image\/hei[cf]$/.test(type) || /\.hei[cf]$/i.test(name)
  const heic = files.find(isHeic)
  if (heic) return `${heic.name} ${IS_HEIC}`
  const other = files.find(({ type }) => !TYPES.includes(type))
  if (other) return `${other.name} is no JPEG, PNG or WebP photograph.`
  const large = files.find(({ size }) => size > LIMITS.bytes)
  if (large)
    return `${large.name} is larger than ${MOST}. Save a smaller copy of it, then add that one.`
  if (files.length > LIMITS.atATime)
    return `You chose ${files.length} photographs, and ${LIMITS.atATime} can be added at a time. Choose ${LIMITS.atATime} or fewer, then add the others.`
  return null
}
