import type { Claim } from "./claims"

// The phrases that claims.ts is held to, from the old store: those that pass, and those that fail, each with the words
// that it names as the text wrote them. A phrase without `facts` is read of a product that has none.

/** What a phrase's product has: the claims of its materials and its making method, its loom and its dyes. */
export type ClaimFacts = Readonly<{ claims?: readonly Claim[]; hasLoom?: true; hasDyes?: true }>

type PassingPhrase = Readonly<{ text: string; facts?: ClaimFacts }>
type FailingPhrase = Readonly<{ text: string; words: readonly string[]; facts?: ClaimFacts }>

export const MUST_PASS: readonly PassingPhrase[] = [
  // Whole words only, never a bare prefix.
  { text: "A gift from Giridih, rarely seen: a basket with handles." },
  { text: "A decorative wall piece." },
  // Words either side of a full stop are never one claim.
  { text: "The lid lifts with one hand. Made to hold spices." },
  // Hand-process claims with their method behind them.
  {
    text: "Handmade in Birbhum.",
    facts: { claims: ["hand_embroidered"] },
  },
  {
    text: "A handloom saree, handwoven on a pit loom.",
    facts: { claims: ["handwoven"], hasLoom: true },
  },
  {
    text: "Hand-painted in Raghurajpur.",
    facts: { claims: ["hand_painted"] },
  },
  {
    text: "Hand block printed with carved teak blocks.",
    facts: { claims: ["hand_block_printed"] },
  },
  {
    text: "Hand embroidered in running stitch.",
    facts: { claims: ["hand_embroidered"] },
  },
  {
    text: "Cast by the lost-wax process.",
    facts: { claims: ["lost_wax_cast"] },
  },
  {
    text: "Hand-carved from one block.",
    facts: { claims: ["hand_carved"] },
  },
  {
    text: "Hand plaited in Jhargram.",
    facts: { claims: ["hand_plaited"] },
  },
  {
    text: "Wheel-thrown and fired twice.",
    facts: { claims: ["wheel_thrown"] },
  },
  // Appearance a photograph shows is not a hand-process claim.
  { text: "Embroidered with small birds and printed with a floral border." },
  // The seeded copy's two standing forms: terracotta as a colour
  // name, and the decorative-use disclosure on painted objects.
  { text: "Black & Terracotta Pattern Diary" },
  { text: "Terracotta Floral Spectacle Case" },
  { text: "For decorative display only; food-contact and heat suitability are unverified." },
  // Sabai the craft is not sabai grass the material.
  {
    text: "Its appearance suggests the natural-fibre basketry associated with Jhargram, including Sabai work.",
  },
  // A material word that describes a look, not what the piece is made of.
  { text: "A gold-toned chariot with bamboo-like stems and a copper-coloured border." },
  { text: "Green Bird & Bamboo Motif Saree" },
  // A finish is appearance too.
  { text: "A lamp in a brass finish." },
  // Materials and dyes filled in.
  {
    text: "A 100% cotton saree with a tussar silk border.",
    facts: { claims: ["cotton", "tussar_silk"] },
  },
  {
    text: "Pure silk.",
    facts: { claims: ["mulberry_silk"] },
  },
  {
    text: "A brass owl on a bell metal base.",
    facts: { claims: ["brass", "bell_metal"] },
  },
  {
    text: "Dyed with natural dyes, azo-free, a natural-dyed stole.",
    facts: { hasDyes: true },
  },
]

