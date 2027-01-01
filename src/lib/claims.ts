// The words that claim something of a product: how it was made, what it is made of, or what somebody certified. Each
// needs its fact, so one that no fact of the product backs hides the product (CAT-7). From the old store's file of the
// same name. What a material or a making method backs is ticked on its own form.
//
// Words are matched whole, in any case, against a fixed list of forms for each claim, never by how they begin: "gift",
// "Giridih" and "rarely" pass. Spaces or hyphens may join a form's words ("hand made" finds "Hand-made") and no other
// mark does, so words either side of a full stop or a comma are never one claim. The longest form wins.

/** The claims that a material can back, each by the name that its form gives it. */
export const MATERIAL_CLAIMS = {
  silk: "Silk",
  tussar_silk: "Tussar silk",
  mulberry_silk: "Mulberry silk",
  cotton: "Cotton",
  wool: "Wool",
  jute: "Jute",
  brass: "Brass",
  bell_metal: "Bell metal",
  copper: "Copper",
  sabai_grass: "Sabai grass",
  bamboo: "Bamboo",
  cane: "Cane",
  papier_mache: "Papier-mâché",
} as const
type MaterialClaim = keyof typeof MATERIAL_CLAIMS

/** The claims that a making method can back. Each of them is a way of making by hand. */
export const METHOD_CLAIMS = {
  handmade: "Handmade",
  handwoven: "Handwoven, or handloom",
  hand_block_printed: "Hand block printed",
  hand_embroidered: "Hand embroidered",
  hand_painted: "Hand painted",
  lost_wax_cast: "Lost-wax cast",
  hand_plaited: "Hand plaited",
  hand_carved: "Hand carved",
  wheel_thrown: "Wheel thrown",
} as const
type MethodClaim = keyof typeof METHOD_CLAIMS

export type Claim = MaterialClaim | MethodClaim

/** What a product's facts stand behind. */
export type Backing = Readonly<{
  /** What its materials and its making method back. */
  claims: ReadonlySet<Claim>
  /** Whether its facts name the loom that it was woven on. */
  hasLoom: boolean
  /** Whether its facts name its dyes. */
  hasDyes: boolean
}>

/** One claim that nothing backs. */
type ClaimFinding = Readonly<{
  /** The words as the text wrote them, such as "Hand-made". */
  word: string
  /** Why they may not stand, as the end of a sentence: "needs …", "is never …". */
  reason: string
}>

type ClaimRule = Readonly<{
  forms: readonly string[]
  reason: string
  isBacked: (by: Backing) => boolean
  /** A material: before one of the words of `LOOKS` it says how a product looks, not what it is made of. */
  isMaterial?: true
}>

const NEVER_ALLOWED = "is never allowed in a product’s words"
/** Of a claim that no fact can back. */
const byNothing = () => false

// Silk alone is any silk.
const MATERIAL_FORMS: Readonly<Record<MaterialClaim, readonly string[]>> = {
  silk: ["silk", "pure silk", "100% silk"],
  tussar_silk: ["tussar", "tussar silk", "tasar", "tasar silk"],
  mulberry_silk: ["mulberry silk"],
  cotton: ["cotton", "pure cotton", "100% cotton"],
  wool: ["wool", "woollen", "woolen", "pure wool", "100% wool"],
  jute: ["jute"],
  brass: ["brass", "pure brass", "solid brass"],
  bell_metal: ["bell metal"],
  copper: ["copper", "pure copper"],
  // Not "sabai" alone: Sabai is also the craft's name.
  sabai_grass: ["sabai grass"],
  bamboo: ["bamboo"],
  cane: ["cane"],
  papier_mache: ["papier mache"],
}
const SILKS: readonly Claim[] = ["silk", "tussar_silk", "mulberry_silk"]

