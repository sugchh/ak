"use client"

import { ConfirmationModal, useAuth, useModal } from "@payloadcms/ui"
import type { ClientUser } from "payload"
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react"

import type { PanelLine } from "@/lib/panel-line"
import { isPageUnsaved, leaveUnasked } from "@/lib/unsaved"

import { useComeBack } from "./use-come-back"

import "./leave-guard.css"

const QUESTION = "whose-words"

/**
 * Whose words stand in the panel's forms, once a session has ended in this tab and its forms were kept (CAT-21).
 *
 * The store is asked who is signed in each time that somebody comes back to the tab, since a sign-in in another one tells
 * this one nothing. Payload has to know it: it locks a form in the name of whoever types in it, and its own owner would
 * read that it is locked by somebody else. And where it is somebody else who comes back, they read who typed what stands
 * there before any of it is saved: the store keeps who changed a price, and it would be their name.
 */
export function useWhoseWords(line: RefObject<PanelLine | null>) {
  const { fetchFullUser, user } = useAuth()
  const { modalState, openModal } = useModal()
  const typist = useRef(user)
  const isUnread = useRef(false)
  const [two, setTwo] = useState({ typed: "", now: "" })

  const meet = useEffectEvent((now: ClientUser) => {
    const before = typist.current
    typist.current = now
    if (!before || before.id === now.id || !isPageUnsaved()) return
    isUnread.current = true
    setTwo({ typed: before.email ?? "Somebody", now: now.email ?? "somebody else" })
    openModal(QUESTION)
  })
  useEffect(() => {
    if (user) meet(user)
  }, [user])
  useComeBack(() => {
    const look = async () => {
      const account = await line.current?.accountNow()
      const isKnown = account === user?.id && !line.current?.hasEnded()
      if (account !== undefined && account !== null && !isKnown) void fetchFullUser()
    }
    void look()
  })

  const isOpen = modalState[QUESTION]?.isOpen === true
  useEffect(() => {
    if (!isOpen) return
    return () => {
      isUnread.current = false
    }
  }, [isOpen])

  /** Whether this account typed what stands in the forms, or has read who did. Payload learns of it if it hasn't yet. */
  const isTheirs = (account: unknown) => {
    if (user?.id !== account) void fetchFullUser()
    return !isUnread.current && (typist.current?.id === account || !isPageUnsaved())
  }

  const question = (
    <ConfirmationModal
      className="leave-question"
      modalSlug={QUESTION}
      heading="Somebody else typed this"
      body={`${two.typed} typed what isn’t saved here, and you are signed in as ${two.now}. Keep it, and it will be saved in your name.`}
      cancelLabel="Keep it"
      confirmLabel="Leave it, and read the page again"
      onConfirm={() => {
        leaveUnasked()
        location.reload()
      }}
    />
  )
  return { isTheirs, question }
}
