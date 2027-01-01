"use client"

import {
  ConfirmationModal,
  PublishButton,
  useDocumentInfo,
  useForm,
  useModal,
} from "@payloadcms/ui"
import { useRef, useState, type MouseEvent } from "react"

import { isObject } from "@/utilities/deepMerge"

const QUESTION = "change-address"

/**
 * Payload's Publish, which asks first when it would change the address of what shoppers see (CAT-23). `folder` is where
 * the pages of the list stand, such as /products.
 */
export function PublishAsking({ folder }: Readonly<{ folder: string }>) {
  const { collectionSlug, data, hasPublishedDoc, id } = useDocumentInfo()
  const { getField } = useForm()
  const { openModal } = useModal()
  const place = useRef<HTMLDivElement>(null)
  const isAnswered = useRef(false)
  const [move, setMove] = useState({ from: "", to: "" })

  const publish = () => {
    isAnswered.current = true
    place.current?.querySelector<HTMLElement>("#action-save")?.click()
  }
  /** Asks where shoppers would find it from now on, if that isn't where they find it today. */
  const ask = async (to: string) => {
    // The newest state may be a draft whose address had changed already.
    const answer: unknown = await fetch(`/api/${collectionSlug}/${id}?depth=0`).then(
      (response) => (response.ok ? response.json() : null),
      () => null
    )
    const from = isObject(answer) && answer["_status"] === "published" ? answer["slug"] : null
    if (typeof from !== "string" || from === to) {
      publish()
      return
    }
    setMove({ from, to })
    openModal(QUESTION)
  }
  const onClickCapture = (event: MouseEvent) => {
    const isPublish = event.target instanceof Element && event.target.closest("#action-save")
    if (!isPublish) return
    if (isAnswered.current) {
      isAnswered.current = false
      return
    }
    const to = getField("slug")?.value
    const isAsShown = data?.["_status"] === "published" && data["slug"] === to
    if (!hasPublishedDoc || isAsShown || typeof to !== "string" || !to.trim()) return
    event.preventDefault()
    event.stopPropagation()
    void ask(to.trim().toLowerCase())
  }
  return (
    <div ref={place} onClickCapture={onClickCapture}>
      <PublishButton />
      <ConfirmationModal
        modalSlug={QUESTION}
        heading="Change the address?"
        body={`Shoppers will find it at ${folder}/${move.to}. The old address, ${folder}/${move.from}, will lead there for good, and bags keep the piece.`}
        cancelLabel="Keep the old address"
        confirmLabel="Change the address"
        onConfirm={publish}
      />
    </div>
  )
}
