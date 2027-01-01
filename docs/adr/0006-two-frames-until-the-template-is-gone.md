# Two frames stood side by side, until the store left the template

**No longer in force** since 1 January 2027, when [ADR 7](0007-the-store-starts-again-without-the-template.md) left the template behind. It is kept because the older records, the tickets and the code of `sugchh/ak-labs` speak of two frames.

There the store's pages replaced the template's one step at a time, and a page was in one of two frames meanwhile. The store's own was a group of routes with a root layout, a stylesheet and typefaces of its own, `src/app/(store)`. The template's kept its own in `src/app/(app)`. A link from one frame to the other loaded the whole page.

## Considered options

- **One root layout that draws either frame.** Every page would have loaded both stylesheets and both sets of typefaces, against FRM-44.
- **Keep the template's frame until every page is ported.** The header, the menu and the footer would have met no shopper before the end.

## What still holds

- The store is the group `src/app/(store)`, since Payload's admin panel has a root layout of its own beside it. A link from one to the other loads the whole page.
- The last error page stands in the place of either, so it leans on no stylesheet and carries a style of its own. It asks for the store's typeface by its name, and for the system's where that never came.
