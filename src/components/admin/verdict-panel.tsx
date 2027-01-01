"use client"

import {
  useConfig,
  useDocumentDrawer,
  useDocumentEvents,
  useDocumentInfo,
  useFormFields,
  useModal,
} from "@payloadcms/ui"
import { useEffect, useMemo, useReducer, useState } from "react"

import { openField } from "@/components/admin/open-field"
import type { Named, Told } from "@/lib/told"
import { isObject } from "@/utilities/deepMerge"

import "./verdict.css"

const isText = (value: unknown) => typeof value === "string"
const isTextOrNull = (value: unknown) => value === null || isText(value)
const isNamed = (value: unknown): value is Named =>
  isObject(value) &&
  isTextOrNull(value["of"]) &&
  isText(value["label"]) &&
  isText(value["where"]) &&
  isText(value["says"]) &&
  isObject(value["at"]) &&
  ["products", "variants", "media"].includes(String(value["at"]["list"])) &&
  typeof value["at"]["id"] === "number" &&
  isText(value["at"]["path"])
const areNamed = (value: unknown) => Array.isArray(value) && value.every(isNamed)
const isTold = (value: unknown): value is Told =>
  isObject(value) &&
  typeof value["isShown"] === "boolean" &&
  isText(value["heading"]) &&
  isTextOrNull(value["more"]) &&
  areNamed(value["needs"]) &&
  areNamed(value["notes"])

/** Asks the store for what shoppers see of a product. It gives nothing when the store isn't reached, or refuses. */
async function ask(address: string, signal: AbortSignal): Promise<Told | null> {
  try {
    const answer = await fetch(address, { credentials: "include", signal })
    const told: unknown = answer.ok ? await answer.json() : null
    return isTold(told) ? told : null
  } catch {
    return null
  }
}

/**
 * What the store says of a product, asked again after whatever may change it: a save of this form, a save or a deletion
 * in a drawer over it, such as an option's, and what somebody did in another tab. `told` is undefined until the newest
 * question has its answer, so nobody reads an older state (CAT-11), and null when there is none.
 */
function useTold(product: number | null) {
  const { config } = useConfig()
  const { data, hasPublishedDoc } = useDocumentInfo()
  const { mostRecentUpdate } = useDocumentEvents()
  const { modalState } = useModal()
  const [again, askAgain] = useReducer((count: number) => count + 1, 0)
  // A deletion in a drawer tells nobody, and closes the drawer.
  const open = Object.values(modalState).filter((modal) => modal?.isOpen).length
  const question = useMemo(
    () => ({ product, data, hasPublishedDoc, mostRecentUpdate, open, again }),
    [product, data, hasPublishedDoc, mostRecentUpdate, open, again]
  )
  const [answer, setAnswer] = useState<{ question: object; told: Told | null } | null>(null)
  const list = `${config.serverURL}${config.routes.api}/products`

  useEffect(() => {
    if (question.product === null) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)])
    void ask(`${list}/${question.product}/verdict`, signal).then((told) => {
      if (!controller.signal.aborted) setAnswer({ question, told })
    })
    return () => controller.abort()
  }, [question, list])
  useEffect(() => {
    const isBack = () => {
      if (document.visibilityState === "visible") askAgain()
    }
    window.addEventListener("focus", isBack)
    document.addEventListener("visibilitychange", isBack)
    return () => {
      window.removeEventListener("focus", isBack)
      document.removeEventListener("visibilitychange", isBack)
    }
  }, [])

  return {
    told: answer?.question === question ? answer.told : undefined,
    /** What was true at the question before. */
    before: answer?.told ?? null,
    askAgain,
  }
}

/** One reason: what it is about, and what is wrong. A press opens the field, in a drawer when it is another form's. */
function ReasonButton({ reason }: Readonly<{ reason: Named }>) {
  const { of, label, where, says, at } = reason
  const { collectionSlug, id } = useDocumentInfo()
  const isHere = at.list === collectionSlug && at.id === Number(id)
  const [DocumentDrawer, , { openDrawer }] = useDocumentDrawer({
    collectionSlug: at.list,
    id: at.id,
  })
  return (
    <li>
      <button
        type="button"
        className="verdict__reason"
        onClick={() => {
          openField(at)
          if (!isHere) openDrawer()
        }}
      >
        <span>
          {of && `${of}, `}
          <strong>{label}</strong>: {says}
        </span>
        {where && <span className="verdict__where">{where}</span>}
      </button>
      {!isHere && <DocumentDrawer />}
    </li>
  )
}

const Reasons = ({ reasons }: Readonly<{ reasons: readonly Named[] }>) => (
  <ul className="verdict__reasons">
    {reasons.map((reason) => (
      <ReasonButton
        key={`${reason.at.list} ${reason.at.id} ${reason.at.path} ${reason.says}`}
        reason={reason}
      />
    ))}
  </ul>
)

/** What an option's own form lists: the option's reasons. Its product's form lists the others. */
function ofThisOption(told: Told, id: number) {
  const isOwn = ({ at }: Named) => at.list === "variants" && at.id === id
  const others = told.needs.filter((reason) => !isOwn(reason)).length
  return { needs: told.needs.filter(isOwn), notes: told.notes.filter(isOwn), others }
}

/**
 * Whether shoppers see the product now, and what it still needs, at the top of its form's side column. In the form of
 * an option it says so of the option's product.
 */
export function VerdictPanel() {
  const { collectionSlug, id } = useDocumentInfo()
  const ofOption = useFormFields(([fields]) => fields["product"]?.value)
  const isOption = collectionSlug === "variants"
  const named = Number(isOption ? ofOption : id)
  const product = Number.isInteger(named) && named > 0 ? named : null
  const { told, before, askAgain } = useTold(product)
  const shown = told ?? before
  if (product === null || (!shown && told === undefined)) return null
  const { needs, notes, others } =
    shown && isOption
      ? ofThisOption(shown, Number(id))
      : { needs: shown?.needs ?? [], notes: shown?.notes ?? [], others: 0 }

  return (
    <section
      className={`verdict ${told === undefined ? "verdict--asking" : ""}`}
      aria-busy={told === undefined}
      aria-label="What shoppers see"
    >
      {told === null ? (
        <div role="status">
          <p className="verdict__heading">The store didn’t say what shoppers see</p>
          <button type="button" className="verdict__again" onClick={askAgain}>
            Ask again
          </button>
        </div>
      ) : (
        shown && (
          <>
            <div role="status">
              <p
                className={`verdict__heading verdict__heading--${shown.isShown ? "shown" : "hidden"}`}
              >
                {shown.heading}
              </p>
              {shown.more && !isOption && <p>{shown.more}</p>}
            </div>
            {needs.length > 0 && <Reasons reasons={needs} />}
            {others > 0 && (
              <p>
                {others === 1 ? "One thing more is" : `${others} things more are`} needed, which the
                product’s own form lists.
              </p>
            )}
            {notes.length > 0 && (
              <>
                <p className="verdict__notes">Worth a look, though it hides nothing:</p>
                <Reasons reasons={notes} />
              </>
            )}
          </>
        )
      )}
    </section>
  )
}
