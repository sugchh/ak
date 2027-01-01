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
