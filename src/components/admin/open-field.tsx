"use client"

import { useDocumentInfo, useFormFields, useFormInitializing } from "@payloadcms/ui"
import { useEffect, useEffectEvent, useRef } from "react"

import { fieldId, fieldNamedBy } from "@/lib/field-address"
import type { Place } from "@/lib/verdict"
import { wayTo } from "@/lib/way-to-field"

import { useFormConfig } from "./use-form-config"

/** The field that somebody asked for, until the form that has it is there: a drawer's comes a moment later. */
let wanted: Place | null = null
const ASKED = "ak:open-field"

/** Opens a field in the form that has it, as soon as that form is on the screen. */
export function openField(place: Place) {
  wanted = place
  window.dispatchEvent(new Event(ASKED))
}

/** What takes the focus in a field. */
const TAKES_FOCUS = "input:not([type=hidden]), textarea, select, button, [tabindex='0']"
/** A field that isn't there by then is one that the form doesn't show. */
const PATIENCE = 5_000

/** Unfolds what is folded over a field, brings it into view, and gives it the focus. */
function show(field: Element) {
  for (let over = field.closest(".collapsible--collapsed"); over;) {
    over.querySelector<HTMLElement>(".collapsible__toggle")?.click()
    over = over.parentElement?.closest(".collapsible--collapsed") ?? null
  }
  field.scrollIntoView({ block: "center" })
  const taker = field.matches(TAKES_FOCUS) ? field : field.querySelector(TAKES_FOCUS)
  if (taker instanceof HTMLElement) taker.focus({ preventScroll: true })
}

/** The id that Payload gives what holds fields: layout-row-1 for the row layout.1, and a field's own for a list or a group. */
function holderId(parts: readonly string[]) {
  const row = parts.at(-1) ?? ""
  return /^\d+$/.test(row) ? `${parts.slice(0, -1).join("-")}-row-${row}` : fieldId(parts.join("."))
}
/** The ids of all that holds a field, from the outside in. */
const holdersOf = (path: string) =>
  path.split(".").flatMap((_, at, parts) => (at > 0 ? [holderId(parts.slice(0, at))] : []))

/** Gives what opens a field of the form that it is called in, whichever tab and row hold it. */
export function useOpenField() {
  const config = useFormConfig()
  const dispatchFields = useFormFields(([, dispatch]) => dispatch)

  return (form: Element | null | undefined, path: string) => {
    const fields = config?.fields ?? []
    const [holder, tab] = (wayTo(fields, path) ?? []).map(({ held }) => held)
    const at = fields.findIndex((field) => field === holder)
    const activeTab = holder?.tabs?.findIndex((each) => each === tab)
    if (activeTab !== undefined) dispatchFields({ type: "UPDATE", path: `_index-${at}`, activeTab })

    const until = Date.now() + PATIENCE
    const find = (id: string) => form?.querySelector(`[id="${id}"]`)
    const holders = holdersOf(path)
    // Payload draws what a closed row holds only once it is opened.
    const closed = new Set(holders.filter((id) => /-row-\d+$/.test(id)))
    const look = () => {
      for (const id of closed) {
        const fold = find(id)?.querySelector<HTMLElement>(".collapsible__toggle")
        if (!fold) break
        closed.delete(id)
        if (fold.matches(".collapsible__toggle--collapsed")) fold.click()
      }
      const field = find(fieldId(path))
      if (field) show(field)
      else if (Date.now() < until) {
        // It draws what is far below the screen only as that comes near, so the innermost that is there goes first.
        holders.map(find).findLast(Boolean)?.scrollIntoView({ block: "nearest" })
        requestAnimationFrame(look)
      }
    }
    look()
  }
}

/**
 * Opens a field of the form round it, whichever tab it is in, when a part of the admin panel asks for it, or when the
 * page's address names it (lib/field-address.ts). It stands in the form of every list and setting
 * (plugins/keepReasons.ts), and draws nothing.
 */
export function OpenField() {
  const { collectionSlug, id } = useDocumentInfo()
  const isInitializing = useFormInitializing()
  const mark = useRef<HTMLSpanElement>(null)
  const openIn = useOpenField()

  const open = useEffectEvent((path: string) => openIn(mark.current?.closest("form"), path))
  const take = useEffectEvent(() => {
    if (!wanted || wanted.list !== collectionSlug || wanted.id !== Number(id)) return
    const { path } = wanted
    wanted = null
    open(path)
  })

  useEffect(() => {
    if (isInitializing) return
    take()
    window.addEventListener(ASKED, take)
    return () => window.removeEventListener(ASKED, take)
  }, [isInitializing])
  useEffect(() => {
    // A form in a drawer isn't the one that the page's address is of.
    const isPage = mark.current?.closest("dialog, [role=dialog]") === null
    const path = fieldNamedBy(window.location.hash)
    if (!isInitializing && isPage && path) open(path)
  }, [isInitializing])

  return <span ref={mark} hidden />
}
