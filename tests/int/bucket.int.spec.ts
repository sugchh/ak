import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { promisify } from "node:util"

import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import sharp from "sharp"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { DELETE, GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"
import type { Media } from "@/payload-types"
import { addCatalogue } from "@/seed/add-catalogue"

import { STORE } from "../stack/settings.mjs"
import { discAt, fromPhone } from "../stack/uploads"
import { call } from "./call"
import { upload } from "./upload"

// The store with the development bucket's settings (CAT-37): Payload's own storage package and Amazon's client, as they
// run for the store owner, against a fake that answers as S3 and R2 do (tests/fakes/s3.mjs).

// Before the store reads them: its settings are read as its config is.
vi.hoisted(() => {
  delete process.env.FILE_STORAGE
  process.env.S3_ENDPOINT = `${process.env.FAKES}/s3`
  process.env.S3_BUCKET = `ak-dev-${process.pid}-${Date.now()}`
})
// No page is drawn here, so there is none to draw again.
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

let payload: Payload
let token: string
beforeAll(async () => {
  payload = await getPayload({ config })
  const owner = { email: "owner@artisankatha.test", password: "not-for-production" }
  await payload.create({ collection: "users", data: owner })
  token = (await call(POST, "users/login", { body: owner })).body.token
})

/** What the bucket holds, by S3's own list. */
async function inBucket() {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID } = process.env
  const authorization = `AWS4-HMAC-SHA256 Credential=${S3_ACCESS_KEY_ID}/20270101/auto/s3/aws4_request, SignedHeaders=host, Signature=0`
  const answer = await fetch(`${S3_ENDPOINT}/${S3_BUCKET}?list-type=2`, {
    headers: { authorization },
  })
  return [...(await answer.text()).matchAll(/<Key>(.*?)<\/Key>/g)].map(([, key]) => key!).sort()
}
/** A photograph as a shopper's browser asks the store for it. */
async function served(address: string, headers: Record<string, string> = {}) {
  const { pathname } = new URL(address, STORE)
  const slug = pathname.split("/").slice(2).map(decodeURIComponent)
  const request = new Request(new URL(address, STORE), { headers })
  const answer = await GET(request, { params: Promise.resolve({ slug }) })
  return {
    status: answer.status,
    headers: answer.headers,
    bytes: Buffer.from(await answer.arrayBuffer()),
  }
}
const add = async (name: string, bytes: Buffer, type = "image/webp") => {
  const { status, body } = await upload({ name, type, bytes }, { token })
  expect(status, body.errors?.[0]?.message).toBe(201)
  return body.doc as Media
}

it("keeps a photograph and its small copy in this store's own folder of the bucket, cleaned, and nothing on the disk", async () => {
  const bytes = await fromPhone("jpeg", 600, 400)
  const doc = await add("A bowl.jpg", bytes, "image/jpeg")
  expect(await inBucket()).toEqual(["ak-payload/A bowl-320x400.jpg", "ak-payload/A bowl.jpg"])
  expect(existsSync(process.env.MEDIA_DIR!)).toBe(false)

  // At the address that it has on the disk, which is the one that the resizer takes.
  expect([doc.url, doc.sizes?.small?.url]).toEqual([
    "/api/media/file/A%20bowl.jpg",
    "/api/media/file/A%20bowl-320x400.jpg",
  ])
  for (const [address, width] of [
    [doc.url!, 400],
    [doc.sizes!.small!.url!, 320],
  ] as const) {
    const answer = await served(address)
    expect([answer.status, answer.headers.get("content-type")]).toEqual([200, "image/jpeg"])
    const read = await sharp(answer.bytes).metadata()
    expect([read.width, read.exif]).toEqual([width, undefined])
  }
  expect((await served(doc.url!, { range: "bytes=0-1" })).bytes).toEqual(Buffer.from([0xff, 0xd8]))
})

// Payload's package leaves a mark on what its caller hands it, and skips the next file that comes with the same.
it("keeps every photograph of a store that is filled in one go", async () => {
  const before = await inBucket()
  await addCatalogue(payload)
  const added = (await inBucket()).filter((file) => !before.includes(file))
  expect(added).toEqual(
    [1, 2, 3].flatMap((at) => [
      `ak-payload/sky-blue-floral-diary-${at}-320x400.jpg`,
      `ak-payload/sky-blue-floral-diary-${at}.webp`,
    ])
  )
})

