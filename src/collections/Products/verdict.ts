import {
  Forbidden,
  NotFound,
  type CollectionConfig,
  type Endpoint,
  type PayloadHandler,
  type UIField,
} from "payload"

import { checkRole } from "@/access/utilities"
import { afterSaveOf, toldOf } from "@/lib/data/told"

// Whether shoppers can see a product, as the admin panel says it: in the message of each save, in the form's panel, in
// the list's column, and in the list of those that are hidden (CAT-10 to CAT-13). lib/verdict.ts holds the rules.

/** The panel at the top of the form's side column, and the list's column. */
export const verdict: UIField = {
  name: "verdict",
  type: "ui",
  label: "Shoppers see it",
  admin: {
    position: "sidebar",
    components: {
      Cell: "@/components/admin/verdict-cell#VerdictCell",
      Field: "@/components/admin/verdict-panel#VerdictPanel",
    },
  },
}

/** The same panel in the form of an option. */
export const verdictOfOption: UIField = {
  ...verdict,
  admin: {
    position: "sidebar",
    components: { Field: "@/components/admin/verdict-panel#VerdictPanel" },
    disableListColumn: true,
  },
}

/** The list of the products that are hidden from the store, and the ways to it above the list of them all. */
export const withHiddenProducts = (
  components: NonNullable<CollectionConfig["admin"]>["components"]
) => ({
  ...components,
  beforeListTable: [
    ...(components?.beforeListTable ?? []),
    "@/components/admin/list-ways#ListWays",
  ],
  views: {
    ...components?.views,
    hidden: {
      Component: "@/components/admin/hidden-products#HiddenProducts",
      path: "/hidden" as const,
      exact: true,
    },
  },
})

/** Answers the form's panel, which asks again after each change. */
const tellVerdict: Endpoint = {
  method: "get",
  path: "/:id/verdict",
  handler: async (req) => {
    if (!checkRole(["admin"], req.user)) throw new Forbidden(req.t)
    const id = Number(req.routeParams?.["id"])
    // Postgres counts its products with such a number.
    const told = Number.isInteger(id) && id > 0 && id < 2 ** 31 ? await toldOf(req, id) : null
    if (!told) throw new NotFound(req.t)
    return Response.json(told, { headers: { "Cache-Control": "no-store" } })
  },
}

type Saved = Parameters<typeof afterSaveOf>[1]
const isSaved = (answer: unknown): answer is { doc: Saved; message: string } =>
  typeof answer === "object" &&
  answer !== null &&
  "doc" in answer &&
  typeof answer.doc === "object" &&
  answer.doc !== null &&
  "id" in answer.doc &&
  typeof answer.doc.id === "number"

/** Payload's own answer to a request of a list: the last of its endpoints for it, since the store's own stand first. */
const payloadsOwn =
  (list: "products" | "variants", method: Endpoint["method"], path: string): PayloadHandler =>
  (req) => {
    const endpoints = req.payload.collections[list].config.endpoints || []
    const own = endpoints.findLast((each) => each.method === method && each.path === path)
    if (!own) throw new Error(`Payload answers ${method} ${path} another way now`)
    return own.handler(req)
  }

/**
 * Saves as Payload does, and says what shoppers now see in place of "Updated successfully." A form that saves itself as
 * a draft says nothing, so it needs no other words.
 */
const saving = (
  list: "products" | "variants",
  method: "patch" | "post",
  path: string
): Endpoint => {
  const save = payloadsOwn(list, method, path)
  return {
    method,
    path,
    handler: async (req) => {
      const answer = await save(req)
      if (!answer.ok || req.query["autosave"] === "true") return answer
      const body: unknown = await answer.json()
      const message = isSaved(body) ? await afterSaveOf(req, body.doc) : null
      const { status, headers } = answer
      return Response.json(isSaved(body) && message ? { ...body, message } : body, {
        status,
        headers,
      })
    },
  }
}

const savesOf = (list: "products" | "variants") => [
  saving(list, "patch", "/:id"),
  saving(list, "post", "/"),
]
export const productEndpoints: Endpoint[] = [tellVerdict, ...savesOf("products")]
export const optionEndpoints: Endpoint[] = savesOf("variants")
