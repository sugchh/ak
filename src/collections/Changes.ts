import { Forbidden, NotFound, type CollectionConfig, type Endpoint } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { nobody } from "@/access/nobody"
import { checkRole } from "@/access/utilities"
import { recordedFieldsOf } from "@/plugins/recordChanges"

/** Who changed something last, and when. */
export type LastChange = Readonly<{ by: string; at: string }>

/** Answers with the last change of each field of one document, or of a setting, for the form that shows them. */
const last: Endpoint = {
  path: "/last",
  method: "get",
  handler: async (req) => {
    if (!checkRole(["admin"], req.user)) throw new Forbidden(req.t)
    const { of, document = null } = req.query
    if (typeof of !== "string") throw new NotFound(req.t)
    const found = await Promise.all(
      recordedFieldsOf(req.payload.config, of).map(async (field) => {
        const isOfIt = [{ of: { equals: of } }, { document: { equals: document } }]
        const { docs } = await req.payload.find({
          collection: "changes",
          limit: 1,
          pagination: false,
          sort: "-id",
          where: { and: [...isOfIt, { field: { equals: field } }] },
        })
        return docs.map(({ by, createdAt: at }): [string, LastChange] => [field, { by, at }])
      })
    )
    return Response.json(Object.fromEntries(found.flat()))
  },
}

/**
 * Each change of a price, a count or a Business detail, with who made it (CAT-49). plugins/recordChanges.ts writes
 * them, and says which fields they are of.
 */
export const Changes: CollectionConfig = {
  slug: "changes",
  access: { create: nobody, delete: nobody, read: adminOnly, update: nobody },
  admin: { hidden: true },
  endpoints: [last],
  fields: [
    // The list or the setting, the document's number in a list, and the field's path in it.
    { name: "of", type: "text", required: true },
    { name: "document", type: "text" },
    { name: "field", type: "text", required: true },
    // By name, so that it stays once the account is gone.
    { name: "by", type: "text", required: true },
  ],
  indexes: [{ fields: ["of", "document", "field"] }],
}