it("takes both out of the bucket when the photograph is deleted, or another takes its place", async () => {
  const before = await inBucket()
  const { id } = await add("old.webp", await discAt(0.5, 0.5).webp().toBuffer())
  const other = {
    name: "new.webp",
    type: "image/webp",
    bytes: await discAt(0.2, 0.5).webp().toBuffer(),
  }
  expect((await upload(other, { token, id })).status).toBe(200)
  const files = ["ak-payload/new-320x400.jpg", "ak-payload/new.webp"]
  expect(await inBucket()).toEqual([...before, ...files].sort())
  expect((await call(DELETE, `media/${id}`, { token })).status).toBe(200)
  expect(await inBucket()).toEqual(before)
})

// Payload's package writes such a failure in the store's log, and the photograph is gone from the list all the same.
it("hands nobody a photograph that is deleted, though the bucket fails to let go of its file", async () => {
  const { id, url, sizes } = await add("stuck.webp", await discAt(0.5, 0.5).webp().toBuffer())
  expect((await served(url!)).status).toBe(200)
  expect((await call(DELETE, `media/${id}`, { token })).status).toBe(200)
  expect(await inBucket()).toContain("ak-payload/stuck.webp")
  for (const address of [url!, sizes!.small!.url!]) expect((await served(address)).status).toBe(403)
})

// Payload would ask for the file at the address of whoever asks, which a store behind a proxy may not reach.
it("cuts one that is in the bucket again when its marked point moves, and keeps its name and its bytes", async () => {
  const before = await inBucket()
  const wide = await discAt(0.9, 0.5).webp().toBuffer()
  const { id, url, sizes } = await add("wide.webp", wide)
  const files = await inBucket()
  const [first, firstCopy] = [await served(url!), await served(sizes!.small!.url!)]

  const body = { focalX: 90, focalY: 50 }
  const { status, body: answer } = await call(PATCH, `media/${id}`, { body, token })
  expect([status, answer.errors]).toEqual([200, undefined])
  expect(answer.doc).toMatchObject({ ...body, url, filename: "wide.webp" })
  expect(await inBucket()).toEqual(files)
  expect((await served(url!)).bytes.equals(first.bytes)).toBe(true)
  const redAt = async (bytes: Buffer) => (await sharp(bytes).stats()).channels[0]!.mean
  const copy = await served(sizes!.small!.url!)
  expect(await redAt(copy.bytes)).toBeGreaterThan((await redAt(firstCopy.bytes)) + 3)

  expect((await call(DELETE, `media/${id}`, { token })).status).toBe(200)
  expect(await inBucket()).toEqual(before)
})

// What the store owner runs with the real keys, which nobody here has (scripts/check-bucket.ts).
// Each run of it starts the store in a process of its own, so these two have a limit of their own.
describe("pnpm check:bucket", { timeout: 120_000 }, () => {
  const check = (more: Record<string, string> = {}) =>
    promisify(execFile)("pnpm", ["--silent", "check:bucket"], { env: { ...process.env, ...more } })

  it("says that all is well with a bucket that works, and leaves nothing in it or on the list", async () => {
    const [before, { totalDocs }] = [await inBucket(), await payload.count({ collection: "media" })]
    expect((await check()).stdout).toContain("All is well")
    expect(await inBucket()).toEqual(before)
    expect((await payload.count({ collection: "media" })).totalDocs).toBe(totalDocs)
  })

  it("fails, and never says a key, where a bucket is the live store's or refuses the keys", async () => {
    const live = check({ S3_BUCKET: "store-media-prod" })
    await expect(live).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("S3_BUCKET is"),
    })
    const refused = check({ S3_ACCESS_KEY_ID: "refused" })
    await expect(refused).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("Access Denied"),
    })
    for (const run of [live, refused])
      expect(JSON.stringify(await run.catch((error: unknown) => error))).not.toContain(
        process.env.S3_SECRET_ACCESS_KEY
      )
  })
})
