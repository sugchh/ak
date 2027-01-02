// The settings of the two places where the store is tested (DEV-13 and DEV-30): the tests on Postgres,
// and the browser's. None is a real key, and none is this machine's.

/** The test databases' server, a container of its own: docker-compose.yml's `test-postgres`. */
export const POSTGRES = "postgres://ak-test:ak_test_only@127.0.0.1:5446"

/** The development database's port, which the sandbox refuses: docker-compose.yml's `postgres`. */
export const DEVELOPMENT_POSTGRES_PORT = 5445

/** Where the browser's store answers, beside the 3000 of `pnpm dev`. */
export const STORE = "http://localhost:3200"

/** The name of its database, on that server. Two stores can't share a port, so the port names it. */
export const STORE_DATABASE = `ak_e2e_${new URL(STORE).port}`

/** The port that the browser's store holds from its first step to its end, so that a second one stops. */
export const STORE_LOCK_PORT = 3201

/** Where the browser's store finds the fake services. The tests on Postgres start their own. */
export const FAKES = "http://127.0.0.1:4110"

/**
 * The services whose package takes no other address, by their host: the name of each one's fake. The sandbox sends
 * their calls to it. There is none yet, and Razorpay may be the first, at step 11.
 */
export const FAKED = new Map()

/** Chromium's switch for a browser that finds no other host than this machine. */
export const STAYS_HERE =
  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"

/** A made-up key for each setting that holds one. A service that joins the store adds its own here. */
export const KEYS = {
  PAYLOAD_SECRET: "payload-secret-not-for-production",
  PREVIEW_SECRET: "preview-secret-not-for-production",
  // The store takes no bucket with "production" among its words (src/lib/photographs/bucket.ts).
  S3_BUCKET: "ak-dev-not_for_production",
  S3_ACCESS_KEY_ID: "access-key-not-for-production",
  S3_SECRET_ACCESS_KEY: "secret-key-not-for-production",
}

/**
 * What every test has beside the keys. The tests keep their photographs on the disk, whatever bucket is named (CAT-37).
 * The one file that is about the bucket takes this away, and names the fake's address (tests/int/bucket.int.spec.ts).
 */
export const CHOICES = { FILE_STORAGE: "local" }
