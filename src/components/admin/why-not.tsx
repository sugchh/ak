"use client"

import { FieldError, useField } from "@payloadcms/ui"

/**
 * Why the store refused a draft for what is in this field, or undefined. Payload shows no reason beside the field then,
 * though it has it there.
 */
export function useWhyNot(path: string) {
  const { errorMessage, showError, valid } = useField({ path })
  return !showError && valid === false ? errorMessage : undefined
}

/** That reason, under the field. */
export function WhyNot({ path }: Readonly<{ path: string }>) {
  const whyNot = useWhyNot(path)
  return whyNot === undefined ? null : <FieldError path={path} message={whyNot} showError />
}
