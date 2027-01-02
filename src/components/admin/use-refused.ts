"use client"

import {
  useDocumentInfo,
  useFormFields,
  useFormModified,
  useFormSubmitted,
  useWatchForm,
} from "@payloadcms/ui"
import { useState, useSyncExternalStore } from "react"

import {
  addressOfForm,
  draftReasonsAt,
  isNoted,
  markedIn,
  onReasons,
  reasonsAt,
  reasonsNow,
  type Fields,
  type Reason,
} from "@/lib/refused-fields"

/** The address of what the form round this part saves. */
export function useFormAddress() {
  const { collectionSlug, globalSlug, id } = useDocumentInfo()
  return addressOfForm({ collectionSlug, globalSlug, id })
}

/**
 * What Payload's own marks said of the form last. It forgets them, so each is kept until its field is changed or the form
 * is saved.
 */
function useMarks(fields: Fields) {
  const isRefused = useFormSubmitted()
  const isModified = useFormModified()
  const [kept, setKept] = useState<readonly Reason[]>([])
  const marks = isRefused ? markedIn(fields) : []
  const isSaved = !isRefused && !isModified
  const reasons = marks.length > 0 || isSaved ? marks : reasonsNow(kept, fields)
  if (JSON.stringify(reasons) !== JSON.stringify(kept)) setKept(reasons)
  return reasons
}

const none = reasonsAt("")
/** What the store refused of the form round this part, in one of the ways to save it. */
const useReasons = (reasonsOf: typeof reasonsAt) => {
  const address = useFormAddress()
  return useSyncExternalStore(
    onReasons,
    () => reasonsOf(address),
    () => none
  )
}

/** Why the store refused a draft for what this field holds, or undefined. */
export function useRefusedInDraft(path: string) {
  const reasons = useReasons(draftReasonsAt)
  const field = useFormFields(([fields]) => fields[path])
  return reasonsNow(reasons, { [path]: field }).find((reason) => reason.path === path)?.message
}

/** The fields that the store refused in the form round this part, and that hold what it refused (lib/refused-fields.ts). */
export function useRefused() {
  const address = useFormAddress()
  // Not useAllFormFields(), whose fields come a render later than whether the save was refused.
  const { fields } = useWatchForm()
  const reasons = useReasons(reasonsAt)
  const marks = useMarks(fields)
  return isNoted(address) ? reasonsNow(reasons, fields) : marks
}
