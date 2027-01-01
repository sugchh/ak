import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  GlobalAfterChangeHook,
  TypeWithID,
} from "payload"

import { revalidatePath } from "next/cache"

/**
 * Has each page drawn again at its next visit. The header, the menu and the footer are part of it, and any page
 * may show a photograph, which doesn't say where it stands.
 */
const redraw = () => revalidatePath("/(store)", "layout")

/** A document of a list that may keep drafts. */
type Kept = TypeWithID & { _status?: "draft" | "published" | null }

/** After a change to one of the frame's settings. */
export const redrawFrame: GlobalAfterChangeHook = ({ req: { context } }) => {
  if (!context["disableRevalidate"]) redraw()
}

/**
 * After a change to a page, a category, a product or one of its options, any of which can bring a link or
 * take it away. A draft's own saves change nothing that a visitor sees: the admin panel names them in the
 * address, but for the first, which it makes while it draws the form of a new document. Next.js refuses to
 * have a page drawn again from there, and the form would stay empty.
 */
export const redrawLinks: CollectionAfterChangeHook<Kept> = ({
  doc,
  operation,
  req: { context, query },
}) => {
  const isDraftsOwn =
    doc._status === "draft" && (operation === "create" || String(query?.["draft"]) === "true")
  if (!isDraftsOwn && !context["disableRevalidate"]) redraw()
}

/** After one of them is deleted. */
export const redrawLinksWithout: CollectionAfterDeleteHook = ({ req: { context } }) => {
  if (!context["disableRevalidate"]) redraw()
}

/** After a photograph, its file or its description is changed. No page shows one that is new. */
export const redrawPhotograph: CollectionAfterChangeHook = ({ operation, req: { context } }) => {
  if (operation === "update" && !context["disableRevalidate"]) redraw()
}

/** After one is deleted. */
export const redrawWithoutPhotograph: CollectionAfterDeleteHook = ({ req: { context } }) => {
  if (!context["disableRevalidate"]) redraw()
}
