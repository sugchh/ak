"use client"

import {
  Banner,
  useConfig,
  useDocumentInfo,
  useFormModified,
  useFormSubmitted,
  useWatchForm,
} from "@payloadcms/ui"
import { useState, type CSSProperties } from "react"

import { inLine, namesOnWay, wayTo } from "@/lib/way-to-field"

import { useOpenField } from "./open-field"

type Reason = Readonly<{ path: string; message: string; held: string }>

const words = (label: unknown) => (typeof label === "string" ? label : "")

/** The name of a field, as a link in the words, since a press leads to it. */
const OPENS_IT: CSSProperties = {
  background: "none",
  border: 0,
  color: "inherit",
  cursor: "pointer",
  font: "inherit",
  fontWeight: 600,
  padding: 0,
  textAlign: "start",
  textDecoration: "underline",
}

/**
 * Names over the form each field that kept a save or a publish from passing, in plain words, and opens one at a press
 * (CAT-67). A page that saves itself as a draft loses Payload's own marks at the next pause. So a reason stays here
 * until its field is changed, or the page is published.
 */
export function RefusedList() {
  const { fields } = useWatchForm()
  const isRefused = useFormSubmitted()
  const isModified = useFormModified()
  const { collectionSlug, globalSlug, data } = useDocumentInfo()
  const { getEntityConfig } = useConfig()
  const openField = useOpenField()
  const [kept, setKept] = useState<readonly Reason[]>([])

  const heldAt = (path: string) => JSON.stringify(fields[path]?.value ?? null)
  const refused = Object.entries(fields).flatMap(([path, { valid, errorMessage }]) =>
    isRefused && valid === false && errorMessage
      ? [{ path, message: errorMessage, held: heldAt(path) }]
      : []
  )
  const config = collectionSlug
    ? getEntityConfig({ collectionSlug })
    : getEntityConfig({ globalSlug: globalSlug ?? "" })
  const hasDrafts = Boolean(config?.versions && config.versions.drafts)
  const isDone = !isRefused && !isModified && (!hasDrafts || data?.["_status"] === "published")

  // What the last refusal named, less what was changed since.
  const reasons =
    refused.length > 0
      ? refused
      : isDone
        ? []
        : kept.filter(({ path, held }) => heldAt(path) === held)
  if (JSON.stringify(reasons) !== JSON.stringify(kept)) setKept(reasons)
  if (reasons.length === 0 || !config) return null

  return (
    <Banner type="error">
      <p style={{ margin: 0 }}>
        {`This isn’t ${hasDrafts ? "published" : "saved"} yet. ${reasons.length === 1 ? "One thing is" : "These things are"} missing or wrong:`}
      </p>
      <ul style={{ margin: 0, paddingInlineStart: "1.25rem" }}>
        {reasons.map(({ path, message }) => {
          const way = wayTo(config.fields, path, (at) => fields[at]?.value)
          return (
            <li key={path}>
              <button
                type="button"
                style={OPENS_IT}
                onClick={({ currentTarget }) => openField(currentTarget.closest("form"), path)}
              >
                {way ? inLine(namesOnWay(way, words)) : path}
              </button>
              {`: ${message}`}
            </li>
          )
        })}
      </ul>
    </Banner>
  )
}
