import { APIError, type Endpoint } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { LIMITS, WORDS } from "@/lib/photographs/limits"

/**
 * How many photographs are written again side by side. Each one's save keeps one of the store's ten connections to the
 * database, and opening it can take 15 seconds, so the rest of them wait here, before their save starts.
 */
const SIDE_BY_SIDE = 2

let onTheirWay = 0
const waiting: (() => void)[] = []

/** Waits for a place, and gives it back at the end. A photograph past the twelfth is refused, and doesn't wait. */
async function inTurn<Answer>(save: () => Promise<Answer>): Promise<Answer> {
  if (onTheirWay >= LIMITS.atATime) throw new APIError(WORDS.tooMany, 429, null, true)
  onTheirWay += 1
  try {
    if (onTheirWay > SIDE_BY_SIDE) await new Promise<void>((resolve) => waiting.push(resolve))
    return await save()
  } finally {
    onTheirWay -= 1
    waiting.shift()?.()
  }
}

const queued = (method: "post" | "patch", path: string): Endpoint => ({
  method,
  path,
  handler: async (req) => {
    const { endpoints } = req.payload.collections.media.config
    // Payload puts its own after this one.
    const own = (endpoints || []).findLast((each) => each.method === method && each.path === path)
    if (!own) throw new Error(`Payload saves no photograph at ${method} ${path} any more`)
    const isFile = req.headers.get("content-type")?.startsWith("multipart/")
    // A stranger takes up no place. Payload refuses them by itself.
    return isFile && (await adminOnly({ req }))
      ? inTurn(async () => own.handler(req))
      : own.handler(req)
  },
})

/** Payload's own ways to save a photograph, which take twelve at a time and no more (CAT-36). */
export const queuedUploads: Endpoint[] = [
  queued("post", "/"),
  queued("patch", "/:id"),
  queued("patch", "/"),
]
