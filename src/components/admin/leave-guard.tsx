"use client"

import {
  ConfirmationModal,
  useAuth,
  useConfig,
  useDocumentDrawerContext,
  useDocumentInfo,
  useFormModified,
  useFormSubmitted,
  useModal,
  useTranslation,
} from "@payloadcms/ui"
import { useRouter } from "next/navigation"
import { hasAutosaveEnabled } from "payload/shared"
import { useEffect, useEffectEvent, useRef, type ReactNode } from "react"

import { linkPressed } from "@/lib/link-press"
import {
  isDrawerUnsaved,
  isLinkAskedFor,
  isPageUnsaved,
  keepTyped,
  noteTyped,
  startNewIn,
  useUnsaved,
} from "@/lib/unsaved"

import "./leave-guard.css"

const QUESTION = "leave-unsaved"

type Entry = Readonly<{ index: number; url: string | null }>
declare global {
  interface Window {
    // TypeScript doesn't know it yet. Safari and Firefox have had it since the winter of 2025.
    navigation?: EventTarget & { currentEntry: Entry | null }
  }
}
const isEntry = (entry: unknown): entry is Entry =>
  typeof entry === "object" && entry !== null && "index" in entry && "url" in entry
const pageOf = (address: string) => address.split("#")[0]

/** What `LeaveGuard` does for the browser's steps while it is there. */
type Panel = Readonly<{
  /** Asks the question, and does what it is given once somebody agrees. */
  ask: (go: () => void) => void
  /** Draws the page at an address, in the place of the one in the history. */
  open: (address: string) => void
}>
const panel: { now?: Panel | undefined } = {}
/** Where the browser stood before the last step in the tab's history. An old browser doesn't say. */
let before: Entry | null = null
/** What the next step is, when it is one that this file makes. */
let own: "back to the form" | "away from it" | null = null

/** Back and Forward: the browser has left the form's place in the history by then, and the router hasn't yet. */
function onStep(event: PopStateEvent) {
  const step = own
  own = null
  const isElsewhere = !before?.url || pageOf(before.url) !== pageOf(location.href)
  if (step === "back to the form") {
    // It is still there, and the router would draw it again.
    event.stopImmediatePropagation()
  } else if (step === null && panel.now && isPageUnsaved() && isElsewhere) {
    event.stopImmediatePropagation()
    const now = window.navigation?.currentEntry
    const way = before && now ? before.index - now.index : 1
    own = "back to the form"
    history.go(way)
    panel.now.ask(() => {
      own = "away from it"
      history.go(-way)
    })
  } else if (event.state === null && (step !== null || (before && isElsewhere))) {
    // A list that was the tab's first page writes its address before the router has written there what it knows. At such
    // a step the router does nothing, and the form would stay under the list's address.
    panel.now?.open(location.href)
  }
}
if (typeof window !== "undefined") {
  window.navigation?.addEventListener("currententrychange", (event) => {
    before = "from" in event && isEntry(event.from) ? event.from : null
  })
  // Chrome calls the window's listeners in the order they came, and the router adds its own once the page is drawn.
  window.addEventListener("popstate", onStep)
}

/** The press that closes a drawer: on its cross, or beside it. Payload names both after the drawer. */
const CLOSES = "close-drawer__"

/**
 * Asks before a form is left with something unsaved (CAT-21), for what Payload lets go without a word: Back and
 * Forward, Esc in a drawer, a press beside one, a new document in the place of the one in a drawer, and a link away
 * from a form that saves itself. Payload asks by itself for any other link, and the browser for a reload and a closed
 * tab (lib/unsaved.ts). One question stands at a time, in the same words as Payload's.
 */
