// A process of its own, which rewrite.ts starts for one photograph and ends with it. A file from outside can keep its
// reader at work for a minute, and sharp's own time limit ends it only between two steps of its work: one that is all
// one step runs to its end, and holds its memory and one of the store's four threads until then. A process can be
// killed at any moment, and gives back all that it held. It imports nothing of the store, so that Node runs it as it
// stands.
//
// It takes the photograph's bytes, and gives back one line that says what became of it, then the new bytes.
import { buffer } from "node:stream/consumers"

import sharp, { type Sharp } from "sharp"

/** What each kind is opened by, and how it is written again: with the fine detail of a weave or a stitch left in. */
const KINDS = {
  jpeg: {
    opener: "VipsForeignLoadJpeg",
    write: (picture: Sharp) => picture.jpeg({ quality: 90, chromaSubsampling: "4:4:4" }),
  },
  png: { opener: "VipsForeignLoadPng", write: (picture: Sharp) => picture.png() },
  webp: {
    opener: "VipsForeignLoadWebp",
    write: (picture: Sharp) => picture.webp({ quality: 90 }),
  },
}

const [kind = "", side, pixels] = process.argv.slice(2)
const answer = (said: object, bytes: Buffer = Buffer.alloc(0)) =>
  process.stdout.write(Buffer.concat([Buffer.from(`${JSON.stringify(said)}\n`), bytes]))

async function rewrite(bytes: Buffer, { opener, write }: (typeof KINDS)[keyof typeof KINDS]) {
  // libvips opens some twenty kinds of file. Here it knows the one that the first bytes say.
  sharp.block({ operation: ["VipsForeignLoad"] })
  sharp.unblock({ operation: [opener] })
  // The size stands at the file's start, so nothing is drawn yet of one that is enormous.
  const { width, height } = await sharp(bytes, { limitInputPixels: false }).metadata()
  if (width > Number(side) || height > Number(side) || width * height > Number(pixels))
    return answer({ problem: "size", width, height })
  // sharp turns it upright, puts it in the web's own colours, and writes nothing that the file said of itself.
  const upright = sharp(bytes, { limitInputPixels: Number(pixels) }).autoOrient()
  const { data, info } = await write(upright).toBuffer({ resolveWithObject: true })
  return answer({ width: info.width, height: info.height }, data)
}

if (kind === "jpeg" || kind === "png" || kind === "webp") {
  try {
    await rewrite(await buffer(process.stdin), KINDS[kind])
  } catch (error) {
    answer({ problem: "unreadable", reason: String(error) })
  }
}
