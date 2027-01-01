"use client"

import { useModal } from "@payloadcms/ui"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { createPortal } from "react-dom"

import { addressIn, isMoving } from "@/lib/folders"
import { isObject } from "@/utilities/is-object"

import { useAnswer } from "./use-answer"

/** The question that Payload asks before it brings a version back, by its own name for it. */
const QUESTION = "restore-version"
const VERSION = /\/collections\/([^/]+)\/(\d+)\/versions\/([^/]+)$/

/** A document that was published, at its name in the address. */
type Published = Readonly<{ _status: "published"; slug: string }>
const isPublished = (answer: unknown): answer is Published =>
  isObject(answer) && answer["_status"] === "published" && typeof answer["slug"] === "string"
const isVersionOfOne = (answer: unknown): answer is Readonly<{ version: Published }> =>
  isObject(answer) && isPublished(answer["version"])

/** Where shoppers would find it, where that is another place than today. */
function Move() {
  const [, list = "", id, version] = VERSION.exec(usePathname()) ?? []
  const ofList = (rest: string) => (isMoving(list) ? `/${list}/${rest}?depth=0` : null)
  const { now: today } = useAnswer({ path: ofList(String(id)), isRight: isPublished })
  const { now: then } = useAnswer({
    path: ofList(`versions/${version}`),
    isRight: isVersionOfOne,
  })
  if (!isMoving(list) || !today || !then || today.slug === then.version.slug) return null
  // The question is drawn by now, since it was open before the store was asked.
  const place = document.querySelector(`#${QUESTION} .confirmation-modal__content`)
  const [from, to] = [today, then.version].map(({ slug }) => addressIn(list, slug))
  const words = `Shoppers find it at ${from} now. Once this version is published they find it at ${to}, and the old address leads there for good.`
  return place && createPortal(<p>{words}</p>, place)
}

/**
 * Adds to Payload's question before a version is brought back where shoppers would find it from then on, if that is
 * another address (CAT-23). The question's own part takes no words of the store's.
 */
export function RestoreAsking({ children }: Readonly<{ children?: ReactNode }>) {
  const { modalState } = useModal()
  return (
    <>
      {children}
      {modalState[QUESTION]?.isOpen === true && <Move />}
    </>
  )
}
