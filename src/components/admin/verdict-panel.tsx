"use client"

import {
  useDocumentDrawer,
  useDocumentEvents,
  useDocumentInfo,
  useFormFields,
  useModal,
} from "@payloadcms/ui"
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useState,
  type ComponentProps,
} from "react"

import { tellLeft } from "@/components/admin/left-to-product"
import { openField } from "@/components/admin/open-field"
import { Reasons } from "@/components/admin/reasons"
import { TextButton } from "@/components/admin/text-button"
import { useAnswer } from "@/components/admin/use-answer"
import { useComeBack } from "@/components/admin/use-come-back"
import { LEAVABLE } from "@/lib/product"
import type { Named, Told, ToldOfProduct } from "@/lib/told"
import type { Place } from "@/lib/verdict"
import { isObject } from "@/utilities/is-object"
import { numberOf } from "@/utilities/number-of"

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
const isLeft = (value: unknown) =>
  isObject(value) && LEAVABLE.every((path) => isTextOrNull(value[path]))
const isTold = (value: unknown): value is ToldOfProduct =>
  isObject(value) &&
  typeof value["isShown"] === "boolean" &&
  isText(value["heading"]) &&
  isTextOrNull(value["more"]) &&
  areNamed(value["needs"]) &&
  areNamed(value["notes"]) &&
  isLeft(value["left"])

/**
 * What the store says of a product, asked again after whatever may change it: a save of this form, a save or a deletion
 * in a drawer over it, such as an option's, and what somebody did in another tab. `told` is undefined until the newest
 * question has its answer, so nobody reads an older state (CAT-11), and null when there is none.
 */
function useTold(product: number | undefined) {
  const { data, hasPublishedDoc } = useDocumentInfo()
  const { mostRecentUpdate } = useDocumentEvents()
  const { modalState } = useModal()
  const [again, askAgain] = useReducer((count: number) => count + 1, 0)
  // A deletion in a drawer tells nobody, and closes the drawer.
  const open = Object.values(modalState).filter((modal) => modal?.isOpen).length
  const about = useMemo(
    () => ({ data, hasPublishedDoc, mostRecentUpdate, open, again }),
    [data, hasPublishedDoc, mostRecentUpdate, open, again]
  )
  const { now: told, before } = useAnswer({
    path: product === undefined ? null : `/products/${product}/verdict`,
    isRight: isTold,
    about,
  })
  useComeBack(askAgain)
  // The fields of an option's form say what its product has (CAT-71).
  useEffect(() => {
    if (product !== undefined && told) tellLeft(product, told.left)
  }, [product, told])
  return { told, before, askAgain }
}

/** The form of an option or a photograph, over this one. It stays when its reason goes, until somebody closes it. */
function FormInDrawer({ place: { list, id } }: Readonly<{ place: Place }>) {
  const [DocumentDrawer, , { openDrawer }] = useDocumentDrawer({ collectionSlug: list, id })
  const open = useEffectEvent(openDrawer)
  useEffect(() => open(), [])
  return <DocumentDrawer />
}

/** What an option's own form lists: the option's reasons. Its product's form lists the others. */
function ofThisOption(told: Told, id: number) {
  const isOwn = ({ at }: Named) => at.list === "variants" && at.id === id
  // Its own form needs neither its name nor the way to itself.
  const own = (reasons: readonly Named[]) =>
    reasons.filter(isOwn).map((reason) => ({ ...reason, of: null, where: "" }))
  const needs = own(told.needs)
  return { needs, notes: own(told.notes), others: told.needs.length - needs.length }
}

/**
 * Whether shoppers see the product now, and what it still needs, at the top of its form's side column. In the form of
 * an option it says so of the option's product.
 */
export function VerdictPanel() {
  const { collectionSlug, id } = useDocumentInfo()
  const ofOption = useFormFields(([fields]) => fields["product"]?.value)
  const isOption = collectionSlug === "variants"
  const product = numberOf(isOption ? ofOption : id)
  const { told, before, askAgain } = useTold(product)
  const [drawer, setDrawer] = useState<Readonly<{ place: Place; count: number }> | null>(null)
  const open = (place: Place) => {
    openField(place)
    if (place.list !== collectionSlug || place.id !== Number(id))
      setDrawer((last) => ({ place, count: (last?.count ?? 0) + 1 }))
  }
  // The list stays in its place, paler, while the store is asked again. What shoppers see isn't said until it answers.
  const listed = told ?? before
  if (product === undefined) return null
  const toField: ComponentProps<typeof Reasons>["toField"] = ({ at }, words) => (
    <TextButton onPress={() => open(at)}>{words}</TextButton>
  )
  const { needs, notes, others } =
    listed && isOption
      ? ofThisOption(listed, Number(id))
      : { needs: listed?.needs ?? [], notes: listed?.notes ?? [], others: 0 }

  return (
    <section className="verdict" aria-busy={told === undefined} aria-label="What shoppers see">
      {told === undefined && <p className="verdict__asking">Asking the store what shoppers see…</p>}
      <div role="status">
        {told === null && (
          <p className="verdict__heading">The store didn’t say what shoppers see</p>
        )}
        {told && (
          <>
            <p
              className={`verdict__heading verdict__heading--${told.isShown ? "shown" : "hidden"}`}
            >
              {told.heading}
            </p>
            {told.more && !isOption && <p>{told.more}</p>}
          </>
        )}
      </div>
      {told === null ? (
        <p>
          <TextButton onPress={askAgain}>Ask again</TextButton>
        </p>
      ) : (
        <>
          {needs.length > 0 && <Reasons reasons={needs} toField={toField} />}
          {others > 0 && (
            <p>
              {others === 1 ? "One thing more is" : `${others} things more are`} needed, which the
              product’s own form lists.
            </p>
          )}
          {notes.length > 0 && (
            <>
              <p className="verdict__notes">Worth a look, though it hides nothing:</p>
              <Reasons reasons={notes} toField={toField} />
            </>
          )}
        </>
      )}
      {drawer && <FormInDrawer key={drawer.count} place={drawer.place} />}
    </section>
  )
}
