import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"

import config from "@payload-config"
import { getPayload } from "payload"
import { expect, it } from "vitest"

import { GET, POST } from "@/app/(payload)/api/[...slug]/route"

import { slowJpeg } from "../stack/uploads"
import { call } from "./call"
import { upload } from "./upload"

/** The processes that this one started for a photograph and that still run. */
const openers = () =>
  spawnSync("pgrep", ["-P", String(process.pid), "-f", "rewriter.ts"], { encoding: "utf8" }).stdout

// CAT-57. In a file of its own, since it takes the whole of its 15 seconds, and with a limit of its own.
it(
  "a photograph that takes too long to open is given up after 15 seconds, with all that it held, and the store answers meanwhile",
  {
    timeout: 90_000,
  },
  async () => {
    const payload = await getPayload({ config })
    const owner = { email: "owner@artisankatha.test", password: "not-for-production" }
    await payload.create({ collection: "users", data: owner })
    const { token } = (await call(POST, "users/login", { body: owner })).body
    const bytes = slowJpeg()

    const start = performance.now()
    const refused = upload({ name: "slow.jpg", type: "image/jpeg", bytes }, { token })
    await expect.poll(openers, { timeout: 10_000 }).not.toBe("")
    // It gives way to the store's own work.
    const niceness = spawnSync("ps", ["-o", "ni=", "-p", openers().trim()], { encoding: "utf8" })
    expect(Number(niceness.stdout)).toBe(5)
    const asked = performance.now()
    expect((await call(GET, "products")).status).toBe(200)
    expect(performance.now() - asked).toBeLessThan(2_000)

    const { status, body } = await refused
    const seconds = (performance.now() - start) / 1000
    expect(status).toBe(400)
    expect(body.errors[0].data.errors[0].message).toMatch(/longer than 15 seconds/)
    expect(seconds).toBeGreaterThan(14.9)
    expect(seconds).toBeLessThan(20)
    expect(openers()).toBe("")
    // The folder comes with the first photograph that is kept.
    expect(existsSync(process.env.MEDIA_DIR!)).toBe(false)
  }
)