const materialRules = Object.entries(MATERIAL_FORMS).map(([claim, forms]): ClaimRule => {
  const isSilk = claim === "silk"
  return {
    forms,
    reason: isSilk ? "needs a silk material" : `needs the material ${claim.replaceAll("_", " ")}`,
    isBacked: ({ claims }) =>
      [...claims].some((each) => (isSilk ? SILKS.includes(each) : each === claim)),
    isMaterial: true,
  }
})

// "bamboo-like stems", a "copper-coloured border", a "bamboo motif" or a "brass finish" say how a product looks, so a
// material before one of these is no claim about what it is made of.
const LOOKS = new Set([
  "like",
  "toned",
  "tone",
  "coloured",
  "colored",
  "colour",
  "color",
  "pattern",
  "patterned",
  "motif",
  "motifs",
  "effect",
  "look",
  "finish",
  "finished",
])

/** The claim of one way of making by hand, which that way alone backs. */
const methodRule = (claim: MethodClaim, forms: readonly string[]): ClaimRule => ({
  forms,
  reason: `needs a making method that is ${METHOD_CLAIMS[claim].toLowerCase()}`,
  isBacked: ({ claims }) => claims.has(claim),
})
const isMethodClaim = (claim: Claim) => claim in METHOD_CLAIMS

const RULES: readonly ClaimRule[] = [
  {
    forms: ["handmade", "hand made", "handcrafted", "hand crafted", "made by hand"],
    reason: "needs a making method by hand",
    isBacked: ({ claims }) => [...claims].some(isMethodClaim),
  },
  {
    forms: ["handloom", "hand loom", "handloomed", "hand loomed", "handwoven", "hand woven"],
    // Never a powerloom: the Handloom Reservation Act.
    reason: "needs a making method that is handwoven, and its loom among the other facts",
    isBacked: ({ claims, hasLoom }) => claims.has("handwoven") && hasLoom,
  },
  methodRule("hand_painted", ["hand painted", "handpainted", "painted by hand"]),
  methodRule("hand_block_printed", [
    "hand block printed",
    "handblock printed",
    "hand block print",
    "block printed by hand",
  ]),
  methodRule("hand_embroidered", [
    "hand embroidered",
    "hand embroidery",
    "embroidered by hand",
    "hand stitched",
  ]),
  methodRule("lost_wax_cast", ["lost wax", "cire perdue"]),
  methodRule("hand_carved", ["hand carved", "handcarved", "carved by hand"]),
  methodRule("hand_plaited", ["hand plaited", "plaited by hand"]),
  methodRule("wheel_thrown", ["wheel thrown", "hand thrown"]),
  // GI (GI Act, s. 22) and every other certification need their number, which no product can record yet.
  {
    forms: [
      "gi",
      "gi tag",
      "gi tagged",
      "geographical indication",
      "silk mark",
      "silkmark",
      "india handloom brand",
      "handloom mark",
      "craftmark",
      "craft mark",
      "certified",
      "certificate",
      "certification",
    ],
    reason: "needs a certification with its number, which no product can record yet",
    isBacked: byNothing,
  },
  {
    forms: [
      "natural dye",
      "natural dyes",
      "natural dyed",
      "naturally dyed",
      "vegetable dye",
      "vegetable dyes",
      "vegetable dyed",
      "azo free",
    ],
    reason: "needs its dyes among the other facts",
    isBacked: ({ hasDyes }) => hasDyes,
  },
  ...materialRules,
  {
    forms: ["sterling silver", "pure silver", "925 silver"],
    reason: "names a material that no list of the store has yet",
    isBacked: byNothing,
    isMaterial: true,
  },
  {
    forms: ["antique", "vintage", "heirloom", "heirloom grade"],
    reason: NEVER_ALLOWED,
    isBacked: byNothing,
  },
  {
    forms: [
      "sustainable",
      "sustainably",
      "eco",
      "eco friendly",
      "ecofriendly",
      "environment friendly",
      "environmentally friendly",
      "organic",
      "ethical",
      "ethically",
      "zero waste",
      "carbon neutral",
    ],
    reason: NEVER_ALLOWED,
    isBacked: byNothing,
  },
  { forms: ["food safe", "foodsafe", "food grade"], reason: NEVER_ALLOWED, isBacked: byNothing },
  // The store's voice.
  {
    forms: ["authentic", "exclusive", "exclusively", "rare", "limited edition"],
    reason: NEVER_ALLOWED,
    isBacked: byNothing,
  },
  {
    forms: ["unesco", "award winning", "award winner", "national awardee", "national award"],
    reason: NEVER_ALLOWED,
    isBacked: byNothing,
  },
]

