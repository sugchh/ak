import sharp, { type Region, type SharpInput, type SharpOptions } from "sharp"

import { LIMITS } from "./limits"

/**
 * sharp as Payload uses it, to cut a photograph and to make its small copy. What Payload opens has been written again
 * already (rewrite.ts), so this one leaves the photograph's own file as good as it is.
 *
 * - Payload writes a WebP again each time it opens one, in case it moves. Each time would take a little more of its
 *   detail, also when only its marked point moves. So a picture that nobody cut gives back its own bytes.
 * - What is cut keeps the quality that the store gives a photograph.
 * - A copy is a JPEG, which is black wherever the photograph is see-through, unless it has another ground.
 */
export function sharpForPayload(input?: SharpInput, options?: SharpOptions) {
  const picture = sharp(input, { ...options, limitInputPixels: LIMITS.pixels })
    .timeout({ seconds: LIMITS.seconds })
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4", force: false })
    .webp({ quality: 90, force: false })
  const clone = picture.clone.bind(picture)
  const extract = picture.extract.bind(picture)
  const toBuffer = picture.toBuffer.bind(picture)
  return Object.assign(picture, {
    clone: () => clone().flatten({ background: "white" }),
    extract: (region: Region) => {
      Object.assign(picture, { toBuffer })
      return extract(region)
    },
    ...(Buffer.isBuffer(input) && {
      toBuffer: async () => {
        const { width, height, format } = await picture.metadata()
        return { data: input, info: { width, height, format, size: input.length } }
      },
    }),
  })
}
