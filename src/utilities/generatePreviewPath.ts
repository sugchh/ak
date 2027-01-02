import type { PreviewSearchParams } from "@/app/(store)/next/preview/route"
import type { PayloadRequest } from "payload"

import { addressIn, type Moving } from "@/lib/folders"

type Props = {
  collection: "pages" | Moving
  /** As the form holds it, so it may be missing. */
  slug: unknown
  req: PayloadRequest
}

export const generatePreviewPath = ({ collection, slug }: Props) => {
  if (typeof slug !== "string") {
    return null
  }

  // Encode to support slugs with special characters
  const encodedSlug = encodeURIComponent(slug)

  const encodedParams = new URLSearchParams({
    path: collection === "pages" ? `/${encodedSlug}` : addressIn(collection, encodedSlug),
    previewSecret: process.env.PREVIEW_SECRET || "",
  } satisfies PreviewSearchParams)

  const url = `/next/preview?${encodedParams.toString()}`

  return url
}
