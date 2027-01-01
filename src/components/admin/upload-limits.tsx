"use client"

import { toast } from "@payloadcms/ui"
import { useEffect, type ReactNode } from "react"

import { problemWith } from "@/lib/photographs/before-sending"

/** The files that someone chose, dropped or pasted, or none when the event is about something else. */
function filesOf(event: Event): File[] {
  const { target } = event
  if (event.type === "change")
    return target instanceof HTMLInputElement && target.type === "file"
      ? [...(target.files ?? [])]
      : []
  const given =
    event instanceof DragEvent
      ? event.dataTransfer
      : event instanceof ClipboardEvent
        ? event.clipboardData
        : null
  return [...(given?.files ?? [])]
}

/**
 * Says at once why photographs can't be added, in place of each of Payload's own ways to add them (CAT-36): a choice in
 * a file picker, a drop and a paste, on a form and in the drawer that takes many. Payload has no limit of its own on
 * how many. It hears the event before they do, and takes it away.
 */
export function UploadLimits({ children }: Readonly<{ children: ReactNode }>) {
  useEffect(() => {
    const look = (event: Event) => {
      const problem = problemWith(filesOf(event))
      if (!problem) return
      event.preventDefault()
      event.stopPropagation()
      // So that the same files can be chosen again, which is no change otherwise.
      if (event.target instanceof HTMLInputElement) event.target.value = ""
      toast.error(problem)
    }
    const kinds = ["change", "drop", "paste"]
    for (const kind of kinds) window.addEventListener(kind, look, { capture: true })
    return () => {
      for (const kind of kinds) window.removeEventListener(kind, look, { capture: true })
    }
  }, [])
  return children
}
