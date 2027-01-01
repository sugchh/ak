import type { Field } from "payload"

type Claims = Readonly<{ claims: Readonly<Record<string, string>>; description: string }>

/** The claims that a material or a making method backs, so that the words of its products may say them (CAT-7). */
export const claimsField = ({ claims, description }: Claims): Field => ({
  name: "claims",
  type: "select",
  label: "Words that it backs",
  admin: { description },
  hasMany: true,
  options: Object.entries(claims).map(([value, label]) => ({ value, label })),
})
