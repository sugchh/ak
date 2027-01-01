import type { CollectionConfig } from "payload"

type Versions = NonNullable<CollectionConfig["versions"]>

/** How many versions of a document the store keeps. Each of them can be brought back (CAT-61). */
const maxPerDoc = 100

/**
 * For a page of the store that saves itself as a draft while the store owner works, half a second after they pause. So
 * the real page beside the form follows within two seconds.
 */
export const savesItself: Versions = { drafts: { autosave: { interval: 500 } }, maxPerDoc }

/**
 * For a product and its options, which save on a press alone: after each save the form says what shoppers see (CAT-10),
 * and asks before unsaved work is lost (CAT-21).
 */
export const savesOnPress: Versions = { drafts: true, maxPerDoc }
