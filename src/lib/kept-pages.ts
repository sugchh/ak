// What Next.js keeps its drawn pages by, with one fault of its own mended (docs/adr/0012). Next.js files a page under the
// time at which its drawing ended. So one that read the store before a save, and ended after it, counts as newer than
// the save, and every visitor would get the old words until the next one. Such a page isn't kept here: the visit after
// it draws it again.
//
// next.config.ts names this file, and Node runs it as it stands. So it imports nothing of the store.
import nextsOwn from "next/dist/server/lib/incremental-cache/file-system-cache.js"
import { areTagsExpired } from "next/dist/server/lib/incremental-cache/tags-manifest.external.js"

type NextsCache = typeof nextsOwn
/** Node hands over all that Next.js's file exports, where its types and the tests have the class itself. */
const isWrapped = (file: object): file is { default: NextsCache } => "default" in file
const NextsCache = isWrapped(nextsOwn) ? nextsOwn.default : nextsOwn

type Asked = Parameters<InstanceType<NextsCache>["get"]>
type Filed = Parameters<InstanceType<NextsCache>["set"]>

/** Whether something was saved since then that marks this page or route, in that same millisecond or after it. */
function isOvertaken(kept: Filed[1], since: number) {
  // What `fetch` and `unstable_cache` keep has no such header, and stays as Next.js has it.
  const marks = kept && "headers" in kept ? kept.headers?.["x-next-cache-tags"] : undefined
  return typeof marks === "string" && areTagsExpired(marks.split(","), since - 1)
}

export default class KeptPages extends NextsCache {
  /**
   * Next.js makes one of these for each request, before that one draws anything. This is the clock that it marks a save
   * by, in whole milliseconds. It goes on evenly while the machine's own is set.
   */
  private readonly began = Math.floor(performance.timeOrigin + performance.now())

  override async set(...filed: Filed) {
    if (!isOvertaken(filed[1], this.began)) await super.set(...filed)
  }

  /** A page that was filed just before a save, in its very millisecond, counts for Next.js as newer. */
  override async get(...asked: Asked) {
    const kept = await super.get(...asked)
    return kept && isOvertaken(kept.value, kept.lastModified) ? null : kept
  }
}
