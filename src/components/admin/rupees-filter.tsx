"use client"

import { ReactSelect, useListQuery, useTranslation } from "@payloadcms/ui"
import type { Where } from "payload"
import { transformWhereQuery, validateWhereQuery } from "payload/shared"
import { useEffect, useRef, useState } from "react"

import { paiseTyped, rupeesTyped } from "@/lib/money"
import { isObject } from "@/utilities/deepMerge"

/** How long somebody has to pause before the list is narrowed, as in Payload's own filters. */
const PAUSE = 300

const inRupees = (paise: unknown) => {
  const amount = Number(paise)
  return paise !== "" && paise !== null && Number.isFinite(amount) ? rupeesTyped(amount) : ""
}

/** An amount that is typed in rupees, and asked for in paise a moment after the last letter. */
function AmountInput({
  value,
  onChange,
}: Readonly<{ value: unknown; onChange: (paise: number | null) => void }>) {
  const [typed, setTyped] = useState<Readonly<{ words: string; over: unknown }> | null>(null)
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(wait.current), [])
  // What is typed stands until the list has it. A condition that Payload puts in this one's place has its own.
  const isOwn =
    typed !== null &&
    (value === typed.over || inRupees(value) === inRupees(paiseTyped(typed.words) ?? null))
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      className="condition-value-number"
      value={isOwn ? typed.words : inRupees(value ?? null)}
      onChange={({ target }) => {
        const paise = paiseTyped(target.value)
        if (paise === undefined) return
        setTyped({ words: target.value, over: value })
        clearTimeout(wait.current)
        wait.current = setTimeout(() => onChange(paise), PAUSE)
      }}
    />
  )
}

/** Several amounts, each typed in rupees and ended by Enter. */
function AmountsInput({
  value,
  onChange,
}: Readonly<{ value: unknown; onChange: (paise: number[]) => void }>) {
  // A list's address has them as one text, or as several.
  const amounts = [value].flat().flatMap((each: unknown) => {
    const isOne = typeof each === "string" || typeof each === "number"
    return isOne ? String(each).split(",") : []
  })
  const paiseOf = (chosen: unknown) => {
    const own = isObject(chosen) ? chosen["value"] : undefined
    const paise = typeof own === "number" ? own : paiseTyped(String(own))
    return typeof paise === "number" ? [paise] : []
  }
  return (
    <ReactSelect
      isClearable
      isCreatable
      isMulti
      options={[]}
      value={amounts.filter(Boolean).map((paise) => ({
        label: inRupees(paise),
        value: Number(paise),
      }))}
      onChange={(chosen) => onChange([chosen].flat().flatMap(paiseOf))}
    />
  )
}

/** Whether there is an amount at all. */
function IsThere({
  value,
  onChange,
}: Readonly<{ value: unknown; onChange: (is: string) => void }>) {
  const { t } = useTranslation()
  const options = [
    { label: t("general:true"), value: "true" },
    { label: t("general:false"), value: "false" },
  ]
  const chosen = options.find((option) => option.value === String(value))
  return (
    <ReactSelect
      isClearable={false}
      options={options}
      {...(chosen && { value: chosen })}
      onChange={(next) => {
        const is = isObject(next) ? next["value"] : undefined
        if (typeof is === "string") onChange(is)
      }}
    />
  )
}

const conditionsIn = (where: Where | undefined): Where[] =>
  (where && (validateWhereQuery(where) ? where : transformWhereQuery(where)).or) ?? []

/** Where a list item stands among its like. */
const placeOf = (item: Element | null | undefined) =>
  item?.parentElement ? [...item.parentElement.children].indexOf(item) : -1

/**
 * The value of a filter of an admin panel's list that is about an amount: typed and shown in rupees, where Payload's
 * own takes paise (CAT-4). Payload draws a filter of a field's own without a word about which condition it is in, so
 * it finds its place among them by the list items that it stands in.
 */
export function RupeesFilter() {
  const { handleWhereChange, query } = useListQuery()
  const [[or, and], setPlace] = useState<readonly [number, number]>([-1, -1])
  const find = (node: HTMLDivElement | null) => {
    const item = node?.closest("li")
    const now = [placeOf(item?.parentElement?.closest("li")), placeOf(item)] as const
    if (node && (now[0] !== or || now[1] !== and)) setPlace(now)
  }

  const conditions = conditionsIn(query.where)
  const [[field, asked] = []] = Object.entries(conditions[or]?.and?.[and] ?? {})
  const [[operator, value] = []] = Object.entries(isObject(asked) ? asked : {})
  const change = (next: unknown) => {
    if (field === undefined || operator === undefined) return
    const changed = (each: Where, at: number): Where =>
      // What Postgres is asked for stays away while nothing is typed.
      at === and ? { [field]: { [operator]: next ?? undefined } } : each
    void handleWhereChange?.({
      or: conditions.map((each, at) => (at === or ? { and: (each.and ?? []).map(changed) } : each)),
    })
  }
  return (
    <div ref={find}>
      {operator === "exists" ? (
        <IsThere value={value} onChange={change} />
      ) : operator === "in" || operator === "not_in" ? (
        <AmountsInput value={value} onChange={change} />
      ) : (
        <AmountInput value={value} onChange={change} />
      )}
    </div>
  )
}