export const MUST_FAIL: readonly FailingPhrase[] = [
  { text: "Handmade in Birbhum.", words: ["Handmade"] },
  // Every accepted form, however the text joins or cases its words.
  { text: "A hand-made cushion cover.", words: ["hand-made"] },
  { text: "HANDCRAFTED in Bankura.", words: ["HANDCRAFTED"] },
  { text: "Hand crafted, then Hand  made.", words: ["Hand crafted", "Hand  made"] },
  { text: "Every stitch made by hand.", words: ["made by hand"] },
  // One finding per claim word, however often the text repeats it.
  { text: "Handmade and handmade again.", words: ["Handmade"] },
  // `other` says nothing about the hand.
  {
    text: "Handmade in Birbhum.",
    words: ["Handmade"],
    facts: { claims: [] },
  },
  // Handloom and handwoven need the method handwoven and its loom (never a
  // powerloom: the Handloom Reservation Act).
  { text: "A handloom saree, hand-woven in Phulia.", words: ["handloom", "hand-woven"] },
  { text: "Handloomed, then hand-loomed.", words: ["Handloomed", "hand-loomed"] },
  {
    text: "A handloom saree.",
    words: ["handloom"],
    facts: { claims: ["handwoven"] },
  },
  {
    text: "A handloom saree.",
    words: ["handloom"],
    facts: { claims: ["hand_embroidered"] },
  },
  // Each hand process needs its own method, not just any hand method.
  {
    text: "Hand-painted and hand block printed.",
    words: ["Hand-painted", "hand block printed"],
    facts: { claims: ["hand_embroidered"] },
  },
  {
    text: "Hand embroidered, embroidered by hand, hand-stitched.",
    words: ["Hand embroidered", "embroidered by hand", "hand-stitched"],
  },
  // The old copy's clause is removed at the port rather than allowed.
  {
    text: "The form resembles Dokra work associated with Bikna in Bankura, where lost-wax casting is practised.",
    words: ["lost-wax"],
  },
  {
    text: "Hand carved, hand-plaited, wheel thrown.",
    words: ["Hand carved", "hand-plaited", "wheel thrown"],
  },
  // Certification words, blocked outright while no certification can be
  // recorded, whatever else is filled in.
  {
    text: "GI-tagged Baluchari, a geographical indication of Bishnupur.",
    words: ["GI-tagged", "geographical indication"],
    facts: { claims: ["handwoven"], hasLoom: true },
  },
  { text: "A GI saree.", words: ["GI"] },
  // The dotted spelling common in Indian craft copy is the same word.
  { text: "A G.I. tagged saree, and a G.I. one.", words: ["G.I. tagged", "G.I."] },
  {
    text: "Silk Mark, India Handloom Brand, Craftmark and certified.",
    words: ["Silk Mark", "India Handloom Brand", "Craftmark", "certified"],
  },
  // Age, sustainability and food-safety claims: never.
  { text: "Antique, vintage and heirloom-grade.", words: ["Antique", "vintage", "heirloom-grade"] },
  {
    text: "Sustainable, eco-friendly, organic and ethical, with zero waste and carbon neutral.",
    words: ["Sustainable", "eco-friendly", "organic", "ethical", "zero waste", "carbon neutral"],
  },
  { text: "An eco choice.", words: ["eco"] },
  { text: "Food-safe and food grade.", words: ["Food-safe", "food grade"] },
  // Voice: never in product copy.
  {
    text: "An authentic, exclusive and rare limited edition.",
    words: ["authentic", "exclusive", "rare", "limited edition"],
  },
  {
    text: "UNESCO-listed, award-winning, by a national awardee.",
    words: ["UNESCO", "award-winning", "national awardee"],
  },
  // Natural dyes need a dye spec.
  {
    text: "Naturally dyed with vegetable dyes, azo free.",
    words: ["Naturally dyed", "vegetable dyes", "azo free"],
  },
  { text: "A natural-dyed stole.", words: ["natural-dyed"] },
  // A specific material needs its own key: textile is no cotton.
  { text: "A 100% cotton saree with a pure silk pallu.", words: ["100% cotton", "pure silk"] },
  {
    text: "A cotton saree.",
    words: ["cotton"],
    facts: { claims: [] },
  },
  {
    text: "Tussar silk, never mulberry silk.",
    words: ["mulberry silk"],
    facts: { claims: ["tussar_silk"] },
  },
  {
    text: "Brass, bell-metal, copper, sabai grass, bamboo, cane, jute, wool and papier-mâché.",
    words: [
      "Brass",
      "bell-metal",
      "copper",
      "sabai grass",
      "bamboo",
      "cane",
      "jute",
      "wool",
      "papier-mâché",
    ],
  },
  // The vocabularies have no silver, so nothing supports it yet.
  { text: "Sterling silver hooks.", words: ["Sterling silver"] },
  // A motif named like a material, with no word saying it is only a look:
  // the port rewords this seeded title (see the Motif form above).
  { text: "Green Bird & Bamboo Saree", words: ["Bamboo"] },
]
