import type { CollectionBeforeOperationHook } from "payload"

/**
 * Has a photograph's small copy cut again when its marked point moves (CAT-56). Payload does so by itself for a point
 * that comes among the form's edits of the picture. One that comes in the data, it only writes down, and the copy would
 * still be cut round the old one. The form sends the old one there at every save.
 */
export const cutRoundPoint: CollectionBeforeOperationHook = async ({
  args,
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- one of the words that it may hold is, and not the one read here
  operation,
  req,
}) => {
  if (operation !== "update" || req.query["uploadEdits"] || !("id" in args && "data" in args))
    return
  const { id, data }: { id?: unknown; data: object } = args
  if (typeof id !== "number" || !("focalX" in data && "focalY" in data)) return
  const { focalX: x, focalY: y } = data
  const stored = await req.payload.findByID({
    collection: "media",
    id,
    depth: 0,
    disableErrors: true,
    req,
  })
  // As text, as it comes from the form: Payload cuts nothing for a point that is the same as the one in the data.
  if (stored && (stored.focalX !== x || stored.focalY !== y))
    req.query["uploadEdits"] = { focalPoint: { x: String(x), y: String(y) } }
}
