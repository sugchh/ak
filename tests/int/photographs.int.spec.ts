import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import sharp from "sharp"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, POST } from "@/app/(payload)/api/[...slug]/route"

import { enormousPng, fromPhone, isobmff, picture } from "../stack/uploads"
import { call } from "./call"
import { upload } from "./upload"

// What becomes of a photograph that the store owner adds (step 2, CAT-36 to CAT-38 and CAT-56 to CAT-58): sent to
// Payload's own API as the admin panel's form sends it, and read from where the store keeps it, this file's own folder.

// No page is drawn here, so there is none to draw again.
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

let payload: Payload
/** The store owner's session. */
let token: string

beforeAll(async () => {
  payload = await getPayload({ config })
  const owner = { email: "owner@artisankatha.test", password: "not-for-production" }
  await payload.create({ collection: "users", data: owner })
  token = (await call(POST, "users/login", { body: owner })).body.token
})

const TYPES = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const
const kept = () => readdirSync(process.env.MEDIA_DIR!).sort()
const read = (name: string) => readFileSync(path.join(process.env.MEDIA_DIR!, name))

describe("a photograph from a phone", () => {
  for (const format of ["jpeg", "png", "webp"] as const) {
    it(`is kept upright, and without the place and the camera in it, as ${format}`, async () => {
      const bytes = await fromPhone(format)
      const before = await sharp(bytes).metadata()
      expect([before.orientation, before.exif && before.xmp && "both"]).toEqual([6, "both"])

      const { status, body } = await upload(
        { name: `phone.${format}`, type: TYPES[format], bytes },
        { token }
      )
      expect(body.errors).toBeUndefined()
      expect(status).toBe(201)
      const file = read(body.doc.filename)
      const after = await sharp(file).metadata()
      expect(after).toMatchObject({ format, width: 20, height: 40 })
      expect([after.orientation, after.exif, after.xmp, after.iptc, after.icc]).toEqual([
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      ])
      expect(file.includes("Test phone")).toBe(false)
      // What stood at the top left of the phone's own picture is at the top right once it is turned upright.
      const [left] = await sharp(file)
        .extract({ left: 2, top: 2, width: 1, height: 1 })
        .raw()
        .toBuffer()
      const [right] = await sharp(file)
        .extract({ left: 17, top: 2, width: 1, height: 1 })
        .raw()
        .toBuffer()
      expect([left! < 150, right! > 200]).toEqual([true, true])
    })
  }
})

/** What the form says beside the file that it refuses. */
const refusal = ({ status, body }: Awaited<ReturnType<typeof upload>>) => ({
  status,
  words: body.errors?.[0].data?.errors?.find(({ path: of }: { path: string }) => of === "file")
    ?.message as string | undefined,
})

// CAT-36 and CAT-57
describe("a file that is added", () => {
  it("is taken for what its bytes say, whatever its name and the browser say, and its name then ends as its kind does", async () => {
    const bytes = await picture().jpeg().toBuffer()
    const { status, body } = await upload({ name: "Bowl.PNG", type: "text/html", bytes }, { token })
    expect(body.errors).toBeUndefined()
    expect(status).toBe(201)
    expect(body.doc).toMatchObject({ filename: "Bowl.jpg", mimeType: "image/jpeg" })
  })

  it.each<[string, () => Buffer | Promise<Buffer>, RegExp]>([
    ["a GIF", () => picture().gif().toBuffer(), /no JPEG, PNG or WebP/],
    ["a TIFF", () => picture().tiff().toBuffer(), /no JPEG, PNG or WebP/],
    ["an AVIF", () => picture().avif().toBuffer(), /no JPEG, PNG or WebP/],
    ["an iPhone's HEIC", () => isobmff("heic", "mif1", "heic"), /is a HEIC.*Most Compatible/],
    [
      "an SVG",
      () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      /no JPEG, PNG or WebP/,
    ],
    [
      "a page",
      () => Buffer.from("<!doctype html><script>alert(1)</script>"),
      /no JPEG, PNG or WebP/,
    ],
    ["nothing", () => Buffer.alloc(0), /is empty/],
    [
      "the start of a JPEG and no more",
      async () => (await picture(400, 400).jpeg().toBuffer()).subarray(0, 400),
      /can’t be opened/,
    ],
    ["9,000 pixels wide", () => picture(9_000, 10).png().toBuffer(), /is 9,000 by 10 pixels/],
    ["enormous, by its own word", () => enormousPng(100_000), /is 1,00,000 by 1,00,000 pixels/],
    ["49 megapixels", () => picture(7_000, 7_000).png().toBuffer(), /40 megapixels/],
  ])("is refused beside the form's file, and not kept, when it is %s", async (_, make, words) => {
    const before = kept()
    const sent = { name: "photograph.jpg", type: "image/jpeg", bytes: await make() }
    const { status, words: said } = refusal(await upload(sent, { token }))
    expect(said).toMatch(words)
    expect(status).toBe(400)
    expect(kept()).toEqual(before)
  })
})

// CAT-36. The admin panel says both before anything is sent (admin.e2e.spec.ts), and here they hold for whoever asks
// Payload's API by itself.
describe("Payload's API takes", () => {
  const MB = 1024 * 1024
  const ofSize = async (size: number) =>
    Buffer.concat([await picture().jpeg().toBuffer(), Buffer.alloc(size)]).subarray(0, size)

  it("a photograph of 10 MB, and none that is a byte larger", async () => {
    const send = async (size: number) =>
      upload({ name: "large.jpg", type: "image/jpeg", bytes: await ofSize(size) }, { token })
    expect((await send(10 * MB)).status).toBe(201)
    const before = kept()
    const { status, body } = await send(10 * MB + 1)
    expect([status, body.errors[0].message]).toEqual([
      413,
      "A photograph can be 10 MB at most. Save a smaller copy of it, then add that one.",
    ])
    expect(kept()).toEqual(before)
  })

  it("twelve photographs at a time, refuses a thirteenth in plain words, and answers the store's pages meanwhile", async () => {
    const bytes = await picture(3000, 2000).jpeg().toBuffer()
    const sent = Array.from({ length: 13 }, (_, at) =>
      upload({ name: `one-of-many-${at}.jpg`, type: "image/jpeg", bytes }, { token })
    )
    const page = await call(GET, "products")
    expect(page.status).toBe(200)
    const answers = await Promise.all(sent)
    expect(answers.map(({ status }) => status).sort()).toEqual([...Array(12).fill(201), 429])
    expect(answers.find(({ status }) => status === 429)!.body.errors[0].message).toBe(
      "You can add 12 photographs at a time. Add the others once these are there."
    )
    // Each of them makes room for another.
    const later = { name: "later.jpg", type: "image/jpeg", bytes }
    expect((await upload(later, { token })).status).toBe(201)
  })

  it("nothing of a stranger's, and doesn't look at what they send", async () => {
    const sent = { name: "photograph.jpg", type: "image/jpeg", bytes: Buffer.from("no picture") }
    expect((await upload(sent)).status).toBe(403)
  })

  it("no request with a heap of files in it", async () => {
    const before = kept()
    const bytes = await picture().jpeg().toBuffer()
    const files = Array.from({ length: 13 }, (_, at) => ({
      name: `${at}.jpg`,
      type: "image/jpeg",
      bytes,
    }))
    expect((await upload(files, { token })).status).toBe(413)
    expect(kept()).toEqual(before)
  })
})
