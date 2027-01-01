# Later: categories

**This is not in the build.** On 2 January 2027 the store owner chose to have no categories for now (LST-42), and nobody builds them until they ask. Shoppers find a product by its item type and by its craft.

A category was a broad kind of product over the item types, with one for each product: Textiles, Home and living, Art, and Jewellery. [Commit `6c32494`](https://github.com/sugchh/ak/commit/6c32494932cd3ea59ef1f41977172b105aa49928) still holds all that was built and planned. It belongs to the pull request of step 2, which reached `main` as one commit, so `main` doesn't have it:

- The list `src/collections/Categories.ts`, the field of a product, and what read them: whether shoppers see a product, which links show, which address is taken, the sample data and the test cases of each.
- The rules for a switch "Show categories in the store", for a page of each category and for what search, rows of products and Similar products take from one: LST-42 and the rules that name it, in `docs/spec`.

The canvas has no drawing of a category's page, so one is drawn there and approved first (DSN-3). Take the code by reading that commit, and not by undoing the one that took it out: what stood round it has changed since.
