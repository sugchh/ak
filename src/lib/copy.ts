/**
 * The search page's name: its h1 and its title before a search, and the label of every search
 * field.
 */
export const SEARCH_THE_STALL = "Search the stall"

/** What a search finds: the placeholder of the header's search field. */
export const SEARCH_HINT = "Search pieces, crafts or districts"

/** When someone answers, in the menu and under an error page: `hours` as Business details has them. */
export const answerHours = (hours: string) => `We answer from ${hours}.`

/** A count of pieces, on one line wherever it stands: "1 piece", "24 pieces". */
export function pieces(count: number): string {
  return `${count}\u00a0${count === 1 ? "piece" : "pieces"}`
}

const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]

/** A count as running text writes it: in words up to ten, and in figures past it. */
export const countInWords = (count: number): string => COUNTS[count - 1] ?? String(count)

/** A text with its first letter a capital. */
export const capitalise = (text: string): string =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** A clause with one full stop after it, whether it was typed with one or not. */
export const fullStop = (text: string): string => (text.endsWith(".") ? text : `${text}.`)

const AND = new Intl.ListFormat("en-IN", { type: "conjunction" })

/** "cotton", "cotton and jute", "cotton, jute and wool". */
export const listInWords = (items: readonly string[]): string => AND.format(items)
