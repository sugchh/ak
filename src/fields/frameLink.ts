import type { CollectionSlug } from "payload"

import { link } from "./link"

/** What a link of the store's frame can lead to, beside an address typed by hand (FRM-1 and FRM-3). */
const LISTS: CollectionSlug[] = ["pages", "categories", "crafts", "itemTypes"]

/** A link of the store's frame: the header's, the menu's or the footer's. */
export const frameLink = () => link({ appearances: false, relationTo: LISTS })
