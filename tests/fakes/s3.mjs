// A stand-in for Cloudflare R2, where photographs are kept (CAT-37). It answers as the S3 API does, by Amazon's "Amazon
// S3 API Reference" (PutObject, GetObject, HeadObject, DeleteObject, ListObjectsV2 and its error answers), and
// refuses what R2's "S3 API compatibility" page says that R2 doesn't take. The real one needs keys, which no test has:
// scripts/check-bucket.ts tries it with the store owner's.
import { createHash } from "node:crypto"
import { buffer } from "node:stream/consumers"

import { KEYS } from "../stack/settings.mjs"

const xml = (response, status, body) => {
  response.writeHead(status, { "content-type": "application/xml" })
  response.end(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`)
}
const refuse = (response, status, code, message) =>
  xml(response, status, `<Error><Code>${code}</Code><Message>${message}</Message></Error>`)

/** The bytes that a Range header asks for, as [first, last], or null for the whole file. */
function rangeOf(header, size) {
  const [, first, last] = /^bytes=(\d+)-(\d*)$/.exec(header ?? "") ?? []
  return first === undefined
    ? null
    : [Number(first), Math.min(last ? Number(last) : size - 1, size - 1)]
}

/** Keeps its files for as long as it runs, each under its bucket and its key. */
export function s3Fake() {
  const files = new Map()
  return async (request, response, url) => {
    // The address is /s3/<bucket>/<key>, as a client asks that is told to put the bucket in the path.
    const [, , bucket, ...rest] = url.pathname.split("/")
    const key = decodeURIComponent(rest.join("/"))
    const { headers, method } = request
    const signed = /^AWS4-HMAC-SHA256 Credential=([^/]+)\/\d{8}\/auto\/s3\/aws4_request,/
    const [, keyId] = signed.exec(headers.authorization) ?? []
    if (keyId !== KEYS.S3_ACCESS_KEY_ID)
      return refuse(response, 403, "AccessDenied", "Access Denied")
    // A file with this in its name is one that the bucket fails to delete, for a case about that.
    if (method === "DELETE" && key.includes("stuck"))
      return refuse(
        response,
        500,
        "InternalError",
        "We encountered an internal error. Please try again."
      )
    if (headers["x-amz-acl"])
      return refuse(
        response,
        501,
        "NotImplemented",
        "Header 'x-amz-acl' with value is not implemented"
      )

    if (method === "GET" && url.searchParams.get("list-type") === "2") {
      const start = `${bucket}/${url.searchParams.get("prefix") ?? ""}`
      const found = [...files].filter(([name]) => name.startsWith(start))
      const list = found.map(
        ([name, { bytes }]) =>
          `<Contents><Key>${name.slice(bucket.length + 1)}</Key><Size>${bytes.length}</Size></Contents>`
      )
      return xml(
        response,
        200,
        `<ListBucketResult><Name>${bucket}</Name><KeyCount>${found.length}</KeyCount><IsTruncated>false</IsTruncated>${list.join("")}</ListBucketResult>`
      )
    }

    const name = `${bucket}/${key}`
    if (method === "PUT") {
      const bytes = await buffer(request)
      const etag = `"${createHash("md5").update(bytes).digest("hex")}"`
      files.set(name, { bytes, etag, type: headers["content-type"] ?? "binary/octet-stream" })
      response.writeHead(200, { etag })
      return response.end()
    }
    if (method === "DELETE") {
      files.delete(name)
      response.writeHead(204)
      return response.end()
    }
    const file = files.get(name)
    if (!file) {
      // The answer to a HEAD has no body, so it has no code either.
      if (method !== "HEAD")
        return refuse(response, 404, "NoSuchKey", "The specified key does not exist.")
      response.writeHead(404)
      return response.end()
    }
    const { bytes, etag, type } = file
    const range = rangeOf(headers.range, bytes.length)
    const sent = range ? bytes.subarray(range[0], range[1] + 1) : bytes
    response.writeHead(range ? 206 : 200, {
      "accept-ranges": "bytes",
      "content-length": sent.length,
      "content-type": type,
      etag,
      ...(range && { "content-range": `bytes ${range[0]}-${range[1]}/${bytes.length}` }),
    })
    return response.end(method === "HEAD" ? undefined : sent)
  }
}
