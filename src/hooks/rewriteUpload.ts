import { ValidationError, type CollectionBeforeOperationHook } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { RefusedPhotograph, rewritePhotograph } from "@/lib/photographs/rewrite"

/**
 * Writes a photograph again before anything else of Payload's reads it, or refuses it beside the form's file (CAT-36).
 * Each way to add one comes through here: the admin panel, Payload's API and the store's own code.
 */
export const rewriteUpload: CollectionBeforeOperationHook = async ({
  args,
  collection,
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- one of the words that it may hold is, and not the two read here
  operation,
  req,
}) => {
  if (!req.file || (operation !== "create" && operation !== "update")) return args
  // Payload asks who it is only after this hook, and refuses a stranger then. Nothing of theirs is opened.
  if (!args.overrideAccess && !(await adminOnly({ req }))) return args
  // Payload's storage package marks the context while it works, so as not to keep a file twice, and can leave the mark on
  // the object that its caller handed in. Of several photographs added with one object, it would keep the first alone.
  req.context = { ...req.context }
  const { name, data } = req.file
  try {
    const { bytes, type, name: kept } = await rewritePhotograph({ name, bytes: data })
    req.file = { name: kept, data: bytes, mimetype: type, size: bytes.length }
  } catch (error) {
    if (!(error instanceof RefusedPhotograph)) throw error
    throw new ValidationError({
      collection: collection.slug,
      errors: [{ path: "file", message: error.message }],
      req,
    })
  }
  return args
}
