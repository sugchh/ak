import configPromise from "@payload-config"
import { draftMode, headers } from "next/headers"
import { getPayload } from "payload"
import { cache } from "react"

import { checkRole } from "@/access/utilities"

/**
 * Whether the page is shown as its newest draft: in the admin panel's preview, to whoever is signed in to the panel
 * (CAT-61). The browser keeps the preview's own cookie after they have signed out, so that alone opens no draft.
 */
export const isDraftShown = cache(async (): Promise<boolean> => {
  const { isEnabled } = await draftMode()
  if (!isEnabled) return false
  const payload = await getPayload({ config: configPromise })
  const { user } = await payload.auth({ headers: await headers() })
  return checkRole(["admin"], user)
})
