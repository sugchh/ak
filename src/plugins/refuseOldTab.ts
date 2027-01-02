import {
  APIError,
  type CollectionBeforeOperationHook,
  type CollectionBeforeValidateHook,
  type GlobalBeforeOperationHook,
  type GlobalBeforeValidateHook,
  type PayloadRequest,
  type Plugin,
  type TypeWithID,
} from "payload"

import { labelIn } from "@/lib/data/label"
import { waitForDocument, waitForList, waitForSetting } from "@/lib/data/one-at-a-time"
import { NEVER, OPENED_AT } from "@/lib/opened-at"
import { isObject } from "@/utilities/is-object"

const refusal = (words: string) => new APIError(words, 409, null, true)

/**
 * One save at a time. So what the check below reads is what the save will replace. Whoever waits keeps a connection to
 * the database, so nobody waits who may not save at all: Payload refuses them next.
 */
const waitForTurn: CollectionBeforeOperationHook = async ({ args, collection, req }) => {
  // A change says what to save, and names the one document or what to find the many by. The store's own code gives both
  // names, and only one of them has something.
  if (!("data" in args) || !("id" in args || "where" in args)) return
  const { data, overrideAccess }: { data?: unknown; overrideAccess?: boolean | undefined } = args
  const may = overrideAccess || (await collection.access.update({ data, req }))
  if (!may) return
  if ("id" in args && args.id !== undefined) await waitForDocument(req, collection.slug, args.id)
  // Whoever may change their own alone, such as a shopper their carts, would hold up everybody else's.
  else if ("where" in args && may === true) await waitForList(req, collection.slug)
}
const waitForTurnOfSetting: GlobalBeforeOperationHook = async (asked) => {
  const { global, operation, overrideAccess, req } = asked
  if (operation !== "update") return
  if (overrideAccess || (await global.access.update({ req })))
    await waitForSetting(req, global.slug)
}

/** Whether the form that this save came from was opened on another state than the newest. */
function isOld(req: PayloadRequest, newest: unknown) {
  const openedAt = req.headers.get(OPENED_AT)
  return openedAt !== null && openedAt !== (newest ?? NEVER)
}

/** The save itself, and no other that one of its hooks makes, is the one that the form's header speaks of. */
const isAskedFor = ({ routeParams }: PayloadRequest, name: string, value: string | number) =>
  String(routeParams?.[name]) === String(value)

const refuseOldForm: CollectionBeforeValidateHook<TypeWithID & { updatedAt?: string }> = ({
  collection,
  context,
  operation,
  originalDoc,
  req,
}) => {
  if (operation !== "update" || !originalDoc || context["isRestoringVersion"]) return
  const isThis =
    isAskedFor(req, "collection", collection.slug) && isAskedFor(req, "id", originalDoc.id)
  if (isThis && isOld(req, originalDoc.updatedAt))
    throw refusal(
      `This ${labelIn(collection.labels.singular, req).toLowerCase()} changed in another tab. Reload to see it.`
    )
}
const refuseOldFormOfSetting: GlobalBeforeValidateHook = ({ global, originalDoc, req }) => {
  const savedAt: unknown = isObject(originalDoc) ? originalDoc["updatedAt"] : undefined
  if (!isAskedFor(req, "global", global.slug) || !isOld(req, savedAt)) return
  const name = labelIn(global.label, req) || global.slug
  throw refusal(`${name} changed in another tab. Reload to see the change.`)
}

/**
 * Refuses a save from a form that was opened before another save of the same thing (CAT-22 and CAT-50), in every list
 * and setting, so that one which a later step brings has it too. A save changes the whole document, and an old tab
 * would undo what the newer one saved. The form says which state it was opened on (lib/opened-at.ts), and keeps
 * what was typed in it. It stands after the plugins that bring lists.
 */
export const refuseOldTabPlugin: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) => ({
    ...collection,
    hooks: {
      ...collection.hooks,
      beforeOperation: [...(collection.hooks?.beforeOperation ?? []), waitForTurn],
      beforeValidate: [refuseOldForm, ...(collection.hooks?.beforeValidate ?? [])],
    },
  })),
  globals: (config.globals ?? []).map((global) => ({
    ...global,
    hooks: {
      ...global.hooks,
      beforeOperation: [...(global.hooks?.beforeOperation ?? []), waitForTurnOfSetting],
      beforeValidate: [refuseOldFormOfSetting, ...(global.hooks?.beforeValidate ?? [])],
    },
  })),
})
