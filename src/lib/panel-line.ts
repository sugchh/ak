// What stands between the admin panel and the store, so that a failure reads in plain words there (CAT-33), and a save
// from an old tab is known for one (CAT-22). Payload's forms and lists each ask the store by the browser's own fetch,
// and show what its answer says, or what the browser's error says: "Failed to fetch".

import { NEVER, OPENED_AT } from "@/lib/opened-at"
import { isStoreAway } from "@/lib/patience"
import { isPageUnsaved } from "@/lib/unsaved"
import { fieldsIn, refusalIn } from "@/lib/panel-checks"
import { heardDraftRefusal, heardRefusal } from "@/lib/refused-fields"
import { isObject } from "@/utilities/is-object"

export const NOT_REACHED = "The store wasn’t reached. Check your connection, then try again."
/** What to do after it depends on what was pressed. */
export const SIGNED_OUT = "You’ve been signed out. Sign in again"
const THEN_SAVE = `${SIGNED_OUT}, then save.`
const THEN_TRY = `${SIGNED_OUT}, then try again.`
const THEN_SAVE_HERE = `${SIGNED_OUT} in another tab, then save here.`
const READ_FIRST = "Somebody else typed this. Read whose words they are first, then save."
/** What a list says over the reason, when none of its rows was changed. */
const NOTHING_CHANGED = "Nothing was changed."

const ME = "/api/users/me"
const RENEW = "/api/users/refresh-token"
/** Where somebody signs in or out. What the store says there is the answer. */
const SIGNING =
  /^\/api\/users\/(login|logout|me|forgot-password|reset-password|first-register|unlock)/

/**
 * Whether Payload sends somebody there by itself, since the session ran out or ended in another tab. Whoever is sent to
 * sign in by the store comes with the page that they asked for.
 */
const isPutOut = ({ pathname, searchParams }: URL) =>
  pathname === "/admin/logout-inactivity" ||
  (pathname === "/admin/login" && !searchParams.has("redirect"))

/**
 * Whether a page of the panel shows a customer's details: an account, an order, a cart, an address or a payment. What is
 * typed there isn't kept once the session has ended, since the page would stay for whoever uses the browser next.
 */
export const showsCustomer = (pathname: string) =>
  /^\/admin\/(account|collections\/(users|orders|carts|addresses|transactions))(\/|$)/.test(
    pathname
  )

/** What the panel remembers of a form, such as its closed rows. A save waits for it, and nobody presses for it. */
const REMEMBERED = /^\/api\/payload-preferences\//

/** What is asked of the store. */
type Asked = Readonly<{
  url: URL
  method: string
  headers: Headers
  /** What a form of Payload's sends, or undefined for any other request. */
  form: Record<string, unknown> | undefined
  isItself: boolean
}>

