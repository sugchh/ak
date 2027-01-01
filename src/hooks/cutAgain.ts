import type { CollectionBeforeOperationHook, File, PayloadRequest } from "payload"

import { adminOnly } from "@/access/adminOnly"
import type { Media } from "@/payload-types"

/** Where the form's edits of a picture are: what it is cut to, and its marked point. */
const EDITS = "uploadEdits"

const isFilled = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null
const shareOf = (value: unknown) => Math.min(Math.max(Number(value), 0), 100)

/**
 * Puts the marked point where it stands in the part that is cut out. The form gives both in shares of the whole
 * photograph, and Payload would take the point's for shares of the part.
 */
function pointInPart(edits: unknown) {
  if (!isFilled(edits) || !isFilled(edits["crop"]) || !isFilled(edits["focalPoint"])) return
  const { crop, focalPoint: point } = edits
  const along = (at: unknown, start: unknown, length: unknown) =>
    String(shareOf(((Number(at) - Number(start)) / Number(length)) * 100))
  edits["focalPoint"] = {
    x: along(point["x"], crop["x"], crop["width"]),
    y: along(point["y"], crop["y"], crop["height"]),
  }
}

/** A photograph's own file out of the bucket, or nothing while it is on the disk, where Payload finds it by itself. */
async function fileInBucket(doc: Media, req: PayloadRequest): Promise<File | undefined> {
  const [read] = req.payload.collections.media.config.upload.handlers ?? []
  const { filename, mimeType } = doc
  if (!read || !filename || !mimeType) return undefined
  const answer = await read(req, { doc, params: { collection: "media", filename } })
  if (!answer?.ok) throw new Error(`The bucket gave no ${filename}`)
  const data = Buffer.from(await answer.arrayBuffer())
  return { name: filename, data, mimetype: mimeType, size: data.length }
}

/**
 * Has Payload cut a photograph and its small copy round the marked point, where it wouldn't by itself (CAT-56).
 *
 * - It takes the point of a photograph that is cut for a place in the part that is left.
 * - It does so for a marked point that comes among the form's edits. One that comes in the data, as the form sends the
 *   old one at every save, it only writes down, and the copy would still be cut round the old one.
 * - It asks for a file that is in the bucket over the network, at the store's own address as the request names it,
 *   which it refuses on this machine and may not reach behind a proxy. So the file is handed to it.
 */
export const cutAgain: CollectionBeforeOperationHook = async ({
  args,
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- one of the words that it may hold is, and not the one read here
  operation,
  req,
}) => {
  if (operation === "create" || operation === "update") pointInPart(req.query[EDITS])
  if (operation !== "update" || req.file || !("id" in args && "data" in args)) return args
  if (!args.overrideAccess && !(await adminOnly({ req }))) return args
  const { id, data }: { id?: unknown; data: object } = args
  const point = "focalX" in data && "focalY" in data ? { x: data.focalX, y: data.focalY } : null
  if (typeof id !== "number" || !(req.query[EDITS] || point)) return args
  const doc = await req.payload.findByID({
    collection: "media",
    id,
    depth: 0,
    disableErrors: true,
    req,
  })
  if (!doc) return args
  // As text, as it comes from the form: Payload cuts nothing for a point that is the same as the one in the data.
  if (!req.query[EDITS] && point && (point.x !== doc.focalX || point.y !== doc.focalY))
    req.query[EDITS] = { focalPoint: { x: String(point.x), y: String(point.y) } }
  if (!req.query[EDITS]) return args
  const file = await fileInBucket(doc, req)
  if (!file) return args
  req.file = file
  // As in rewriteUpload: the storage package marks it.
  req.context = { ...req.context }
  return Object.assign(args, { overwriteExistingFiles: true })
}
