"use client"

import {
  useDocumentInfo,
  useFormModified,
  useFormProcessing,
  useFormSubmitted,
  useWatchForm,
} from "@payloadcms/ui"
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react"

import { noteForm } from "@/lib/panel-line"

type Reason = { path: string; message: string }

/**
 * Keeps the reasons for a refused save beside their fields in the admin panel, and draws nothing.
 *
 * Payload's form asks the store about its fields a moment after each change. Until a save was refused, it
 * asks for no check of them, and its answer then takes every field for a right one. When such an answer
 * came just after the refusal, it wiped the reasons, and nothing on the form said what was wrong. After the
 * next change the form asks for the checks as well, so from there on its answers are the ones to show.
 *
 * It also says which state the form holds, for the presses beside it (lib/panel-line.ts), and keeps Save
 * pressable after a save that no field was the reason of: the session had ended, or the store wasn't reached.
 * Payload greys it until something on the form changes, and there is nothing to change.
 */
export function RefusedReasons() {
  // Not useAllFormFields(), whose fields come a render later than whether the save was refused.
  const { fields, dispatchFields, setModified } = useWatchForm()
  const isRefused = useFormSubmitted()
  const isChanged = useFormModified()
  const isAtWork = useFormProcessing()
  const reasons = useRef<Reason[]>([])

  const note = useEffectEvent(() => {
    reasons.current = Object.entries(fields).flatMap(([path, { valid, errorMessage }]) =>
      valid === false && errorMessage ? [{ path, message: errorMessage }] : []
    )
  })
  // Before the browser draws, so that a reason never goes and comes back in view.
  useLayoutEffect(() => {
    if (isRefused) note()
    else reasons.current = []
  }, [isRefused])
  useLayoutEffect(() => {
    if (isChanged) reasons.current = []
    const lost = reasons.current.filter(({ path }) => fields[path]?.valid !== false)
    if (lost.length > 0) dispatchFields({ type: "ADD_SERVER_ERRORS", errors: lost })
  }, [fields, isChanged, dispatchFields])

  const { collectionSlug, globalSlug, id } = useDocumentInfo()
  const address = collectionSlug ? `/api/${collectionSlug}/${id}` : `/api/globals/${globalSlug}`
  const updatedAt = fields["updatedAt"]?.value
  useEffect(() => {
    if (typeof updatedAt !== "string") return
    noteForm(address, updatedAt)
    return () => noteForm(address, undefined)
  }, [address, updatedAt])

  const isNobodysFault = !Object.values(fields).some(({ valid }) => valid === false)
  const isLost = isRefused && !isChanged && !isAtWork && isNobodysFault
  useEffect(() => {
    if (isLost) setModified(true)
  }, [isLost, setModified])
  return null
}
