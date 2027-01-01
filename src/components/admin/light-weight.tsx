"use client"

import { useFormFields } from "@payloadcms/ui"

import { isVeryLight, VERY_LIGHT } from "@/lib/verdict"

import "./verdict.css"

/** Under the weight of a parcel, as it is typed: a few grams are more often kilograms (CAT-14). */
export function LightWeight({ path }: Readonly<{ path: string }>) {
  const grams = useFormFields(([fields]) => fields[path]?.value)
  return <div role="status">{isVeryLight(grams) && <p className="very-light">{VERY_LIGHT}</p>}</div>
}
