import { s3Storage } from "@payloadcms/storage-s3"

import { bucketOf } from "@/lib/photographs/bucket"

/** This store's own folder in the bucket, which the old store's development photographs share (CAT-37). */
const FOLDER = "ak-payload"

const bucket = bucketOf(process.env)

/**
 * Keeps photographs in the development bucket, or leaves them on the disk without its settings. The store itself hands
 * them out either way, at the same address, so a page and the resizer know nothing of the bucket, and it needs no
 * address of its own that the world can open.
 */
export const storagePlugin = s3Storage({
  enabled: bucket !== null,
  // So that the database's tables are the same with a bucket and without.
  alwaysInsertFields: true,
  bucket: bucket?.name ?? "",
  collections: {
    media: {
      prefix: FOLDER,
      generateFileURL: ({ filename }) => `/api/media/file/${encodeURIComponent(filename)}`,
    },
  },
  config: {
    region: "auto",
    forcePathStyle: true,
    ...(bucket && {
      endpoint: bucket.endpoint,
      credentials: { accessKeyId: bucket.keyId, secretAccessKey: bucket.secret },
    }),
    // R2 takes the checksum that Amazon's client adds by itself for an upload in parts alone.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  },
})
