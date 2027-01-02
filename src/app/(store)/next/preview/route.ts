import configPromise from "@payload-config"
import { draftMode } from "next/headers"
import { redirect } from "next/navigation"
import type { NextRequest } from "next/server"
import { getPayload } from "payload"
import { getSafeRedirect } from "payload/shared"

import { checkRole } from "@/access/utilities"

/** What the admin panel's preview asks for (utilities/generatePreviewPath.ts). */
export type PreviewSearchParams = {
  path: string
  previewSecret: string
}

const refuse = (words: string, status: number) => new Response(words, { status })
const NOT_ALLOWED = "You are not allowed to preview this page"

/** Opens a page as its newest draft, for the store owner who comes from the admin panel. No shopper sees one. */
export async function GET(request: NextRequest): Promise<Response> {
  const payload = await getPayload({ config: configPromise })
  const { searchParams } = request.nextUrl
  const path = searchParams.get("path")
  if (searchParams.get("previewSecret") !== process.env.PREVIEW_SECRET)
    return refuse(NOT_ALLOWED, 403)
  if (!path) return refuse("Insufficient search params", 404)
  const safePath = getSafeRedirect({ fallbackTo: "", redirectTo: path })
  if (!safePath) return refuse("This endpoint can only be used for relative previews", 500)

  const draft = await draftMode()
  try {
    const { user } = await payload.auth({ headers: request.headers })
    if (!checkRole(["admin"], user)) {
      draft.disable()
      return refuse(NOT_ALLOWED, 403)
    }
  } catch (error) {
    payload.logger.error({ err: error }, "Error verifying token for live preview")
    return refuse(NOT_ALLOWED, 403)
  }

  draft.enable()
  redirect(safePath)
}
