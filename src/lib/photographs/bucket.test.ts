// @vitest-environment node
import { describe, expect, it } from "vitest"

import { bucketOf } from "./bucket"

// CAT-37: where the store keeps its photographs, by its settings. tests/int/bucket.int.spec.ts keeps some there.

const DEVELOPMENT = {
  S3_ENDPOINT: "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com",
  S3_BUCKET: "store-dev-media",
  S3_ACCESS_KEY_ID: "an-id-not-for-production",
  S3_SECRET_ACCESS_KEY: "a-secret-not-for-production",
}

it("photographs go to the development bucket once all four settings are there", () => {
  expect(bucketOf(DEVELOPMENT)).toEqual({
    endpoint: DEVELOPMENT.S3_ENDPOINT,
    name: DEVELOPMENT.S3_BUCKET,
    keyId: DEVELOPMENT.S3_ACCESS_KEY_ID,
    secret: DEVELOPMENT.S3_SECRET_ACCESS_KEY,
  })
  for (const S3_BUCKET of ["store-dev-media", "dev-photographs", "ak-development"])
    expect(bucketOf({ ...DEVELOPMENT, S3_BUCKET })?.name).toBe(S3_BUCKET)
})

it("they stay on this machine's own disk without them, and in a test whatever they say", () => {
  expect(bucketOf({})).toBeNull()
  expect(bucketOf({ S3_ENDPOINT: "", S3_BUCKET: " " })).toBeNull()
  expect(bucketOf({ ...DEVELOPMENT, FILE_STORAGE: "local" })).toBeNull()
  expect(bucketOf({ FILE_STORAGE: "local", S3_BUCKET: "store-media-prod" })).toBeNull()
})

it("a part of the four stops the store, and says which are missing", () => {
  const { S3_BUCKET, S3_ENDPOINT } = DEVELOPMENT
  expect(() => bucketOf({ S3_BUCKET, S3_ENDPOINT })).toThrow(
    "S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY have no value"
  )
  expect(() => bucketOf({ S3_BUCKET })).toThrow(/Set all four, or none/)
})

// Made-up names, of the shapes that a live store's have. None is a real one.
describe("the live store's own", () => {
  it.each([
    "store-media-prod",
    "store-media",
    "store-backups",
    "store-backups-elsewhere",
    "store-rewind",
    "store-rewind-elsewhere",
    "store-dev-media-prod",
    "store-dev.live",
    "store-device-media",
  ])("bucket, or one whose name doesn't say that it is for development, is refused: %s", (name) => {
    expect(() => bucketOf({ ...DEVELOPMENT, S3_BUCKET: name })).toThrow(/^S3_BUCKET is .*dev/)
  })

  it.each([
    "https://media.example.com",
    "https://store-media-prod.0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com",
    "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/store-media-prod",
    "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com@media.example.com",
    "http://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com",
    "https://s3.ap-south-1.amazonaws.com",
    "media",
  ])("address, or any that is no account's at R2, is refused: %s", (S3_ENDPOINT) => {
    expect(() => bucketOf({ ...DEVELOPMENT, S3_ENDPOINT })).toThrow(/^S3_ENDPOINT /)
  })

  it("keys are in no message", () => {
    const say = () => bucketOf({ ...DEVELOPMENT, S3_BUCKET: "store-media-prod" })
    expect(say).toThrow()
    expect(say).not.toThrow(/not-for-production/)
  })
})
