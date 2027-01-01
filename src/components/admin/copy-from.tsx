"use client"

import { SelectInput, useConfig, useDocumentInfo, useForm, useFormFields } from "@payloadcms/ui"
import { useEffect, useRef, useState } from "react"

import type { Product } from "@/payload-types"
import { wayTo } from "@/lib/way-to-field"
import { isObject } from "@/utilities/deepMerge"

import "./product-form.css"

/** What products of one craft mostly share (CAT-20). */
const COPIED = [
  "craft",
  "district",
  "state",
  "makingMethod",
  "materials",
  "gstClass",
  "care",
] as const satisfies readonly (keyof Product)[]
type Source = Readonly<{ id: number; title: string } & Record<string, unknown>>

const isSource = (value: unknown): value is Source =>
  isObject(value) && typeof value["id"] === "number" && typeof value["title"] === "string"
const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)
const isSame = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other)

/** How many of the last products are there to choose from. */
const MANY = 10

/** The newest products of a craft, or of all while none is chosen, but for this one. */
function useLast(craft: unknown, own: string | number | undefined): readonly Source[] {
  const { config } = useConfig()
  const [last, setLast] = useState<readonly Source[]>([])
  const query = new URLSearchParams({
    depth: "0",
    draft: "true",
    limit: String(MANY),
    sort: "-createdAt",
    ...(typeof craft === "number" && { "where[craft][equals]": String(craft) }),
    ...(own !== undefined && { "where[id][not_equals]": String(own) }),
  })
  for (const name of ["title", ...COPIED]) query.set(`select[${name}]`, "true")
  const address = `${config.serverURL}${config.routes.api}/products?${query.toString()}`

  useEffect(() => {
    const controller = new AbortController()
    const ask = async () => {
      const answer = await fetch(address, { credentials: "include", signal: controller.signal })
      const found: unknown = answer.ok ? await answer.json() : null
      const docs: unknown = isObject(found) ? found["docs"] : null
      if (!controller.signal.aborted) setLast(Array.isArray(docs) ? docs.filter(isSource) : [])
    }
    void ask().catch(() => undefined)
    return () => controller.abort()
  }, [address])
  return last
}

/**
 * Fills what products of one craft share from one of the last of them (CAT-20). What somebody has typed or chosen stays
 * as it is, and what an earlier press here has filled in gives way to the next one.
 */
export function CopyFrom() {
  const { hasPublishedDoc, id } = useDocumentInfo()
  const { getEntityConfig } = useConfig()
  const { dispatchFields, getField, setModified } = useForm()
  const last = useLast(
    useFormFields(([fields]) => fields["craft"]?.value),
    id
  )
  const filled = useRef<Partial<Record<(typeof COPIED)[number], unknown>>>({})
  const [done, setDone] = useState<{ from: Source; copied: string[]; kept: string[] } | null>(null)
  const fields = getEntityConfig({ collectionSlug: "products" })?.fields ?? []
  const labelOf = (path: string) => {
    const label = wayTo(fields, path)?.at(-1)?.label
    return typeof label === "string" ? label : path
  }

  const copy = (from: Source) => {
    const [copied, kept]: [string[], string[]] = [[], []]
    for (const path of COPIED) {
      const [now, next] = [getField(path)?.value, from[path]]
      const isOwn = !isEmpty(now) && !isSame(now, filled.current[path])
      if (isOwn) {
        if (!isEmpty(next) && !isSame(now, next)) kept.push(labelOf(path))
        continue
      }
      if (isEmpty(now) && isEmpty(next)) continue
      filled.current[path] = next
      dispatchFields({ type: "UPDATE", path, value: next ?? null })
      if (!isEmpty(next)) copied.push(labelOf(path))
    }
    setModified(true)
    setDone({ from, copied, kept })
  }

  // One that shoppers may have seen has its own facts, and the room beside its form is for what it needs.
  if (last.length === 0 || (hasPublishedDoc && !done)) return null
  return (
    <div className="field-type copy-from">
      <SelectInput
        label="Copy from…"
        name="copyFrom"
        path="copyFrom"
        isClearable={false}
        description="One of the last products of the craft. Its district, materials, making method, GST class and care come here."
        options={last.map(({ id, title }) => ({ label: title, value: String(id) }))}
        value={done ? String(done.from.id) : ""}
        onChange={(chosen) => {
          const value = isObject(chosen) ? chosen["value"] : undefined
          const from = last.find(({ id }) => String(id) === value)
          if (from) copy(from)
        }}
      />
      <div role="status" className="hint">
        {done && (
          <p>
            {done.copied.length > 0
              ? `Copied from ${done.from.title}: ${done.copied.join(", ")}.`
              : `Nothing was copied from ${done.from.title}.`}
            {done.kept.length > 0 && ` What you had filled in stays: ${done.kept.join(", ")}.`}
          </p>
        )}
      </div>
    </div>
  )
}
