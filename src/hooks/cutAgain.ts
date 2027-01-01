import type { CollectionBeforeOperationHook, File, PayloadRequest } from "payload"

import { adminOnly } from "@/access/adminOnly"
import type { Media } from "@/payload-types"

/** Where the form's edits of a picture are: what it is cut to, and its marked point. */
const EDITS = "uploadEdits"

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
 * Has Payload cut a photograph and its small copy again, where it wouldn't by itself (CAT-56).
 *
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
  return Object.assign(args, { overwriteExistingFiles: true })
}