type Form = Readonly<{ words: readonly string[]; rule: ClaimRule }>
type Token = Readonly<{ text: string; start: number; end: number; phrase: number }>

/** In small letters, without accents and the dots of an abbreviation: "Mâché" reads "mache", and "G.I." reads "gi". */
const normalise = (word: string) =>
  word
    .normalize("NFKD")
    .replace(/[\p{M}.]/gu, "")
    .toLowerCase()

// Every form by its first word, the longest first, so each word of a text costs one look.
const FORMS = new Map<string, Form[]>()
for (const rule of RULES) {
  for (const form of rule.forms) {
    const words = form.split(" ")
    const [first = ""] = words
    FORMS.set(first, [...(FORMS.get(first) ?? []), { words, rule }])
  }
}
for (const forms of FORMS.values()) forms.sort((a, b) => b.words.length - a.words.length)

/** A word, or an abbreviation with dots such as "G.I.", which reads as one. */
const WORD = /(?:\p{L}\.){2,}|[\p{L}\p{M}\p{N}%]+/gu
/** What may stand between two words of one claim. */
const JOIN = /^[\s\-‐‑]*$/u

function tokenise(text: string): Token[] {
  const tokens: Token[] = []
  let phrase = 0
  let previousEnd = 0
  for (const match of text.matchAll(WORD)) {
    const start = match.index
    if (tokens.length > 0 && !JOIN.test(text.slice(previousEnd, start))) phrase += 1
    previousEnd = start + match[0].length
    tokens.push({ text: normalise(match[0]), start, end: previousEnd, phrase })
  }
  return tokens
}

/** Whether the tokens from the first on read as the form, in one phrase. */
const reads = ({ words }: Form, [first, ...rest]: readonly Token[]) =>
  words.every((word, at) => {
    const token = at === 0 ? first : rest[at - 1]
    return token?.text === word && token.phrase === first?.phrase
  })

type Reads = Readonly<{
  /** A material is no claim in a text that speaks of other things, such as the cloth that a product is wiped with. */
  isOfOtherThings?: boolean
}>

/** The claims in a text that the product's facts don't back, each once. */
export function lintClaims(
  written: string,
  by: Backing,
  { isOfOtherThings = false }: Reads = {}
): ClaimFinding[] {
  // A reader sees no soft hyphen and no zero-width space, so neither may split a claim.
  const text = written.replace(/\p{Cf}/gu, "")
  let tokens = tokenise(text)
  const findings = new Map<string, ClaimFinding>()
  for (let [first] = tokens; first; [first] = tokens) {
    const form = FORMS.get(first.text)?.find((each) => reads(each, tokens))
    const length = form?.words.length ?? 1
    const last = tokens[length - 1] ?? first
    const next = tokens[length]
    tokens = tokens.slice(length)
    if (!form) continue
    const { rule, words } = form
    const isLook = next?.phrase === last.phrase && LOOKS.has(next.text)
    const isNone = rule.isMaterial && (isLook || isOfOtherThings)
    const claim = words.join(" ")
    if (isNone || rule.isBacked(by) || findings.has(claim)) continue
    findings.set(claim, { word: text.slice(first.start, last.end), reason: rule.reason })
  }
  return [...findings.values()]
}
