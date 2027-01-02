"use client"

import { FieldError, useField } from "@payloadcms/ui"

import { useRefusedInDraft } from "./use-refused"

/**
 * Why the store refused a draft for what is in this field, or undefined. Payload's form has the reason then and shows
 * none, and forgets it at the store's next answer about the form, which checks nothing in a draft.
 */
export function useWhyNot(path: string) {
  const { showError } = useField({ path })
  const reason = useRefusedInDraft(path)
  return showError ? undefined : reason
}

/** That reason, under the field. */
export function WhyNot({ path }: Readonly<{ path: string }>) {
  const whyNot = useWhyNot(path)
  return whyNot === undefined ? null : <FieldError path={path} message={whyNot} showError />
}
