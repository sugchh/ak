// The name that a product has in its address, such as indigo-kantha-saree. From the old store.

const SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const LONGEST = 100

/**
 * The same letters without their accents: "papier-mâché" becomes "papier-mache". Only the accents of Latin, Greek and
 * Cyrillic letters go. A Bengali word writes its vowels as marks too, and is another word without them.
 */
const withoutAccents = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")

/** Why no page can open at this name, or null. It offers another where that differs by its accents alone. */
export function addressProblem(name: string | null | undefined): string | null {
  if (!name?.trim()) return "missing"
  if (name.length > LONGEST) return `longer than ${LONGEST} characters`
  if (SHAPE.test(name)) return null
  const plain = withoutAccents(name)
  const offer = SHAPE.test(plain) ? `. Type ${plain}.` : ""
  return `“${name}” holds more than small letters a to z, digits and single hyphens${offer}`
}

/** A few words as they stand in an address: "The weaver’s bag" becomes "the-weavers-bag". */
export const spelt = (words: string) =>
  withoutAccents(words)
    .toLowerCase()
    .replace(/['‘’ʼ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

/** Whether an address can spell every letter of it. It can't for Bengali or Devanagari. */
const isSpelt = (words: string) => !/\p{L}/u.test(withoutAccents(words).replace(/[a-z]/gi, ""))

/** As much of an address as leaves room for what follows it, and no half of a word. */
function upTo(longest: number, address: string): string {
  if (address.length <= longest) return address
  const cut = address.slice(0, longest + 1)
  return cut.slice(0, Math.max(cut.lastIndexOf("-"), 0)) || address.slice(0, longest)
}

const UNNAMED = "piece"

type About = Readonly<{
  title: string
  /** The names of its craft and its item type. */
  craft: string | null
  itemType: string | null
  sku: string | null
}>

/**
 * The addresses that a product could have, the best first (CAT-24): its title, and then with its craft, its item type
 * and the number of its SKU, each that the title doesn't say, one more at a time. They end in a count once those are
 * used up. A title that no address can spell gives a piece of the store until more is known of it.
 */
export function* addressesFor({ title, craft, itemType, sku }: About): Generator<string> {
  if (!/[\p{L}\p{N}]/u.test(title)) return
  const names = [craft ?? "", itemType ?? ""].map(spelt).filter(Boolean)
  const name = spelt(title) || (names.length > 0 ? "" : UNNAMED)
  const ends = [""]
  const add = (word: string | undefined) => {
    const last = ends.at(-1) ?? ""
    if (word && !`-${name}${last}-`.includes(`-${word}-`)) ends.push(`${last}-${word}`)
  }
  names.forEach(add)
  // A title that the address spells in part, or not at all, says too little without its craft and its item type.
  const least = isSpelt(title) ? 0 : ends.length - 1
  add(sku?.slice(-3))
  const join = (end: string) => `${upTo(LONGEST - end.length, name)}${end}`.replace(/^-/, "")
  yield* ends.slice(least).map(join)
  for (let count = 2; ; count += 1) yield join(`${ends.at(-1)}-${count}`)
}
