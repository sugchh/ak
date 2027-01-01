import { mkdirSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import sharp from "sharp"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { DELETE, GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"
import type { Media } from "@/payload-types"

import { discAt, enormousPng, fromPhone, isobmff, picture } from "../stack/uploads"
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
  // It comes with the first photograph, and some cases look before that.
  mkdirSync(process.env.MEDIA_DIR!, { recursive: true })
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

  // A browser sends whatever name it likes, and it becomes a part of the photograph's address.
  it("leads to no folder by its name, and hides nothing in it", async () => {
    const bytes = await picture().webp().toBuffer()
    for (const [name, kept] of [
      ["../../etc/passwd.webp", "passwd.webp"],
      ["photo\u202egpj.exe.webp", "photogpj.exe.webp"],
      [".webp", "photograph.webp"],
      [`${"নকশি".repeat(40)}.webp`, `${"নকশি".repeat(40).slice(0, 66)}.webp`],
    ] as const) {
      const { body } = await upload({ name, type: "image/webp", bytes }, { token })
      expect(body.doc?.filename, name).toBe(kept)
    }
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

// CAT-36. The admin panel says both before anything is sent (admin-photographs.e2e.spec.ts), and here they hold for whoever asks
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

  // Payload would fetch it after the store has looked at what was sent, so nothing would have cleaned it.
  it("no address to fetch a photograph from", async () => {
    const body = { alt: "A bowl", url: "https://example.com/bowl.jpg", filename: "bowl.jpg" }
    const { status, body: answer } = await call(POST, "media", { body, token })
    expect([status, answer.errors[0].message]).toEqual([
      400,
      "Uploading files from URLs is disabled for this collection.",
    ])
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

/** Where the middle of the red disc stands in a picture, in shares of its sides, and how large it is; or null. */
async function discIn(bytes: Buffer) {
  const { data, info } = await sharp(bytes)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const red: (readonly [number, number])[] = []
  for (let at = 0; at < data.length / 3; at += 1)
    if (data[at * 3]! > 160 && data[at * 3 + 2]! < 90)
      red.push([(at % info.width) / info.width, Math.floor(at / info.width) / info.height] as const)
  if (red.length === 0) return null
  const middle = (way: 0 | 1) => red.reduce((sum, point) => sum + point[way], 0) / red.length
  return { x: middle(0), y: middle(1), pixels: red.length }
}
const add = async (name: string, type: string, bytes: Buffer) => {
  const { status, body } = await upload({ name, type, bytes }, { token })
  expect(status, body.errors?.[0]?.message).toBe(201)
  return body.doc as Media
}
const change = async (id: number, body: object) =>
  (await call(PATCH, `media/${id}`, { body, token })).body.doc as Media

// CAT-38, in the shape that an email shows it (ORD-27).
describe("a photograph's small copy", () => {
  it.each<[string, () => Promise<Buffer>, (typeof TYPES)[keyof typeof TYPES]]>([
    ["a large one", () => picture(2000, 1000).webp().toBuffer(), TYPES.webp],
    ["one smaller than the copy itself", () => picture(8, 8).png().toBuffer(), TYPES.png],
    ["one from a phone", () => fromPhone("jpeg", 800, 600), TYPES.jpeg],
  ])("is a JPEG of 320 by 400 pixels that says nothing of itself, of %s", async (_, make, type) => {
    const { sizes } = await add("with-a-copy", type, await make())
    expect(sizes?.small).toMatchObject({ width: 320, height: 400, mimeType: "image/jpeg" })
    const copy = await sharp(read(sizes!.small!.filename!)).metadata()
    expect(copy).toMatchObject({ format: "jpeg", width: 320, height: 400 })
    expect([copy.exif, copy.xmp, copy.iptc]).toEqual([undefined, undefined, undefined])
  })

  it("is white where the photograph is see-through, since a JPEG can't be", async () => {
    const clear = { r: 0, g: 0, b: 0, alpha: 0 }
    const create = { width: 800, height: 1000, channels: 4, background: clear } as const
    for (const kind of ["png", "webp"] as const) {
      const bytes = await sharp({ create }).toFormat(kind).toBuffer()
      const { filename, sizes } = await add("see-through", TYPES[kind], bytes)
      const { channels } = await sharp(read(sizes!.small!.filename!)).stats()
      expect(
        channels.map(({ min }) => min),
        kind
      ).toEqual([255, 255, 255])
      // The photograph itself stays as it was.
      expect((await sharp(read(filename!)).stats()).isOpaque, kind).toBe(false)
    }
  })
})

// CAT-56
describe("the point of a photograph that must stay in view", () => {
  /** A photograph three times as wide as it is high, whose disc is cut away by a crop round its middle. */
  const wide = () => discAt(0.9, 0.5).webp().toBuffer()
  const copyOf = (doc: Media) => read(doc.sizes!.small!.filename!)
  /** All of the disc, as it is drawn in the copy: its radius is a tenth of the height, which is 400 pixels. */
  const WHOLE = Math.PI * 40 ** 2

  it("is the middle until it is marked, and then its small copy is cut round it", async () => {
    const added = await add("wide", TYPES.webp, await wide())
    expect([added.focalX, added.focalY]).toEqual([50, 50])
    expect(await discIn(copyOf(added))).toBeNull()

    const marked = await change(added.id, { focalX: 90, focalY: 50 })
    expect([marked.focalX, marked.focalY]).toEqual([90, 50])
    expect((await discIn(copyOf(marked)))!.pixels / WHOLE).toBeGreaterThan(0.95)
  })

  it("is marked as the photograph is added too", async () => {
    const edits = { "uploadEdits[focalPoint][x]": "90", "uploadEdits[focalPoint][y]": "50" }
    const sent = { name: "marked.webp", type: TYPES.webp, bytes: await wide() }
    const { body } = await upload(sent, { token, edits })
    expect((await discIn(copyOf(body.doc)))!.pixels / WHOLE).toBeGreaterThan(0.95)
  })

  it("can move as often as it likes: the photograph's own file stays as it is, byte for byte", async () => {
    for (const kind of ["webp", "jpeg", "png"] as const) {
      const bytes = await discAt(0.9, 0.5).toFormat(kind).toBuffer()
      const { id, filename } = await add(`moved-${kind}`, TYPES[kind], bytes)
      const before = read(filename!)
      for (const focalX of [10, 90]) await change(id, { focalX, focalY: 50 })
      expect(read(filename!).equals(before), kind).toBe(true)
    }
  })
})

describe("a photograph that the store owner cuts", () => {
  it("keeps its name, and its small copy is made of what is left", async () => {
    const added = await add("cut", TYPES.jpeg, await discAt(0.9, 0.5).jpeg().toBuffer())
    const before = kept()
    const edits = {
      "uploadEdits[crop][x]": "75",
      "uploadEdits[crop][y]": "0",
      "uploadEdits[crop][width]": "25",
      "uploadEdits[crop][height]": "100",
      "uploadEdits[crop][unit]": "%",
      "uploadEdits[widthInPixels]": "300",
      "uploadEdits[heightInPixels]": "400",
      // In shares of the whole photograph, as the form has them: the disc's own middle.
      "uploadEdits[focalPoint][x]": "90",
      "uploadEdits[focalPoint][y]": "50",
    }
    const { body } = await call(PATCH, `media/${added.id}?${new URLSearchParams(edits)}`, {
      body: {},
      token,
    })
    expect(body.doc).toMatchObject({ filename: added.filename, width: 300, height: 400 })
    // The same place in what is left of it.
    expect([body.doc.focalX, body.doc.focalY]).toEqual([60, 50])
    const { width, height } = await sharp(read(body.doc.filename)).metadata()
    expect([width, height]).toEqual([300, 400])
    expect(await discIn(read(body.doc.sizes.small.filename))).not.toBeNull()
    expect(kept()).toEqual(before)
  })
})

// CAT-58. tests/int/bucket.int.spec.ts has the same for the bucket.
describe("a photograph's files go", () => {
  const filesOf = (doc: Media) => [doc.filename!, doc.sizes!.small!.filename!].sort()

  it("with it, its copy too, when it is deleted", async () => {
    const before = kept()
    const added = await add("gone", TYPES.webp, await picture().webp().toBuffer())
    expect(kept()).toEqual([...before, ...filesOf(added)].sort())
    expect((await call(DELETE, `media/${added.id}`, { token })).status).toBe(200)
    expect(kept()).toEqual(before)
  })

  it("when another takes its place", async () => {
    const before = kept()
    const { id } = await add("first", TYPES.webp, await picture().webp().toBuffer())
    const other = { name: "second.jpg", type: TYPES.jpeg, bytes: await fromPhone("jpeg") }
    const { status, body } = await upload(other, { token, id })
    expect(status).toBe(200)
    expect(kept()).toEqual([...before, ...filesOf(body.doc)].sort())
    // It is cleaned as a new one is.
    expect((await sharp(read(body.doc.filename)).metadata()).exif).toBeUndefined()
  })
})

// CAT-9 leaves it out of the product's page (#8).
it("a photograph is saved before anyone has said what it shows", async () => {
  const sent = { name: "no-words.webp", type: TYPES.webp, bytes: await picture().webp().toBuffer() }
  const { status, body } = await upload(sent, { token, data: {} })
  expect([status, body.errors]).toEqual([201, undefined])
  expect((await change(body.doc.id, { alt: "A bowl" })).alt).toBe("A bowl")
})
