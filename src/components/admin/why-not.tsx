"use client"

import { FieldError, useField, useFormFields } from "@payloadcms/ui"
import { useState } from "react"

/**
 * Why the store refused a draft for what is in this field, or undefined. Payload's form has the reason then and shows
 * none, and forgets it at the store's next answer about the form, which checks nothing in a draft. So it is kept here,
 * until the field holds something else or the form is saved.
 */
export function useWhyNot(path: string) {
  const { errorMessage, showError, valid, value } = useField({ path })
  const savedAt = useFormFields(([fields]) => fields["updatedAt"]?.value)
  const given = valid === false ? errorMessage : undefined
  const [last, setLast] = useState<string>()
  const [refusal, setRefusal] = useState<{ reason: string; value: unknown; savedAt: unknown }>()
  if (given !== last) {
    setLast(given)
    if (given !== undefined) setRefusal({ reason: given, value, savedAt })
  }
  if (showError || refusal?.value !== value || refusal?.savedAt !== savedAt) return undefined
  return refusal?.reason
}

/** That reason, under the field. */
export function WhyNot({ path }: Readonly<{ path: string }>) {
  const whyNot = useWhyNot(path)
  return whyNot === undefined ? null : <FieldError path={path} message={whyNot} showError />
}
