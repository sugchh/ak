"use client"

import { toast } from "@payloadcms/ui"
import { useRouter } from "next/navigation"
import type { DefaultCellComponentProps, NumberFieldClient } from "payload"
import { useState } from "react"

import { OPENED_AT } from "@/lib/opened-at"
import { isObject } from "@/utilities/deepMerge"

/** Whether these are the digits of a count, or the field was emptied. */
const isCount = (typed: string) => /^\d{0,7}$/.test(typed)

/** What is wrong, as the store says it. */
function wordsIn(answer: unknown): string {
  const errors: unknown = isObject(answer) ? answer["errors"] : undefined
  const first: unknown = Array.isArray(errors) ? errors[0] : undefined
  const words = isObject(first) ? first["message"] : undefined
  return typeof words === "string" ? words : "The count wasn’t saved. Try again."
}

type Count = Readonly<{ id: number | string; name: string; saved: number; updatedAt: string }>

/** A count that is typed over in its row. It saves as the field is left, or at Enter, and Escape brings it back. */
function CountField({ id, name, saved: count, updatedAt: readAt }: Count) {
  const router = useRouter()
  const [{ saved, updatedAt }, setRow] = useState({ saved: count, updatedAt: readAt })
  const [typed, setTyped] = useState(String(count))
  const [isSaving, setIsSaving] = useState(false)
  // The list has read the row again. A count that is being typed stays, and so does the state that it was typed over:
  // if another tab has saved since, this one is refused.
  if (readAt > updatedAt && typed === String(saved)) {
    setRow({ saved: count, updatedAt: readAt })
    setTyped(String(count))
  }

  const save = async () => {
    if (typed === "") {
      setTyped(String(saved))
      return
    }
    if (isSaving || Number(typed) === saved) return
    setIsSaving(true)
    try {
      const response = await fetch(`/api/products/${id}/count`, {
        method: "PATCH",
        headers: { "content-type": "application/json", [OPENED_AT]: updatedAt },
        body: JSON.stringify({ count: Number(typed) }),
      })
      const answer: unknown = await response.json()
      if (!response.ok || !isObject(answer)) {
        toast.error(wordsIn(answer))
        return
      }
      setRow({ saved: Number(answer["count"]), updatedAt: String(answer["updatedAt"]) })
      toast.success(`${name}: ${typed} in stock.`)
      // Whether shoppers see the product may depend on its count, and the same row says so (CAT-11).
      router.refresh()
    } finally {
      setIsSaving(false)
    }
  }
  return (
    <div className="field-type number" style={{ maxWidth: "6rem" }}>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        size={4}
        aria-label={`Stock count of ${name}`}
        aria-busy={isSaving}
        value={typed}
        onBlur={() => void save()}
        onChange={({ target }) => isCount(target.value) && setTyped(target.value)}
        onKeyDown={({ key }) => {
          if (key === "Enter") void save()
          if (key === "Escape") setTyped(String(saved))
        }}
      />
    </div>
  )
}

/** The stock count in the list of products, which can be changed there (CAT-29). */
export function CountCell({ cellData, rowData }: DefaultCellComponentProps<NumberFieldClient>) {
  // Each option has its own count then, and the product's means nothing.
  if (rowData?.["enableVariants"] === true) return "In its options"
  const { id, title, updatedAt, deletedAt } = (rowData ?? {}) as Record<string, unknown>
  const saved = typeof cellData === "number" ? cellData : 0
  // One in the trash is changed once it is back.
  if (typeof id !== "number" || deletedAt) return saved
  return (
    <CountField
      id={id}
      name={typeof title === "string" ? title : "this product"}
      saved={saved}
      updatedAt={String(updatedAt)}
    />
  )
}
