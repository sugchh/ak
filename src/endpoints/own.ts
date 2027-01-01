import {
  Forbidden,
  type CollectionSlug,
  type Endpoint,
  type PayloadHandler,
  type PayloadRequest,
} from "payload"

import { checkRole } from "@/access/utilities"

/** What an endpoint answers whoever runs the store, and refuses everybody else. */
export const forOwner =
  (handler: PayloadHandler): PayloadHandler =>
  (req) => {
    if (!checkRole(["admin"], req.user)) throw new Forbidden(req.t)
    return handler(req)
  }

/** Payload's own answer to a request of a list: the last of its endpoints for it, since the store's own stand first. */
export const payloadsOwn =
  (list: CollectionSlug, method: Endpoint["method"], path: string): PayloadHandler =>
  (req: PayloadRequest) => {
    const endpoints = req.payload.collections[list].config.endpoints || []
    const own = endpoints.findLast((each) => each.method === method && each.path === path)
    if (!own) throw new Error(`Payload answers ${method} ${path} of ${list} another way now`)
    return own.handler(req)
  }