function formIn(body: BodyInit | null | undefined): Asked["form"] {
  const data = body instanceof FormData ? body.get("_payload") : null
  if (typeof data !== "string") return body instanceof FormData ? {} : undefined
  const parsed: unknown = JSON.parse(data)
  return isObject(parsed) ? parsed : {}
}
function read(input: RequestInfo | URL, init: RequestInit = {}): Asked {
  const url = new URL(input instanceof Request ? input.url : input, location.href)
  const method = (init.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase()
  const isItself = url.searchParams.get("autosave") === "true"
  return { url, method, headers: new Headers(init.headers), form: formIn(init.body), isItself }
}

/** Whether it changes one document of a list, or a setting, and not a new one or several. */
const isOfOne = ({ url, method }: Asked) =>
  (method === "PATCH" || method === "POST") &&
  /^\/api\/(globals\/[^/]+|[^/]+\/\d+)$/.test(url.pathname)

/** The forms that are open, by the address of their document: the state that each holds, as it says itself. */
const openForms = new Map<string, string>()
/** Says which state an open form holds, for the presses beside it that send no form, such as Unpublish. */
export function noteForm(address: string, updatedAt: string | undefined) {
  if (updatedAt === undefined) openForms.delete(address)
  else openForms.set(address, updatedAt)
}

/** An answer of the store's own, as whoever pressed reads it: a form, or a list with a row for each document. */
function answer({ url, form, method }: Asked, status: number, words: string) {
  const errors = [{ message: words }]
  const isOfSeveral = !form && method !== "POST" && /^\/api\/[^/]+$/.test(url.pathname)
  return Response.json(isOfSeveral ? { message: NOTHING_CHANGED, docs: [], errors } : { errors }, {
    status,
  })
}

/** What an answer says, for the panel's form to read it too. */
const bodyOf = (response: Response): Promise<unknown> =>
  response
    .clone()
    .json()
    .catch(() => null)
/** The words of an answer that says what went wrong, or undefined. */
const saidIn = async (response: Response) => refusalIn(await bodyOf(response))

/** The document that a save gives back. */
async function docIn(response: Response) {
  const body = await bodyOf(response)
  const doc = isObject(body) ? (body["doc"] ?? body["result"]) : undefined
  return isObject(doc) ? doc : {}
}
/** When it was saved. */
async function savedAt(response: Response) {
  const { updatedAt: at } = await docIn(response)
  return typeof at === "string" ? at : undefined
}

/**
 * Keeps which fields the store refused, before the form hears of it (lib/refused-fields.ts). They hold until what was
 * asked for is done: a draft that is saved meanwhile isn't published.
 */
async function noteRefused({ url: { pathname }, form }: Asked, response: Response) {
  if (!form) return
  const refused = response.ok ? [] : fieldsIn(await bodyOf(response))
  if (!response.ok && refused.length === 0) return
  if (response.ok || form["_status"] === "draft") heardDraftRefusal(pathname, refused, form)
  const isDraft = (response.ok ? await docIn(response) : form)["_status"] === "draft"
  if (!isDraft) heardRefusal(pathname, refused)
}

/**
 * What a server function answers, once all of it is here. Payload's form takes what the fields hold from its beginning,
 * and the parts that the store draws for them come last. Until those are here React draws nothing of the form anew, and
 * puts back each letter that somebody types.
 */
async function whole(response: Response) {
  await response.clone().arrayBuffer()
  return response
}

/** The router waits for a page. Its own page, given again, lets that one go (lib/offline.ts). */
const letGo = () => history.replaceState({ ...history.state, __NA: undefined }, "", location.href)
const never = new Promise<never>(() => {})

/**
 * Stands between the panel and `ask`, the browser's own fetch. `say` shows a message of its own, for what no form and
 * no list shows, and shows the same words once however often they are said. `isTheirs` says whether an account may save
 * what was typed here: it typed it itself, or has read who did.
 */
export function guardPanel(
  ask: typeof fetch,
  say: (words: string) => void,
  isTheirs: (account: unknown) => boolean
) {
  /** Who is signed in, as the store last said. */
  let session: unknown
  /** Whether a session has ended here. The next one may be somebody else's, and the forms of this one stay open. */
  let hasEnded = false
  /** The form's own saves, by the address of its document: the states that it has passed, and the newest. */
  const ownSaves = new Map<string, { passed: Set<string>; newest: string }>()

  /** The account that is signed in and may open the panel: null for none, and undefined when the store doesn't say. */
  async function accountNow(): Promise<unknown> {
    const response = await ask(ME, { credentials: "include" }).catch(() => null)
    if (!response?.ok) return undefined
    const me: unknown = await response.json()
    const user = isObject(me) ? me["user"] : undefined
    if (isObject(user) && Array.isArray(user["roles"]) && user["roles"].includes("admin"))
      return user["id"]
    hasEnded = true
    return null
  }
  const isSignedOut = async () => (await accountNow()) === null
  /** Why a form that was kept can't be saved yet, or undefined. The store itself refuses a save by nobody. */
  async function whyHeld() {
    const account = await accountNow()
    if (account === undefined) return NOT_REACHED
    if (account === null) return undefined
    if (!isTheirs(account)) return READ_FIRST
    hasEnded = false
    return undefined
  }

  /** What to say of an answer that refuses everything, or undefined for what it says itself. */
  async function refusalOf(asked: Asked, response: Response | null) {
    if (!response || isStoreAway(response.status)) return NOT_REACHED
    const isRefused = response.status === 401 || response.status === 403
    if (!isRefused || SIGNING.test(asked.url.pathname)) return undefined
    return (await isSignedOut()) ? (asked.form ? THEN_SAVE : THEN_TRY) : undefined
  }

  /** The state that the form was opened on, or that its own last save left, which it may not have heard of yet. */
  function openedAt({ url: { pathname }, form }: Asked) {
    const at = form ? form["updatedAt"] : openForms.get(pathname)
    const none = form && pathname.startsWith("/api/globals/") ? NEVER : undefined
    const opened = typeof at === "string" ? at : none
    const own = ownSaves.get(pathname)
    return opened !== undefined && own?.passed.has(opened) ? own.newest : opened
  }

  /** Asks for a longer session. Without one the panel would leave the form for a page that says so. */
  async function renew(send: () => Promise<Response>) {
    const response = await send().catch(() => null)
    if (response?.ok) {
      session = await response.clone().json()
      return response
    }
    if (response && !isStoreAway(response.status) && (await isSignedOut())) {
      if (showsCustomer(location.pathname)) return response
      say(THEN_SAVE)
    }
    return isObject(session)
      ? Response.json(session)
      : (response ?? Promise.reject(new Error(NOT_REACHED)))
  }

  /** Opens a page of the panel, such as the next rows of a list. */
  async function open({ url }: Asked, send: () => Promise<Response>) {
    if (isPutOut(url) && isPageUnsaved() && !showsCustomer(location.pathname)) {
      // The form would be gone, with what was typed in it (CAT-21).
      hasEnded = true
      say(THEN_SAVE_HERE)
      letGo()
      return never
    }
    // The store sends whoever isn't signed in here, with the page that they asked for.
    if (url.pathname === "/admin/login" && url.searchParams.has("redirect")) say(THEN_TRY)
    const response = await send().catch(() => null)
    if (response && !isStoreAway(response.status)) return response
    // The router would hand the page to the browser, whose own error page takes the place of the form.
    say(NOT_REACHED)
    letGo()
    return never
  }

  /** The save of each document that is on its way. */
  const onTheWay = new Map<string, Promise<unknown>>()
  /**
   * Has a save wait for the form's save before it. Payload's Publish can be pressed while a draft still saves itself,
   * and would be refused for an old form's: that draft is newer than what the form has heard of.
   */
  async function inTurn(asked: Asked, send: (headers?: Headers) => Promise<Response>) {
    const { pathname } = asked.url
    const before = onTheWay.get(pathname)
    const save = (async () => {
      await before
      return press(asked, send)
    })()
    const end = save.then(
      () => undefined,
      () => undefined
    )
    onTheWay.set(pathname, end)
    return save
  }

  async function press(asked: Asked, send: (headers?: Headers) => Promise<Response>) {
    const { url, method, headers, form, isItself } = asked
    const held = form && hasEnded && !SIGNING.test(url.pathname) ? await whyHeld() : undefined
    if (held) {
      const status = held === NOT_REACHED ? 503 : 409
      if (!isItself) return answer(asked, status, held)
      // Whose words they are is asked by a question of its own.
      if (held === NOT_REACHED) say(held)
      return Response.json({ errors: [] }, { status })
    }
    const isOne = isOfOne(asked)
    const opened = isOne ? openedAt(asked) : undefined
    if (opened !== undefined) headers.set(OPENED_AT, opened)
    const response = await send(headers).catch(() => null)
    const refusal = await refusalOf(asked, response)
    const status = response && refusal !== NOT_REACHED ? response.status : 503
    if (isItself && (refusal || status === 409)) {
      // It tries again at each pause, and would say so each time anew.
      say(refusal ?? (response && (await saidIn(response))) ?? NOT_REACHED)
      return Response.json({ errors: [] }, { status })
    }
    // The page of a version says only that there was a problem.
    if (method === "POST" && /\/versions\/\d+$/.test(url.pathname) && !response?.ok)
      say(refusal ?? (response && (await saidIn(response))) ?? NOT_REACHED)
    if (refusal) return answer(asked, status, refusal)
    if (!response) throw new Error(NOT_REACHED)
    await noteRefused(asked, response)
    const newest = isOne && response.ok ? await savedAt(response) : undefined
    if (newest !== undefined && opened !== undefined) {
      const own = ownSaves.get(url.pathname)
      const passed = new Set([...(own?.newest === opened ? own.passed : []), opened])
      ownSaves.set(url.pathname, { passed, newest })
    }
    return response
  }

  const guarded: typeof fetch = async (input, init) => {
    const asked = read(input, init)
    const { url, method, headers } = asked
    const send = (own?: Headers) => ask(input, own ? { ...init, headers: own } : init)
    if (url.origin !== location.origin) return send()
    if (headers.has("rsc")) {
      const isAhead = [...headers.keys()].some((name) => /^next-router-.*prefetch$/.test(name))
      return isAhead ? send() : open(asked, send)
    }
    if (headers.has("next-action")) return whole(await send())
    if (!url.pathname.startsWith("/api/")) return send()
    if (url.pathname === RENEW) return renew(() => send())
    if (method === "GET") {
      try {
        const response = await send()
        if (url.pathname === ME && response.ok) session = await response.clone().json()
        return response
      } catch (error) {
        // Payload waits for this one for ever once it fails, and every later save of the form with it.
        if (REMEMBERED.test(url.pathname)) return answer(asked, 503, NOT_REACHED)
        if (!init?.signal?.aborted) say(NOT_REACHED)
        throw error
      }
    }
    return isOfOne(asked) ? inTurn(asked, send) : press(asked, send)
  }
  return { fetch: guarded, accountNow, hasEnded: () => hasEnded }
}
export type PanelLine = ReturnType<typeof guardPanel>
