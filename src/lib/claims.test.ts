import { describe, expect, it } from "vitest"

import { lintClaims, type Backing } from "./claims"
import { MUST_FAIL, MUST_PASS, type ClaimFacts } from "./claims.fixtures"

// From the old store's test of the same name. Its phrases are the specification, and the cases below them hold the
// words that the admin panel shows.

const backing = ({ claims, hasLoom, hasDyes }: ClaimFacts = {}): Backing => ({
  claims: new Set(claims),
  hasLoom: hasLoom === true,
  hasDyes: hasDyes === true,
})

describe("lintClaims on the must-pass phrases", () => {
  it.each(MUST_PASS.map((phrase) => [phrase.text, phrase] as const))(
    "passes %j",
    (_text, phrase) => {
      expect(lintClaims(phrase.text, backing(phrase.facts))).toEqual([])
    }
  )
})

describe("lintClaims findings", () => {
  it("say, for each word as written, what would allow it or that nothing does", () => {
    expect(lintClaims("Handmade, eco-friendly, pure silk and GI.", backing())).toEqual([
      { word: "Handmade", reason: "needs a making method by hand" },
      { word: "eco-friendly", reason: "is never allowed in a product’s words" },
      { word: "pure silk", reason: "needs a silk material" },
      {
        word: "GI",
        reason: "needs a certification with its number, which no product can record yet",
      },
    ])
    expect(lintClaims("Hand-painted.", backing())).toEqual([
      { word: "Hand-painted", reason: "needs a making method that is hand painted" },
    ])
  })

  it("see through a character that takes no room", () => {
    expect(lintClaims("Hand\u00ADmade, pure si\u200Blk.", backing())).toEqual([
      { word: "Handmade", reason: "needs a making method by hand" },
      { word: "pure silk", reason: "needs a silk material" },
    ])
  })

  it("find nothing in an empty text", () => {
    expect(lintClaims("", backing())).toEqual([])
  })
})

describe("lintClaims on the must-fail phrases", () => {
  it.each(MUST_FAIL.map((phrase) => [phrase.text, phrase.words, phrase] as const))(
    "flags %j, naming %j",
    (_text, words, phrase) => {
      const findings = lintClaims(phrase.text, backing(phrase.facts))
      expect(findings.map((finding) => finding.word)).toEqual(words)
    }
  )
})
