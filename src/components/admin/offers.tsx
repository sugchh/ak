"use client"

import {
  FieldError,
  useConfig,
  useDocumentInfo,
  useField,
  useFormFields,
  useFormProcessing,
  useModal,
} from "@payloadcms/ui"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import type { Offer } from "@/lib/data/offers"
import { addressProblem } from "@/lib/product-address"
import { skuProblem } from "@/lib/sku"
import { isObject } from "@/utilities/deepMerge"

import "./product-form.css"

// What the store offers under a field of a product's form, before anything is saved: the next SKU of the craft and the
// item type (CAT-19), and an address that no other product has (CAT-24). An offer goes into its field by itself while
// nobody has typed there, and waits under it otherwise.

const isTextOrNull = (value: unknown) => value === null || typeof value === "string"
const isOffer = (value: unknown): value is Offer =>
  isObject(value) && [value["start"], value["sku"], value["address"]].every(isTextOrNull)

const NOTHING: Offer = { start: null, sku: null, address: null }
/** How long somebody has to pause before the store is asked. */
const PAUSE = 300

/**
 * What the store offers for a product of which this is known. It is asked again a moment after any of that changes, and
 * the last answer stands until then. So it is once a drawer over the form has closed, where a craft may have got its
 * word, and after each save: one that was refused says that somebody else has the last offer now. A store that isn't
 * reached offers nothing, and the field takes what is typed.
 */
function useOffer(known: Readonly<Record<string, unknown>>): Offer {
  const { config } = useConfig()
  const { modalState } = useModal()
  const isSaving = useFormProcessing()
  const open = Object.values(modalState).filter((modal) => modal?.isOpen).length
  const [offer, setOffer] = useState(NOTHING)
  const asked = new URLSearchParams(
    Object.entries(known).flatMap(([name, value]) =>
      typeof value === "string" || typeof value === "number" ? [[name, String(value)]] : []
    )
  ).toString()
  const address = `${config.serverURL}${config.routes.api}/products/offer?${asked}`

  useEffect(() => {
    if (isSaving) return
    const controller = new AbortController()
    const ask = async () => {
      const answer = await fetch(address, { credentials: "include", signal: controller.signal })
      const offered: unknown = answer.ok ? await answer.json() : null
      if (isOffer(offered) && !controller.signal.aborted) setOffer(offered)
    }
    const pause = setTimeout(() => void ask().catch(() => undefined), PAUSE)
    return () => {
      clearTimeout(pause)
      controller.abort()
    }
  }, [address, isSaving, open])
  return offer
}

/** A field of the form, and whether somebody has chosen something else in it since the form was opened. */
function useValue(path: string) {
  const field = useFormFields(([fields]) => fields[path])
  const { value, initialValue } = field ?? {}
  return { value, isChanged: value !== initialValue }
}

/** Puts each new offer into the field as it comes, while the field is empty or holds the offer before it. */
function useFilled(path: string, offer: string | null, isFilled: boolean) {
  const { errorMessage, setValue, showError, valid, value } = useField<string | null | undefined>({
    path,
  })
  // Payload shows no reason for a refused draft beside its field, though it has it there.
  const whyNot = !showError && valid === false ? errorMessage : undefined
  const isRefused = showError || whyNot !== undefined
  const last = useRef<string | null>(null)
  const fill = useEffectEvent(() => {
    if (!offer || !isFilled || (value && value !== last.current)) return
    last.current = offer
    // Nobody has typed it, so a form that holds nothing else is left without a question. One that was refused holds all
    // that it was to save, and can be saved with this one.
    setValue(offer, !isRefused)
  })
  useEffect(() => fill(), [offer])
  const take = () => {
    last.current = offer
    setValue(offer)
  }
  return { take, whyNot, isRefused, value: value ?? "" }
}

/** What stands under the field: why a draft was refused, and what the store offers in the place of what is there. */
function Under({
  path,
  whyNot,
  offer,
  onTake,
}: Readonly<{
  path: string
  whyNot: string | undefined
  offer: string | null
  onTake: () => void
}>) {
  return (
    <>
      {whyNot !== undefined && <FieldError path={path} message={whyNot} showError />}
      <div role="status">
        {offer && (
          <button type="button" className="offer" onClick={onTake}>
            Use {offer}
          </button>
        )}
      </div>
    </>
  )
}

/** Under a SKU: the next free one of the product's craft and item type. */
export function SkuOffer({ path }: Readonly<{ path: string }>) {
  const { collectionSlug, id } = useDocumentInfo()
  const [craft, itemType, product] = [useValue("craft"), useValue("itemType"), useValue("product")]
  const known =
    collectionSlug === "variants"
      ? { product: product.value }
      : { craft: craft.value, itemType: itemType.value }
  const { start, sku } = useOffer(known)
  const isChosenNow = id === undefined || craft.isChanged || itemType.isChanged
  const { take, whyNot, isRefused, value } = useFilled(path, sku, isChosenNow)
  const isWanted = sku !== value && (isRefused || skuProblem(value, start) !== null)
  return <Under path={path} whyNot={whyNot} offer={isWanted ? sku : null} onTake={take} />
}

/** Under a product's address: one that is made from its title, and that is free. */
export function AddressOffer({ path }: Readonly<{ path: string }>) {
  const { id, hasPublishedDoc } = useDocumentInfo()
  const [title, craft] = [useValue("title"), useValue("craft")]
  const [itemType, sku] = [useValue("itemType"), useValue("sku")]
  const { address } = useOffer({
    id,
    title: title.value,
    craft: craft.value,
    itemType: itemType.value,
    sku: sku.value,
  })
  // Once shoppers have had it, it changes at the store owner's word alone (CAT-23).
  const { take, whyNot, isRefused, value } = useFilled(path, address, !hasPublishedDoc)
  const isWanted =
    address !== value && (!hasPublishedDoc || isRefused || addressProblem(value) !== null)
  return <Under path={path} whyNot={whyNot} offer={isWanted ? address : null} onTake={take} />
}
