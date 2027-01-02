"use client"

import { useFormModified, useFormProcessing, useFormSubmitted, useWatchForm } from "@payloadcms/ui"
import { useEffect, useLayoutEffect } from "react"

import { useFormAddress, useRefused } from "@/components/admin/use-refused"
import { AGAIN, onAskAgain } from "@/lib/form-answers"
import { noteForm } from "@/lib/panel-line"
import { noteFields } from "@/lib/refused-fields"

/**
 * Keeps the reasons for a refused save beside their fields in the admin panel, and draws nothing.
 *
 * Payload's form asks the store about its fields a moment after each change. Until a save was refused, it
 * asks for no check of them, and its answer then takes every field for a right one. When such an answer
 * comes with the refusal or just after it, it wipes the reasons, and nothing on the form would say what was wrong. After
 * the next change the form asks for the checks as well, so from there on its answers are the ones to show.
 *
 * It also says what the form holds, for the presses beside it (lib/panel-line.ts) and for the reasons, has the form ask
 * again about what changed while the store still answered (lib/form-answers.ts), and keeps Save
 * pressable after a save that no field was the reason of: the session had ended, or the store wasn't reached.
 * Payload greys it until something on the form changes, and there is nothing to change.
 */
export function RefusedReasons() {
  // Not useAllFormFields(), whose fields come a render later than whether the save was refused.
  const { fields, dispatchFields, setModified } = useWatchForm()
  const isRefused = useFormSubmitted()
  const isChanged = useFormModified()
  const isAtWork = useFormProcessing()
  const address = useFormAddress()
  const reasons = useRefused()

  useLayoutEffect(() => noteFields(address, fields), [address, fields])
  useEffect(() => () => noteFields(address, undefined), [address])
  // Payload's form asks the store when one of its fields is another than in its last question or answer.
  useEffect(
    () =>
      onAskAgain(address, () =>
        dispatchFields({
          type: "UPDATE",
          path: AGAIN,
          disableFormData: true,
          initialValue: Date.now(),
        })
      ),
    [address, dispatchFields]
  )
  // Before the browser draws, so that a reason never goes and comes back in view.
  useLayoutEffect(() => {
    if (!isRefused || isChanged) return
    const lost = reasons.filter(({ path }) => fields[path]?.valid !== false)
    if (lost.length > 0) dispatchFields({ type: "ADD_SERVER_ERRORS", errors: [...lost] })
  }, [reasons, fields, isRefused, isChanged, dispatchFields])

  const updatedAt = fields["updatedAt"]?.value
  useEffect(() => {
    if (typeof updatedAt !== "string") return
    noteForm(address, updatedAt)
    return () => noteForm(address, undefined)
  }, [address, updatedAt])

  const isNobodysFault =
    reasons.length === 0 && !Object.values(fields).some(({ valid }) => valid === false)
  const isLost = isRefused && !isChanged && !isAtWork && isNobodysFault
  useEffect(() => {
    if (isLost) setModified(true)
  }, [isLost, setModified])
  return null
}
