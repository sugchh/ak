// Tries the development bucket with the keys of your .env (CAT-37), which no test has. It adds one small photograph as
// the admin panel does, reads it and its small copy back out of the bucket, deletes it, and looks whether both are gone.
// It leaves nothing behind, in the bucket or in your development database, and prints no key.
// Run it on your Mac, with the database up (docker compose up -d), with: pnpm check:bucket
import { randomUUID } from "node:crypto"

import config from "@payload-config"
import { createLocalReq, getPayload } from "payload"
import sharp from "sharp"

import { bucketOf } from "@/lib/photographs/bucket"

/** What is wrong with the bucket, line by line; or nothing, when all is well. */
async function faultsOfBucket(): Promise<string[]> {
  const payload = await getPayload({ config })
  const [read] = payload.collections.media.config.upload.handlers ?? []
  if (!read) return ["The store doesn't read its photographs from the bucket."]
  const req = await createLocalReq({}, payload)
  const context = { disableRevalidate: true }

  const pixels = { width: 800, height: 600, channels: 3, background: "seagreen" } as const
  const data = await sharp({ create: pixels }).webp().toBuffer()
  const photograph = await payload.create({
    collection: "media",
    data: { alt: "A green square, to try the bucket with" },
    file: { name: `check-${randomUUID()}.webp`, data, mimetype: "image/webp", size: data.length },
    context,
  })
  const files = [photograph.filename, photograph.sizes?.small?.filename].filter(
    (name) => typeof name === "string"
  )
  /** What the bucket answers for a file, past the store's own list. */
  const ask = (filename: string) =>
    read(req, { doc: photograph, params: { collection: "media", filename } })

  const faults = files.length === 2 ? [] : ["The photograph has no small copy."]
  try {
    console.log("A photograph went in. Reading it back, and its small copy.")
    for (const filename of files) {
      const answer = await ask(filename)
      const { width } = answer?.ok ? await sharp(await answer.arrayBuffer()).metadata() : {}
      if (!width) faults.push(`${filename} doesn't come back: ${answer?.status ?? "no answer"}.`)
    }
  } finally {
    await payload.delete({ collection: "media", id: photograph.id, context })
  }
  console.log("It was deleted. Looking whether both are gone.")
  for (const filename of files) {
    const answer = await ask(filename)
    if (answer?.status !== 404) faults.push(`${filename} is still in the bucket.`)
  }
  return faults
}

try {
  const bucket = bucketOf(process.env)
  if (bucket) {
    console.log(`The bucket is ${bucket.name}.`)
    const faults = await faultsOfBucket()
    console.log(
      faults.join("\n") || "All is well: it keeps photographs, gives them back, and lets them go."
    )
    process.exit(faults.length > 0 ? 1 : 0)
  }
  console.log("Your .env names no bucket, so photographs stay on this machine's own disk.")
  process.exit(0)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
