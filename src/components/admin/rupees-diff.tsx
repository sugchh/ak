"use client"

import { FieldDiffContainer, getHTMLDiffComponents, useTranslation } from "@payloadcms/ui"
import type { FieldDiffClientProps, NumberFieldClient } from "payload"

import { rupeesIn } from "./rupees-cell"

/** An amount as two versions of a document have it, side by side, as a shopper reads it (CAT-4). */
export function RupeesDiff({
  comparisonValue,
  field: { label },
  locale,
  nestingLevel = 0,
  versionValue,
}: FieldDiffClientProps<NumberFieldClient>) {
  const { i18n } = useTranslation()
  const { From, To } = getHTMLDiffComponents({
    fromHTML: `<p>${rupeesIn(comparisonValue)}</p>`,
    toHTML: `<p>${rupeesIn(versionValue)}</p>`,
  })
  return (
    <FieldDiffContainer
      className="text-diff"
      From={From}
      i18n={i18n}
      label={{ ...(label !== undefined && { label }), ...(locale !== undefined && { locale }) }}
      nestingLevel={nestingLevel}
      To={To}
    />
  )
}
