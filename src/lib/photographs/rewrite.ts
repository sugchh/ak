import { spawn } from "node:child_process"
import { setPriority } from "node:os"
import path from "node:path"
import { buffer } from "node:stream/consumers"
import { fileURLToPath } from "node:url"

import { kindOf } from "./kind"
import { KINDS, LIMITS, WORDS } from "./limits"

/** A photograph that the store doesn't take, with what to tell the store owner. */
export class RefusedPhotograph extends Error {}

type File = Readonly<{ name: string; bytes: Buffer }>

/** What the other process says of the photograph, on the first line of its answer. */
type Said =
  { problem: "size"; width: number; height: number } | { problem: "unreadable" } | { problem: null }

const isCount = (value: unknown): value is number => typeof value === "number"
function readSaid(line: string): Said {
  const said: unknown = JSON.parse(line)
  if (typeof said !== "object" || said === null) return { problem: "unreadable" }
  if (!("problem" in said)) return { problem: null }
  if (said.problem !== "size" || !("width" in said && "height" in said))
    return { problem: "unreadable" }
  const { width, height } = said
  return isCount(width) && isCount(height)
    ? { problem: "size", width, height }
    : { problem: "unreadable" }
}

/** A name that a disk, a bucket and an address can hold: the file's own words, without a folder or a mark nobody sees. */
function nameWithin(name: string) {
  const words = (name.split(/[\\/]/).at(-1) ?? "").replace(/\.[^.]*$/, "").replace(/\p{C}/gu, "")
  const letters = Array.from(words)
  // A disk takes 255 bytes, and Payload adds a number, or the size of the small copy.
  while (Buffer.byteLength(letters.join("")) > 200) letters.pop()
  return letters.join("").trim() || "photograph"
}

// By a path, since Next.js gives the address of a file in the browser for a URL made from this one's.
const REWRITER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "./rewriter.ts")

/** Hands the bytes to a process of their own, and gives its whole answer. */
async function askRewriter(kind: string, bytes: Buffer, seconds: number): Promise<Buffer> {
  const asked = [REWRITER, kind, String(LIMITS.side), String(LIMITS.pixels)]
  const { NODE_ENV, NODE_OPTIONS = "" } = process.env
  const rewriter = spawn(process.execPath, asked, {
    // None of the store's keys: it reads bytes from outside.
    env: { NODE_ENV, NODE_OPTIONS },
    stdio: ["pipe", "pipe", "inherit"],
    timeout: seconds * 1000,
    killSignal: "SIGKILL",
  })
  // On a busy machine the store's own pages go first.
  if (rewriter.pid) setPriority(rewriter.pid, 5)
  const ended = new Promise<number | NodeJS.Signals>((resolve, reject) => {
    rewriter.once("error", reject)
    rewriter.once("close", (code, signal) => resolve(signal ?? code ?? 0))
  })
  // One that is killed while it still reads leaves the rest of the bytes unread, and its end says so.
  rewriter.stdin.on("error", () => undefined)
  rewriter.stdin.end(bytes)
  const [answer, end] = await Promise.all([buffer(rewriter.stdout), ended])
  if (end === "SIGKILL") throw new RefusedPhotograph(WORDS.tooSlow)
  // The store's own fault, and not the photograph's.
  if (typeof end === "number" && end > 0)
    throw new Error(`The rewriter of photographs ended with ${end}`)
  return answer
}

/**
 * The same photograph, written again in its own kind: upright, and with nothing of what the file said of itself, such
 * as where it was taken and by which camera (CAT-36, CAT-57). Its name keeps its words, and ends as its kind does.
 */
export async function rewritePhotograph(
  { name, bytes }: File,
  seconds: number = LIMITS.seconds
): Promise<File & { type: string }> {
  if (bytes.length === 0) throw new RefusedPhotograph(WORDS.empty)
  if (bytes.length > LIMITS.bytes) throw new RefusedPhotograph(WORDS.tooLarge)
  const kind = kindOf(bytes)
  if (kind === "heic") throw new RefusedPhotograph(WORDS.heic)
  if (kind === null) throw new RefusedPhotograph(WORDS.otherKind)

  const answer = await askRewriter(kind, bytes, seconds)
  const end = answer.indexOf("\n")
  const said: Said = end < 0 ? { problem: "unreadable" } : readSaid(answer.toString("utf8", 0, end))
  switch (said.problem) {
    case "size":
      throw new RefusedPhotograph(WORDS.tooWide(said.width, said.height))
    case "unreadable":
      throw new RefusedPhotograph(WORDS.unreadable)
    case null: {
      const { type, ending } = KINDS[kind]
      return { name: `${nameWithin(name)}.${ending}`, type, bytes: answer.subarray(end + 1) }
    }
  }
}
