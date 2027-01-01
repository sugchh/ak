"use client"

import { useDocumentInfo } from "@payloadcms/ui"
import { useEffect, useState } from "react"

import type { LastChange } from "@/collections/Changes"

type Changes = Readonly<Record<string, LastChange>>

/** The questions of one form, each asked once however many of its fields wait for the answer. */
const asked = new Map<string, Promise<Changes>>()
function lastChanges(address: string, savedAt: number): Promise<Changes> {
  const key = `${address} ${savedAt}`
  const known = asked.get(key)
  if (known) return known
  asked.clear()
  const answer = fetch(address).then((response) => (response.ok ? response.json() : {}))
  asked.set(key, answer)
  return answer
}

const WHEN = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeStyle: "short" })

/** Under a field of the admin panel: who last changed it, and when (CAT-49). */
export function LastChangeLine({ path }: Readonly<{ path?: string }>) {
  const { collectionSlug, globalSlug, id, lastUpdateTime } = useDocumentInfo()
  const [changes, setChanges] = useState<Changes>({})
  const of = collectionSlug ?? globalSlug
  const query = new URLSearchParams({
    ...(of && { of }),
    ...(collectionSlug && id !== undefined && { document: String(id) }),
  })
  const address = `/api/changes/last?${query.toString()}`
  // A document that isn't there yet has no changes.
  const isThere = globalSlug !== undefined || id !== undefined
  useEffect(() => {
    if (!isThere) return
    let isOver = false
    // Where it isn't answered, the line stays away, and the form says nothing wrong.
    void lastChanges(address, lastUpdateTime).then(
      (found) => isOver || setChanges(found),
      () => undefined
    )
    return () => {
      isOver = true
    }
  }, [address, isThere, lastUpdateTime])

  const change = path ? changes[path] : undefined
  if (!change) return null
  return (
    <p className="field-description">
      {`${change.by} changed this on ${WHEN.format(new Date(change.at))}.`}
    </p>
  )
}
