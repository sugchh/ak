import { crc32 } from "node:zlib"

import sharp from "sharp"

// The files that the cases of an upload send, made as they run, so that no picture is committed. Most come from the
// old store's own cases.

/** The place that a phone writes into a photograph: GPS, as sharp takes it. */
const GPS = {
  GPSLatitudeRef: "N",
  GPSLatitude: "22/1 34/1 0/1",
  GPSLongitudeRef: "E",
  GPSLongitude: "88/1 21/1 0/1",
}

/** Red in its top left quarter and brown elsewhere, so that a case can tell which way up it stands. */
export const picture = (width = 40, height = 20) =>
  sharp({ create: { width, height, channels: 3, background: { r: 120, g: 80, b: 40 } } }).composite(
    [
      {
        input: {
          create: {
            width: Math.ceil(width / 2),
            height: Math.ceil(height / 2),
            channels: 3,
            background: { r: 230, g: 20, b: 20 },
          },
        },
        left: 0,
        top: 0,
      },
    ]
  )

/** Blue, with a red disc whose middle stands at a share of its width and of its height: what a crop must keep. */
export const discAt = (x: number, y: number, { width, height } = { width: 1200, height: 400 }) =>
  sharp({ create: { width, height, channels: 3, background: { r: 20, g: 40, b: 200 } } }).composite(
    [
      {
        input: Buffer.from(
          `<svg width="${width}" height="${height}"><circle cx="${x * width}" cy="${y * height}" r="${height / 10}" fill="rgb(230,20,20)"/></svg>`
        ),
      },
    ]
  )

/** A picture as a phone keeps it: lying on its side, with the camera's name and the place where it was taken. */
export const fromPhone = (format: "jpeg" | "png" | "webp", width?: number, height?: number) =>
  picture(width, height)
    .toFormat(format)
    .withMetadata({ orientation: 6 })
    .withExifMerge({ IFD0: { Make: "Test phone" }, IFD3: GPS })
    .withXmp(
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/" exif:GPSLatitude="22,34N"/></rdf:RDF></x:xmpmeta>'
    )
    .toBuffer()

/**
 * The start of a file in the family of HEIC, AVIF and MP4: the size of its first box, "ftyp", its main brand, a
 * version, and the other brands that can read it.
 */
export const isobmff = (brand: string, ...others: string[]) =>
  Buffer.concat([
    Buffer.from([0, 0, 0, 16 + 4 * others.length]),
    Buffer.from("ftyp"),
    Buffer.from(brand),
    Buffer.alloc(4),
    ...others.map((name) => Buffer.from(name)),
  ])

/** A PNG of a few bytes whose first ones say that it is far larger than any computer could draw. */
export async function enormousPng(side: number) {
  const bytes = await picture().png().toBuffer()
  // The signature's 8 bytes, the header's length, and then its name, its 13 bytes and their sum.
  bytes.writeUInt32BE(side, 16)
  bytes.writeUInt32BE(side, 20)
  bytes.writeUInt32BE(crc32(bytes.subarray(12, 29)), 29)
  return bytes
}

const segment = (marker: number, ...body: (number | number[])[]) => {
  const data = Buffer.from(body.flat())
  const head = Buffer.from([0xff, marker, 0, 0])
  head.writeUInt16BE(data.length + 2, 2)
  return Buffer.concat([head, data])
}
const inTwoBytes = (number: number) => [number >> 8, number & 255]
/** Numbers written in so many bits each, as a JPEG's data has them. */
function inBits(numbers: [number: number, bits: number][]) {
  const all = numbers.map(([number, bits]) => number.toString(2).padStart(bits, "0")).join("")
  const bytes = all.match(/.{1,8}/g)!.map((byte) => parseInt(byte.padEnd(8, "1"), 2))
  return Buffer.from(bytes.flatMap((byte) => (byte === 255 ? [255, 0] : [byte])))
}

/**
 * A JPEG of less than 1 MB that takes its reader far longer than any photograph: it is drawn in 3,528 passes over 40
 * megapixels, each of which changes nothing. libvips took about a minute for it on a machine of GitHub's size, and
 * sharp's own time limit of 2 seconds ended it only after all of them.
 */
export function slowJpeg(width = 8000, height = 5000) {
  const blocks = Math.ceil(width / 8) * Math.ceil(height / 8)
  const components = [1, 2, 3, 4]
  const finest = 13
  // A run of blocks that change nothing is at most 32,767 long.
  const runs: [number, number][] = []
  for (let left = blocks; left > 0;) {
    const size = Math.min(14, Math.floor(Math.log2(left)))
    const run = Math.min(left, 2 ** (size + 1) - 1)
    runs.push([size, 4], ...(size ? [[run - 2 ** size, size] as [number, number]] : []))
    left -= run
  }
  const nothing = inBits(runs)
  const passes = []
  for (const component of components)
    for (let detail = 1; detail < 64; detail += 1)
      for (let step = finest; step >= 0; step -= 1)
        passes.push(
          segment(
            0xda,
            1,
            [component, 0],
            detail,
            detail,
            step === finest ? step : ((step + 1) << 4) | step
          ),
          nothing
        )
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xdb, 0, Array<number>(64).fill(1)),
    segment(
      0xc2,
      8,
      inTwoBytes(height),
      inTwoBytes(width),
      4,
      ...components.map((each) => [each, 0x11, 0])
    ),
    segment(0xc4, 0x00, [1, ...Array<number>(15).fill(0)], 0),
    segment(
      0xc4,
      0x10,
      [0, 0, 0, 15, ...Array<number>(12).fill(0)],
      Array.from({ length: 15 }, (_, at) => at << 4)
    ),
    segment(0xda, 4, ...components.map((each) => [each, 0]), 0, 0, 0),
    Buffer.alloc(Math.ceil((blocks * 4) / 8)),
    ...passes,
    Buffer.from([0xff, 0xd9]),
  ])
}
