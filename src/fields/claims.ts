import type { Field, SelectFieldValidation } from "payload"
import { select } from "payload/shared"

import { lintClaims, METHOD_CLAIMS, MATERIAL_CLAIMS, type Claim } from "@/lib/claims"
import { isObject } from "@/utilities/deepMerge"

type Claims = Readonly<{ claims: Readonly<Record<string, string>>; description: string }>

const isClaim = (value: string): value is Claim =>
  value in MATERIAL_CLAIMS || value in METHOD_CLAIMS

/**
 * Asks for a tick for each claim in the name itself: "Hand painted and gilded" says that it is hand painted (CAT-54).
 * Shoppers read the name among a product's facts. The product names its loom and its dyes by itself.
 */
const backsItsName: SelectFieldValidation = async (value, options) => {
  const right = await select(value, options)
  if (right !== true) return right
  const title: unknown = isObject(options.siblingData) ? options.siblingData["title"] : undefined
  const claims = new Set([value ?? []].flat().filter(isClaim))
  const by = { claims, hasLoom: true, hasDyes: true }
  const words = lintClaims(typeof title === "string" ? title : "", by).map(
    ({ word }) => `“${word}”`
  )
  return (
    words.length === 0 ||
    `Tick what backs ${words.join(" and ")} in the name, or use other words there.`
  )
}

/** The claims that a material or a making method backs, so that the words of its products may say them (CAT-7). */
export const claimsField = ({ claims, description }: Claims): Field => ({
  name: "claims",
  type: "select",
  label: "Words that it backs",
  admin: { description },
  hasMany: true,
  options: Object.entries(claims).map(([value, label]) => ({ value, label })),
  validate: backsItsName,
})
