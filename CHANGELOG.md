# Changelog

What changed in the store for its shoppers and its owner, in the form of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). A pull request whose change a shopper or the store owner can see adds its line under `[Unreleased]`, in the section that fits (DEV-20).

## [Unreleased]

The store moved here from `sugchh/ak-labs` on 1 January 2027, without the example shop that it began in. What is listed is what it does today. What the example shop's pages did went with them.

### Added

- About opens in the store's own design, with its header, phone menu and footer. It shows as it was drawn: a greeting, the title, a sentence and a button beside six photographs, then "Who runs the stall" on a band of cloth, and "How the stall works" on green with its icons.
- You edit every word and photograph of About in the admin panel, and the form says under each field where it shows. Each part takes as many or as few things as you give it, with six photographs at most.
- You edit the links of the header, the phone menu and the footer in the admin panel, and the sentences of the bar over the header. A link shows only while its page exists, and a saved change shows at the next visit.
- Business details, a setting in the admin panel, holds what the footer says of the seller: the names, the GSTIN, what the store is, the WhatsApp number, and when someone answers. An emptied field shows nothing.
- A link typed by hand has to be a path of this store, or a web, email or phone address. The admin panel refuses anything else, and the reason stays beside the field.
- The store has its finish, "paper on cloth": soft shadows in the store's own dark brown, a button that gives a little under a press, and nothing that moves for a shopper who asked for less motion.
- A page that couldn't load says so in the store's own words, and in the browser's tab, with another try and a way home. One that couldn't load at all has the logo too.
- A link pressed without a connection leaves the page as it is and says "You're offline." Its button "Try again" presses the same thing again. A page that doesn't come in ten seconds says so too.
- A phone's Back closes the open menu first, and a second Back leaves the page. A finger can drag the menu shut.
- After a link, the keyboard goes on from the top of the new page, and a screen reader hears its heading. "Skip to content" is the first link of a page.
- A browser with JavaScript off reads that the store needs it, and the WhatsApp number to write to.
- The straight quotation marks and apostrophes that you type show as curly ones. Feet and inches, such as 5'6", stay as you type them.
- An address with capital letters opens the page, and a name that you type with them is saved in small letters.
- A photograph's new description or new file shows on every page at its next visit.
- A link that you type to a file opens it, also when the file's name has capital letters.
- The SEO tab of a product shows the address that a shopper will open, as a page's does, and its buttons that write the title for you work there too.
- A cart belongs to whoever is signed in, and nobody can put one on another shopper's account. Many changes to one cart at the same moment are saved one after the other. A cart that holds a product you deleted still opens, without that line.
- The products, options, orders and accounts are in the admin panel. No page shows them to a shopper yet.
- A published product shows to shoppers only while it is complete, with its price, its parcel's weight and size, a photograph with its words, and the rest. A 0 counts as missing. Its page, every link to it and its category follow at the next visit, also when what it lacks is a deleted craft or the price of one of its options.
- After each save of a product or an option, the admin panel says whether shoppers can see it: "Saved. This product is on sale", or what it still needs. The product's form lists each thing by its name, and a press on it opens the field.
- The list of products says in a column whether shoppers see each one. "Hidden from the store" lists those that they don't, with what each needs, and another link the products without a size of their own.
- A weight under 20 g asks whether it is in grams, as you type it.
- A material and a making method say which words their products may use, such as "silk" or "hand painted". A product that claims what none of them backs is hidden, and its form names the word.
- A photograph without its words is left out of its product's page, and the product stays on sale with the others.
- Search engines read a product's name, price and photographs from its page, and no price or stock while the price is missing.
- Until there is a home page, the store's first address leads to About.
- A change reaches `main` only through a pull request whose check is green, for you too, and becomes one commit there. Each is tested on a real database, in a browser at a phone's and a laptop's width, and for speed on a slow phone. One that changes only docs skips these.
- GitHub emails you when a package on `main` gets a serious security advisory. Dependabot proposes package updates every Monday at 09:00, and leaves a new major version to you.
- A photograph that you add is turned upright and keeps nothing of where it was taken or by which camera. The admin panel takes JPEG, PNG and WebP, up to 10 MB each and 12 at a time, and says in plain words why it refuses a file.
- You mark the point of a photograph that must stay in view, with "Edit Image", and every page that cuts the photograph keeps it. Each photograph has a small copy for emails and lists, cut round the same point.
- A product's photographs stand in the shop in the order of its form. The first is also the one on the card, unless you mark another as the main photograph. The list of products shows it beside each name.
- The list of photographs says where each one shows, and marks those that nothing uses. Deleting one removes its file and its small copy.
- A photograph can be saved before it has its alt text, and stays hidden on a product's page until then.
- A photograph that doesn't load shows its words in its place, and a product's first photograph is downloaded once.
- Photographs can be kept in the development bucket at Cloudflare, by four settings. The store stops at a bucket whose name doesn't say that it is for development.
