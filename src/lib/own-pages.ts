/**
 * The pages that the code draws whatever the admin panel holds. A step that builds such a page adds it
 * here, and the frame's links to it show: the search, for one, or the bag. own-pages.test.ts holds the
 * list to the files of src/app. The home isn't one yet: next.config.ts sends "/" to About until step 3.
 */
export const OWN_PAGES: ReadonlySet<string> = new Set(["/admin"])

/**
 * The pages whose words the store owner writes in the admin panel. Each is there only while its page is
 * published, and a page of any other name opens nowhere until step 7 builds the written pages.
 */
export const WRITTEN_PAGES: ReadonlySet<string> = new Set(["/about"])

/** The links that the frame places by itself, each once its page exists: a step builds it, or the owner does. */
export const OWN_LINKS = ["/search", "/login", "/account", "/help", "/bag"] as const
export type OwnLink = (typeof OWN_LINKS)[number]