export function LeaveGuard({ children }: Readonly<{ children?: ReactNode }>) {
  const { closeModal, modalState, openModal } = useModal()
  const { t } = useTranslation()
  const router = useRouter()
  /** What was about to happen when the question came. */
  const leave = useRef<(() => void) | null>(null)

  const ask = (go: () => void) => {
    leave.current = go
    openModal(QUESTION)
  }
  /** What is open on top of everything else. */
  const onTop = () =>
    Object.values(modalState)
      .filter(({ isOpen }) => isOpen)
      .sort((a, b) => (b.openedOn ?? 0) - (a.openedOn ?? 0))[0]?.slug
  const stop = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  useEffect(() => keepTyped((drawer) => modalState[drawer]?.isOpen === true), [modalState])

  const onPress = useEffectEvent((event: MouseEvent) => {
    if (!(event.target instanceof Element)) return
    const top = onTop()
    const button = event.target.closest("button")
    const closes = button?.id.startsWith(CLOSES)
      ? button.id.slice(CLOSES.length)
      : button?.matches(".doc-drawer__header-close")
        ? top
        : undefined
    if (closes !== undefined) {
      if (!isDrawerUnsaved(closes)) return
      stop(event)
      ask(() => closeModal(closes))
    } else if (button?.id === "action-create") {
      if (!top || !isDrawerUnsaved(top)) return
      stop(event)
      // The menu has closed by then, and its button is gone.
      ask(() => startNewIn(top))
    } else {
      const link = linkPressed(event)
      if (!link || !isPageUnsaved() || isLinkAskedFor()) return
      const { origin, pathname, search } = new URL(link.href)
      const isHere = origin + pathname + search === location.href.split("#")[0]
      if (isHere || origin !== location.origin) return
      stop(event)
      ask(() => router.push(link.href))
    }
  })

  const onEscape = useEffectEvent((event: KeyboardEvent, wasTaken: boolean) => {
    const top = event.key === "Escape" ? onTop() : undefined
    if (!top || !isDrawerUnsaved(top)) return
    stop(event)
    // It closed the choices of a field, and is not meant for the drawer as well.
    if (!wasTaken) ask(() => closeModal(top))
  })

  useEffect(() => {
    let wasTaken = false
    const look = () => {
      wasTaken = document.querySelector(".rs__menu") !== null
    }
    const escape = (event: KeyboardEvent) => onEscape(event, wasTaken)
    const press = (event: MouseEvent) => onPress(event)
    const typed = ({ target }: Event) => {
      const drawer = target instanceof Element ? target.closest("form")?.closest("dialog") : null
      if (drawer) noteTyped(drawer.id)
    }
    window.addEventListener("click", press, true)
    window.addEventListener("input", typed, true)
    window.addEventListener("keydown", look, true)
    // After the field that has the focus, and before Payload's own listener, whose effect runs later: it stands over
    // this part.
    document.addEventListener("keydown", escape)
    return () => {
      window.removeEventListener("click", press, true)
      window.removeEventListener("input", typed, true)
      window.removeEventListener("keydown", look, true)
      document.removeEventListener("keydown", escape)
    }
  }, [])

  const onBack = useEffectEvent(ask)
  const open = useEffectEvent((address: string) => router.replace(address))
  useEffect(() => {
    panel.now = { ask: (go) => onBack(go), open: (address) => open(address) }
    return () => {
      panel.now = undefined
    }
  }, [])

  return (
    <>
      {children}
      <ConfirmationModal
        className="leave-question"
        modalSlug={QUESTION}
        heading={t("general:leaveWithoutSaving")}
        body={t("general:changesNotSaved")}
        cancelLabel={t("general:stayOnThisPage")}
        confirmLabel={t("general:leaveAnyway")}
        onConfirm={() => leave.current?.()}
      />
    </>
  )
}

/** Says whether its form holds something unsaved. It stands in the form of every list and setting, and draws nothing. */
export function UnsavedForm() {
  const isModified = useFormModified()
  // What a refused save leaves in the form is as unsaved as before, though Payload may take it for unchanged.
  const isRefused = useFormSubmitted()
  const { clearDoc, drawerSlug } = useDocumentDrawerContext()
  const { collectionSlug, globalSlug } = useDocumentInfo()
  const { user } = useAuth()
  const { getEntityConfig } = useConfig()
  const config = collectionSlug
    ? getEntityConfig({ collectionSlug })
    : getEntityConfig({ globalSlug: globalSlug ?? "" })
  useUnsaved({
    drawer: drawerSlug ?? null,
    isUnsaved: isModified || isRefused,
    // It does for a form that doesn't save itself, while somebody is signed in.
    isLinkAsked: Boolean(user) && config !== null && !hasAutosaveEnabled(config),
    startNew: clearDoc,
  })
  return null
}
