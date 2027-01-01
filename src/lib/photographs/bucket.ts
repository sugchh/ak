import { listInWords } from "../copy"

/** The bucket that photographs are kept in, at Cloudflare R2. */
export type Bucket = Readonly<{ endpoint: string; name: string; keyId: string; secret: string }>

const NAMES = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const
type Settings = Readonly<
  Partial<Record<(typeof NAMES)[number] | "FILE_STORAGE", string | undefined>>
>

/** An account's own address at R2, which names no bucket; or this machine's, where the tests have a stand-in. */
const ENDPOINT =
  /^(https:\/\/[0-9a-f]{32}(\.(eu|fedramp))?\.r2\.cloudflarestorage\.com\/?|http:\/\/127\.0\.0\.1:\d+\/s3)$/
/** The word that tells a development bucket from a live one: each of the live store's goes without it. */
const DEVELOPMENT = /(^|-)dev(elopment)?(-|$)/
const LIVE = /(^|-)prod(uction)?(-|$)|(^|-)live(-|$)/

/**
 * Where photographs are kept (CAT-37): the development bucket by its four settings, or null for the local disk. The
 * tests say FILE_STORAGE=local, which wins over all. Anything that could be the live store's stops the store, since a
 * mistake in one line of a .env would otherwise write into it, or delete from it.
 */
export function bucketOf(settings: Settings): Bucket | null {
  if (settings.FILE_STORAGE === "local") return null
  const [endpoint, name, keyId, secret] = NAMES.map((each) => settings[each]?.trim() ?? "")
  if (!endpoint || !name || !keyId || !secret) {
    const missing = NAMES.filter((each) => !settings[each]?.trim())
    if (missing.length === NAMES.length) return null
    throw new Error(
      `${listInWords(missing)} ${missing.length === 1 ? "has" : "have"} no value. Set all four, or none to keep photographs on this machine: ${listInWords([...NAMES])}.`
    )
  }
  if (!DEVELOPMENT.test(name) || LIVE.test(name))
    throw new Error(
      `S3_BUCKET is "${name}", whose name doesn't say that it is for development. This store takes a bucket with "dev" among its words alone, such as store-dev-media, so that it never touches the live store's.`
    )
  if (!ENDPOINT.test(endpoint))
    throw new Error(
      "S3_ENDPOINT is no address of an account at R2, which is https://, the account's 32 characters and .r2.cloudflarestorage.com, with nothing after it."
    )
  return { endpoint, name, keyId, secret }
}
