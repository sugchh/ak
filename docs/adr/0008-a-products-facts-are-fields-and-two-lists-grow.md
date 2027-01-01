# A product's facts are its own fields, and two lists grow with the store

The old store kept what Medusa has no place for in a table beside the product, and read it back through a schema. Four kinds of value in it, the stock nature, the making method, the materials and the specs, could be one of the store's own, each with what it behaves as. Here every fact is a field of the product in the admin panel (CAT-1).

- **Materials and making methods are lists that the store owner adds to**, as CAT-21 and CAT-54 expect. A craft, an item type and a category are lists too (CAT-2).
- **A stock nature is one of four words in the code** (CAT-3). Each decides what a page says and what an order may do. The two places that decide this, `stockLine` in `src/lib/product.ts` and `judgeNature` in `src/lib/verdict.ts`, name all four, and TypeScript finds the one that forgets. Others ask for one of the four alone, such as the form's hint for a batch of one: a fifth would need a look at each of those.
- **A size is a number of centimetres** with what it measures, and the part of a set that it is of. Any other fact, such as a pattern, is a name and its words.
- **The price is one field in paise**, under the name that the shop plugin makes of the currency, on the product and on each option. The plugin's tick that switches a currency on goes, since the store has one.
- **Only the title is required.** What else a product needs before a shopper sees it is for the publish gate to say (CAT-7), and a save never refuses it.

## Considered options

- **Stock natures of the store's own, as the old store has them**, such as a "Festival batch" that behaves as a small batch. CAT-2 and the table of what is edited where name no such list, no drawing shows their words, and no product of the old catalogue has one. A list can take the place of the four words later: each of them would be its first row.
- **Specs picked from a list, each with a unit that is typed.** It let a unit stay empty, which hid a product (U31), and a size of a set went into the number's field as "necklace 40".
- **A parcel for each option.** The old store had one. The options of the one product that has any share a parcel there, so it stays the product's until two options differ.

## Consequences

- A rule that needs to know more of a material or a method, such as which claims it supports, gives that list a field. No product changes.
- A rule reads a product's price, count and SKU through `offerOf` (`src/lib/product.ts`), since a product with options has none of its own.
