import { useEffect } from "react"

// Which forms of the admin panel hold something that isn't saved yet, for the question before one is left (CAT-21).
// components/admin/leave-guard.tsx asks it.

/** A form that is open. `drawer` is the name of the drawer that it is in, or null for the page's own. */
type OpenForm = Readonly<{
  drawer: string | null
  isUnsaved: boolean
  /** Whether Payload asks by itself before a link is followed from it. */
  isLinkAsked?: boolean
  /** Starts a new document in the place of this one, where its drawer's menu offers that. */
  startNew?: (() => void) | undefined
}>

const open = new Set<OpenForm>()
/** The drawers with a form that says nothing of itself, in which somebody has typed. */
const typedIn = new Set<string>()

const unsaved = () => [...open].filter(({ isUnsaved }) => isUnsaved)
/** Whether leaving the page would lose something. */
export const isPageUnsaved = () => unsaved().length > 0 || typedIn.size > 0
/** Whether closing the drawer would. */
export const isDrawerUnsaved = (drawer: string) =>
  unsaved().some((form) => form.drawer === drawer) || typedIn.has(drawer)
/** Starts a new document in the form of a drawer, without a question. */
export const startNewIn = (drawer: string) =>
  unsaved()
    .find((form) => form.drawer === drawer)
    ?.startNew?.()
/** Whether Payload asks by itself before a link is followed. */
export const isLinkAskedFor = () => unsaved().some(({ isLinkAsked }) => isLinkAsked)

const askOfBrowser = (event: BeforeUnloadEvent) => event.preventDefault()
/**
 * Has the browser ask before a reload and before the tab is closed, in its own words, which no page can write. It
 * listens only while something is unsaved, since Firefox keeps no page for Back that listens for it all the time.
 */
function settle() {
  window.removeEventListener("beforeunload", askOfBrowser)
  if (isPageUnsaved()) window.addEventListener("beforeunload", askOfBrowser)
}

/** Lets the page be read again without a question, once somebody has chosen that in one of the panel's own. */
export const leaveUnasked = () => window.removeEventListener("beforeunload", askOfBrowser)

/** Notes that somebody typed in a drawer whose form doesn't say by itself what it holds. */
export function noteTyped(drawer: string) {
  if ([...open].some((form) => form.drawer === drawer)) return
  typedIn.add(drawer)
  settle()
}
/** Forgets the drawers that have closed since. */
export function keepTyped(isOpen: (drawer: string) => boolean) {
  for (const drawer of typedIn) if (!isOpen(drawer)) typedIn.delete(drawer)
  settle()
}

/**
 * Has the admin panel ask before a form is left with something unsaved, by whatever way. Every list and setting has it
 * already (`UnsavedForm`). A form that the store adds beside them, such as the one that creates a shipment, calls it.
 */
export function useUnsaved({ drawer, isUnsaved, isLinkAsked = false, startNew }: OpenForm) {
  useEffect(() => {
    const form = { drawer, isUnsaved, isLinkAsked, startNew }
    open.add(form)
    settle()
    return () => {
      open.delete(form)
      settle()
    }
  }, [drawer, isUnsaved, isLinkAsked, startNew])
}
