# What tickets 4 to 11 left to build with, and what bites

For whoever builds the next steps. "FRM-9" and the like are rules of [step 1](../spec/01-store-frame.md). Everything here was run, unless it says otherwise.

## Parts to build with

Take these before you draw a part of your own. Each file says at its top what it is.

| What you need                        | Where it is                                                                                                                                                                                                                                                                                              |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The page's column, and its frame     | `pageContainer` and `pageFrame` in `lib/layout.ts`. A band of cloth crosses the screen, so each part of a page takes the column by itself.                                                                                                                                                               |
| A sheet of one centred thing         | `centredSheet` there. A product's page draws the sheets of a page that lies on cloth (`SHEET` in `components/product/product-page.tsx`). The sheet for a form, and the card, come with the first step that draws them: `shadow-rest`, `rounded-md md:rounded-lg`, and an edge by `forced-colors:border`. |
| A phone's side padding in large text | `phoneInset4`, `phoneInset6` and `phoneInset8`: they grow with the screen and not with the text (FRM-72).                                                                                                                                                                                                |
| A button, or a link drawn as one     | `buttonVariants()` in `ui/button-variants.ts`, with `formButton`, `rowButton`, `pillLink`, `stepButton` and the two of the full-screen photograph.                                                                                                                                                       |
| A button that waits                  | `WaitingButton`, or `SubmitButton` in a form. It keeps its width and its focus, and wants no `disabled`.                                                                                                                                                                                                 |
| A link                               | Next.js's own `Link`, and `WrittenLink` for an address that the store owner typed. `textLink` is the look of one in a sentence.                                                                                                                                                                          |
| Words from the admin panel           | `WrittenWords`, `WrittenHeading` and `Prose`. They turn the marks curly, and keep counts, prices and phone numbers whole. Inside a button, wrap them in one `<span>`, since a button is a row of boxes.                                                                                                  |
| An icon                              | `icons/drawn.tsx`, for all that the server draws. Lucide's own part is a script wherever it is drawn: one icon of it costs every page 1 KB. Only code that comes at a press takes `lucide-react`, and a test holds that.                                                                                 |
| A photograph                         | `PagePhotograph`, and the class `hairline`.                                                                                                                                                                                                                                                              |
| An amount                            | `formatINR` and `deliveryAmount` in `lib/money.ts`, from paise. A field for one that the store owner types is `amount()` in `fields/amount.ts`, which the admin panel shows in rupees and holds to ₹0 to ₹10,00,000.                                                                                     |
| A row that opens what is under it    | `ui/fold.tsx`, with no script.                                                                                                                                                                                                                                                                           |
| A row of photographs to swipe        | `lib/use-slide-track.ts`, which says which one is shown.                                                                                                                                                                                                                                                 |
| A notice, a loader, an error page    | `ui/notice.tsx`, `feedback/page-loader.tsx`, and `feedback/error-state.tsx` with its sheet.                                                                                                                                                                                                              |
| Something that opens over the page   | `ui/sheet.tsx`. Its code comes at a press by `useOnDemand`, which says whether a key was pressed: give that to `isByKey`, and the sheet is there at once. A dialog or a menu needs `useCloseOnBack` and `useIgnoreSecondPress` by itself.                                                                |
| What a form says                     | The forms' kit waits in the old repo until ticket #21 builds the first form: [from-ak-labs.md](../from-ak-labs.md) names its files.                                                                                                                                                                      |

`theme.css` has the states as variants: `answer:` under a pointer and a press alike, `over:` a pointer alone, `pressed:`, `off:`, `on-khadi:` and `worded:`. Its utilities `press`, `press-icon`, `leans`, `hairline`, `focus-inset` and `label-in` hold the movements.

## The design

- `DESIGN.md` is the one source of values. Change its front matter first, then `theme.css`, then run `pnpm cn:tables`: tests hold all three together. The lint names the store's own class for each of Tailwind's that `theme.css` takes away. The lint reads every file of `src/components`, `src/lib` and `src/app/(store)`, a new folder's too, and the strict types hold every file.
- To put a page beside its drawing: read the drawing's file from the canvas ([design.md](../spec/design.md)), serve it from a folder outside the repo, and take both pictures with Playwright at the drawing's size and two pixels a point. Look at them side by side, and read each value from the drawing's styles. `about.e2e.spec.ts` and `errors.e2e.spec.ts` hold the drawings' numbers that way. No drawing and no picture of one goes into Git.
- The space between the drawn widths is nobody's drawing. Compare at 768 and 1,024 px too: what stands one under another shares its edges (FRM-62).
- A box marked `@container` has no width of its own. Inside a flex row its words collapse to one letter a line.
- In forced colours a button marked `aria-disabled` isn't greyed by the browser, as a `disabled` one is. `theme.css` does it.
- Next.js lets a page ask for a photograph at quality 75 alone, unless `next.config.ts` names another. At 90 About's took 2.8 s to paint on the slow phone, over the 2 s bar.

## The frame and its pages

- `src/app/(store)/layout.tsx` reads `readFrame()` once, and hands it to the bar, the header, the menu and the footer. A label, a column and a sentence are curly from there.
- **A new page** goes into `src/app/(store)`. One that code draws goes on the list `OWN_PAGES` of `lib/own-pages.ts`, and one whose words are a page of the admin panel on `WRITTEN_PAGES`. `own-pages.test.ts` fails until it does, and lists the links that wait for a step (`LATER`): take one off as its page comes. It gets a row in `tests/e2e/pages/pages.ts`, and its row in `tests/lhci/budgets.mjs` loses `step` and `waits`.
- A page that the store owner writes under another name than About opens nowhere until step 7, and a link to it shows nowhere.
- `/` leads to About by a redirect in `next.config.ts`. Next.js looks there before it looks for a page, so ticket #18 takes it away with the home's first commit.
- **There is no `loading.tsx` in `(store)` yet**, though a product's page is the store's second. #13 or #18 adds it, whichever comes first. With one, an address that names nothing answers 200 when its page is drawn at each request (FRM-31), and a page's words wait behind the loader for a browser without JavaScript. Try then what no page of the frame could show: two waits at once, Back from a loader, and a lost Back.
- `(store)` has no `not-found.tsx` (FRM-10, issue 13), so an unpublished page is a real 404 with Next.js's own words. That page names no language, which `errors.e2e.spec.ts` holds as its one known fault.
- At Back a browser takes whatever answer it kept, unless the answer says `no-store`. Payload's API says nothing, so `next.config.ts` says it for `/api/users/me`. An answer about the shopper that a later page reads in the browser wants the same.
- A new list or setting takes the hooks of `hooks/redrawFrame.ts`, or shoppers see its old words for up to an hour: the frame names that time for every page, so what changes with time alone is worked out again every hour (CAT-64). `redrawFrame.test.ts` fails until it has them, or a reason to need none.
- A new list that a link may lead to needs its address in `lib/link-address.ts`, and what is for sale in it in `lib/data/frame.ts`. TypeScript names both. Once its pages are there, `pagesAmong` in the same file has to know them too, which nothing names: until then it leaves the link out. So it does with the crafts now: step 6 adds them, as it knows the products.
- A hook that calls `revalidatePath` throws outside Next.js. A script or a test that saves the Header, the Footer, Business details, a page, a product or a list that one is chosen from, or changes or deletes a photograph, passes `context: { disableRevalidate: true }`.
- Every script of the frame counts on every page. `/about` loads 154.4 KB of its 155: `node tests/lhci/first-load.mjs` says so after a build. Keep looks in CSS and on the server, and hand icons to an island as props. An error page of a route and `global-error.tsx` are in every page's first load too.
- `global-error.tsx` carries its own style, since each stylesheet and typeface that it imports would be sent with every page, the admin panel's too. `global-error.test.tsx` holds its imports and its values.
- Next.js serves a `favicon.ico` of `src/app` from its top folder alone, so the store's is `public/favicon.ico`.

## Products, and the lists around them

- **Each group of a product's fields is a file in `collections/Products`:** `words`, `photographs`, `facts`, `stock`, `price`, `selling` for the invoice and the courier, `lists` for its craft, its item type and its category, `sku`, and `address`. `index.ts` puts them together with the shop plugin's own. Two tickets that change a product can each keep to a file.
- **No field of a product but its title is required**, since a save may lack what a shopper has to see: the verdict (#8) says what is missing. So a page that reads a product leaves out what isn't there, and `lib/product.ts` does that for the product's page.
- The name of a craft, an item type, a category, a material and a making method is its `title`, labelled "Name", as for every other document.
- **`priceInINR` is the one price**, in paise, on a product and on each option. The plugin makes that name of the currency and reads it. Once a product has options its own price, count and SKU mean nothing, and `offerOf` in `lib/product.ts` gives the option's.
- `stockNature` holds one of four words, and `stockLine` in `lib/product.ts` says what each says to a shopper (CAT-3). With no `default`, TypeScript names each place that a fifth has to go to.
- **Whether shoppers see a product is `verdictOf` in `lib/verdict.ts`, and nothing else** ([ADR 9](../adr/0009-whether-shoppers-see-a-product-is-worked-out-at-each-read.md)). A new rule is a line there, with the field that it leads to, and the words that stand after the field's label. Ask `verdictsNow(req)` for every published product, as a cart or a payment has to (#28), and hand on the `req` of a change, so that it asks by its own connection.
- **A product in a test needs all its facts, or no shopper reads it.** `productCalled()` in `tests/stack/product.ts` has them but for what it is chosen from, `listsFor(payload)` makes that once in a store, and `optionOf()` is a whole option. In the browser tests `diaryOf()` gives the sample diary's.
- The form's message after a save comes from the store: `collections/Products/verdict.ts` puts it in the place of "Updated successfully." in the answer to a save of a product or an option. The panel asks `/api/products/<id>/verdict` again after each save, each drawer that closes, and each time somebody comes back to the tab.
- A field opens by its address, such as `/admin/collections/products/7#field-parcel__grams`, in the form of every list and setting, whichever of its tabs holds it. `openField()` in `components/admin/open-field.tsx` does it on a page that is open. CAT-67 and SEO-10 want the same.
- The label of a field in a reason is read from the config, so a field that moves or gets another name needs no change there.
- Payload draws the `Cell` of a `ui` field in the form too, without a row.
- Who reads a product or an option is in `access/shownProducts.ts`, for the pages and for Payload's API alike. Anyone can write `draft=true` or `trash=true` in an address, and an option is published by itself under a title that says its product's. Payload shows the versions of a collection to whoever has signed in, a shopper too, until it has `readVersions`.
- A draft is saved without its checks, so it may hold an amount that the store would refuse. Publishing refuses it. A page that the admin panel previews has to stand all the same. The panel and the message of a save name each such thing, by `refusedToPublish()` in `lib/data/refused.ts`, which has Payload ask each field as Publish does. So a new check of a field needs no line in the verdict.
- Materials and making methods are lists, so that the store owner can add to them. What each lets a product claim is ticked on its own form, and `lib/claims.ts` reads it. A handwoven product names its loom, and a claim of natural dyes its dyes, as an "other fact" called Loom or Dyes. The claims are read in the facts too, and in the names of the materials and the making method, whose own forms ask for a tick for what their name says (CAT-54). What the parcel doesn't hold claims nothing, and in the care a material is the cloth that it is wiped with.

## The product form, and every form of the admin panel

- **The order of a product's fields is CAT-16's:** the verdict first beside the form, then what the SKU and the address are made of, and nothing under the photographs, which grow. `src/product-form.test.ts` holds it. A new field goes into the tab that it belongs to, before the photographs or a list that grows.
- **What only one thing may have is `onlyOne()` in `fields/only-one.ts`** (CAT-52): an address, a craft's word, an item type's code. It counts what was published, a newer draft and the trash, and its refusal names the other. Whoever is published with a value keeps it, whatever a draft asks for. A list with such a field goes on `LISTS` in `lib/data/taken.ts`. A SKU is the product's or an option's, so it has its own in `lib/data/skus.ts`. `waitForNames` has one such save wait for another, since no row in the database says that a name is free.
- **What somebody types by hand is refused in a draft too, by `inDraftsToo()`**: a SKU, a product's address, a craft's word. Payload shows no reason beside a field of a refused draft, so such a field has `WhyNot` of `components/admin/why-not.tsx` under it. The address of a page or a craft follows its title at each pause, so a draft may pass through one that is taken, and Publish refuses it.
- **Who has something is asked by `whoHas()` in `lib/data/who-has.ts`.** The table of a list with drafts keeps what a draft was first saved with, also once the draft has something else, so a plain `find` with `draft: false` names a document in whose form nobody would find it. For the same reason no address is `unique` in the database.
- So **a product in a browser test needs a SKU of its own**: `diaryOf()` gives one, and `ownSku()` another. A case that waits with an offered SKU in a form types its own, or another case takes the number meanwhile.
- `GET /api/products/offer` says what the form offers before anything is saved: the next SKU, and a free address (`lib/data/offers.ts`). `components/admin/offers.tsx` puts them in their fields until somebody types there, and asks again once a drawer has closed or a save has ended. A save without an address gets one in the same way, so no seed and no script has to make one up.
- **Every form asks before it is left with something unsaved** (CAT-21). `plugins/keepReasons.ts` puts `UnsavedForm` into the form of each list and setting, a later one's too, and `LeaveGuard` round the panel asks. A form that isn't Payload's own, such as Create shipment's (#38), calls `useUnsaved()` of `lib/unsaved.ts`, with the name of its drawer if it is in one. In a drawer whose form says nothing of itself, what somebody types counts by itself, and a choice from a list doesn't.
- Payload asks by itself before a link is followed, but for a form that saves itself. It asks nothing at Back, at Esc and at a press beside a drawer. Next.js's router hears Back once the browser has gone, so `leave-guard.tsx` listens before it does, goes back to the form, and then asks.
- **Payload leaves the form by itself when the session runs out, and when somebody signs out in another tab.** `lib/panel-line.ts` holds that page back while something is unsaved, and says where to sign in. That tab has forgotten who is signed in by then, and `panel-guard.tsx` has Payload ask once somebody comes back to it, or the form would be "locked" by its own owner. A drawer isn't held: Payload closes them all in the same moment, with what was typed there.
- At Back a page of the panel shows as it was left, and Payload reads it again a moment later. What somebody types before that is gone, in a test too: wait for `networkidle`. A list that was the tab's first page has nothing in its step of the history that the router knows, so `leave-guard.tsx` opens it by its address.
- An option stays in the database without its product once that one is deleted for good. Ask for its product by `numberOf()` of `utilities/number-of.ts`, which gives none for it.
- Payload's form asks a field's `validate` without a `path`, though the types have one. Take the field's `name`.
- Payload's `setModified(false)` comes with a refused save too, so whether a form is unsaved is that, or that its last save was refused (`useFormSubmitted`).
- `custom` fields that only draw something are of the type `ui`, with `disableListColumn`, or the list offers them as a column. Payload keeps them out of a bulk edit by itself.

## The admin panel's rules for every list

[ADR 11](../adr/0011-the-panel-says-what-a-form-was-opened-on.md) says why they are as they are. `src/editing-rules.test.ts` reads the config, and fails for a new list, setting or field until it has each rule or a reason not to. A plugin that changes fields goes through them by `mapFields()` of `plugins/map-fields.ts`, which knows each place that holds some.

- **`collections/versions.ts` has the two ways to save.** A page of the store takes `savesItself`, and a product and its options `savesOnPress`. Whatever saves itself is held to CAT-67 by `plugins/wholeToPublish.ts`: it needs `custom: { isHeading: true }` on the field that is its heading, and its links come from `link()`, which marks them.
- **A craft has drafts now.** So one that is made in code, in a seed or in a test, needs `_status: "published"`, or no shopper sees it and no link to it shows. Its page, its preview and the draft beside its form are ticket #17's. That ticket gives `Crafts` its `livePreview` and `preview`, and `utilities/generatePreviewPath.ts` its folder. The widths of the preview are there for every list.
- **A page that reads a draft asks `isDraftShown()`** (`lib/data/draft-shown.ts`), and never Next.js's own draft mode alone: the browser keeps that one's cookie after the store owner has signed out.
- **A field that shoppers see takes `shown(where, letters)`** (`fields/shown.ts`), which says under it where it shows and how long it may be.
- **Each amount that somebody types, each `inventory` and all of Business details are recorded** (`plugins/recordChanges.ts`), with who changed it under the field. Another setting that holds such a thing, as the one for order alerts will, goes on `WHOLE` there. A field that draws itself, as an amount's does, has to draw `customComponents.AfterInput`.
- **What products are chosen from takes `refuseWhileUsed(field)`** before it is deleted.
- A bulk change waits for each save in its list, and they for it, by `waitForList` and `waitForDocument` in `lib/data/one-at-a-time.ts`. An endpoint of the store's own that saves a document calls `waitForDocument` before it reads it, as the count does.
- **A list whose pages may move takes `keepAddress` and `noMoveAmongMany`**, and its page asks `addressNow` before it says that there is none (SEO-11 wants it for every page). Its name goes into `FOLDERS` of `lib/folders.ts`. From then on no other document of the list is given an address that led to one of them, until that one is deleted for good. A move asks first: `publish-asking.tsx` at Publish, `restore-asking.tsx` before a version is brought back, and a publish of many from the list moves none.
- **An amount is in rupees in the filters of a list and where two versions are compared too**, and `plugins/inRupees.ts` finds each one. Payload looks for a field's own filter among the outermost fields of a list alone, so such a list has a view of its own, `components/admin/rupees-list.tsx`. The address of the list keeps paise, as the API does.
- The count in the list of products is saved by an address of its own, `/api/products/:id/count`. A plain `PATCH` of a product with a newer draft writes that draft over what shoppers see, and hides the product. So does one of a page or a craft.
- Payload hands an error's words to its message as they are, and waits for ever for the form's own preferences once they fail. `lib/panel-line.ts` stands before both. Throw an `APIError` with `isPublic` true for words that the store owner should read.
- `components/admin/refused-list.tsx` names each refused field over the form, and opens one at a press by `useOpenField()` of `open-field.tsx`.
- After a refused publish a form that saves itself forgets Payload's own marks at the next pause. The list over the form keeps a reason until its field is changed.

## Photographs

[ADR 10](../adr/0010-photographs-are-opened-in-a-process-of-their-own.md) has the reasons.

- **Every way to add one goes through `hooks/rewriteUpload.ts`**, which writes it again: upright, without its place and its camera, in its own kind by its bytes. So a file that a test sends comes back in other bytes, and its name ends as its kind does. The rules and their words are in `lib/photographs/limits.ts`, for the browser too. Another list that takes files wants the same hook, such as the reviews of step 20.
- **`sizes.small` is the small copy**, a JPEG of 320 by 400 pixels for emails and lists, which every photograph has. Nothing else needs to ask for the file itself at a small size.
- **The marked point is `focalX` and `focalY`**, in percent. `PagePhotograph` cuts round it wherever its box is of another shape than the photograph, and so does Payload for the small copy. A part that cuts a photograph without `PagePhotograph` sets `object-position` by itself.
- **`mainOf` in `lib/photographs/main.ts` gives the one photograph that stands for a product**, on a card or in a shared link: the marked one, or else the first. The gallery keeps the store owner's order all the same.
- Payload is given `lib/photographs/payload-sharp.ts` in place of sharp. Without it, a WebP is written again each time that its marked point moves, and loses a little of its detail each time.
- A file is handed out only while its photograph is on the list (`access.read` of `Media`), so an old address answers 403, and never 404.
- **Where one shows is found by the fields** (`lib/photographs/uses.ts`). A new field that takes a photograph is counted by itself, and `photograph-uses.int.spec.ts` fails until it has a case there.
- **A photograph that is deleted leaves an empty place, and nothing may be stuck on it** (CAT-58). A product's rows without theirs go at each read (`lib/photographs/gone.ts`), and a field that takes one photograph isn't `required`: the page leaves its place out.
- The bucket has a fake, `tests/fakes/s3.mjs`. `tests/int/bucket.int.spec.ts` is the one file that runs with it, since the store reads its settings as its config is read. `pnpm check:bucket` tries the real one, with the keys of your `.env`.
- Payload's `uploadEdits`, which cut a photograph, stand in the address of the request and not in its body. They reach Payload as text.
- Next.js turns `new URL("./file", import.meta.url)` into an address for the browser, also in code of the server. Make a path from `fileURLToPath(import.meta.url)` instead. The quick build doesn't notice, and the whole one fails.

## Moving between pages, and the line

- `lib/offline.ts` stands between Next.js's router and `window.fetch`. It gives a wait ten seconds, goes back over the loaders of pages that never came, and says what didn't come. A form or a button that changes the page by itself calls `ifLost` first, to give back what its press took and to press it again, and `refuse` in place of the change while the browser is offline. It takes each page change for a new step in the history, so a `router.replace` to a page with a loader would go back too far.
- **The router asks for no part of a page again at Back, nor for one that the next page shares.** What it asked for and never got stays empty: a folder of the address, the page itself, or after a lost `router.refresh()` the frame of every page. `lib/router-parts.ts` follows which are missing, by the tree in the request's `next-router-state-tree` and the one in `history.state`. Back to a page that lacks one loads it whole, as does a link while the frame is missing. Before a press starts another page, `letGo` has the router forget the one that is on its way, or the new page would stand in the parts of the old one.
- `components/layout/page-change.tsx` gives the focus to `<main>` after a page change, and reads the page's one `h1` out. A page is its path and its `category`: when step 4 gives a category an address of its own, take `category` and the `<Suspense>` round it out.
- **Chrome calls the window's listeners in the order they came**, capture or not. jsdom calls those that capture first, as the DOM standard has it and as Safari should, which nobody has tried yet. So nothing listens to `popstate` in the capture phase, and whatever has to hear it before the router is there before hydration (`lib/history-steps.ts`).
- Next.js drops the page change that it is at work on when it hears a `popstate`.
- Base UI's Drawer makes a `CloseWatcher` by itself, on Android alone. Two for one sheet would let one Back close two things, hence `hasWatcher`.
- A change of the address closes what is open. So what a shopper ticks in an open sheet stays out of the address until the sheet is closed.
- A page that fails before its first byte is a 500 with an empty document that scripts fill, and so is a page not found. With JavaScript off both are blank, since Next.js has no place for a `<noscript>` there.
- Without an `aria-live` of its own, a `role="status"` is hidden from a screen reader by an open Base UI dialog.

## The shop plugin, until its steps

No page uses the plugin's part for the browser yet. Ticket #28 brings it back, with the files that [from-ak-labs.md](../from-ak-labs.md) names.

- Inside the plugin's `EcommerceProvider`, `useShopOf.ts` keeps what the plugin holds that of whoever is signed in. Read the cart and the addresses again by `useAuth().readShopAgain`, and never by the plugin's `onLogin`: with the cart in hand that merges the cart into itself, which doubles it and deletes it.
- The plugin ends every press on the cart alike. `useCartPress.ts` looks for the new cart object that only a press that worked leaves.
- It takes each answer whenever it comes, also after `onLogout`. One lost read of the stored cart at a page load, and it forgets a guest's cart.
- What the store asks of a cart besides the plugin is in `collections/Carts`, and is here. Nobody but an admin names another's account as its owner. A product or an option that is deleted or in the trash goes out of it before the plugin looks up its price, or the whole cart would be refused. `secret` can't be written over the API, so it is cleared there at a handover. `user.cart.docs[0]`, the newest cart, is the one that the plugin takes for the account's.
- The plugin looks each price up without `req`, and `byOneConnection` in `collections/Carts` hands it the change's own. Without that, most of 20 changes at one moment were refused, and the store stood still for 5 s.
- Payload reads a document, and then writes the whole of it back, so of two changes at one moment the first is lost. Every document and setting takes one at a time, a cart too, by a lock on its row for as long as the change runs (`plugins/refuseOldTab.ts` and `lib/data/one-at-a-time.ts`), and one that waits for three seconds is refused. Two presses that add, or a press while the plugin's merge runs, can still lose a product, since the plugin reads the cart before that: BAG-1 to BAG-4, step 10.
- A refusal to give a guest's cart to an account says nothing of the cart. `useShopOf.ts` asks whether it is still a guest's before it lets go of it, and tries again in ten seconds while it is.
- Step 10 (BAG-13) has rules of its own for two carts. Without them an account with a cart takes the guest's products into it, as the plugin does.
- The plugin has no way to pay, since Stripe stayed behind: `plugins/index.ts` names none. Step 11 adds Razorpay there.

## Types

- Every strict flag is on. The one that surprises most is `exactOptionalPropertyTypes`: a part with `side?: Side` takes no `side={undefined}`, so write `side?: Side | undefined` where a caller may hand one on, or leave the undefined ones out for a part of somebody else's (`defined()` in [from-ak-labs.md](../from-ak-labs.md)).
- A new setting goes on the list in `environment.d.ts`, or its name after a dot is a type error.
- A hook of Payload's gives back nothing where it changes nothing. Name the document in its type, such as `CollectionAfterChangeHook<Page>`, or it is an `any`.
- `expect(answer).toBeOK()` of Playwright gives a promise. Without an `await` its failure comes late, and may land on another step or another case. The lint asks for it now.

## Payload

- A change keeps one of the ten connections to the database until it is saved. A hook that asks Payload for something without its own `req` takes a second one meanwhile, and ten such changes at one moment wait for each other. So pass `req`. A question that gets no connection in five seconds fails (`payload.config.ts`).
- In the live preview Payload gives each page that a link leads to by its newest draft. `readPage` puts the published one's address and state back, so judge a link by what it gives.
- `plugins/keepReasons.ts` puts `refused-reasons.tsx` into the form of every collection and setting, so a refused field keeps its reason, and `open-field.tsx` beside it. In such a part read the fields from `useWatchForm()`, since `useAllFormFields()` gives them a render late. After a new admin component, run `pnpm generate:importmap`, and after a new field, `pnpm generate:types`: `payload.config.test.ts` fails until both files are what Payload writes.
- After a refused save Payload greys Save until something on the form changes. `refused-reasons.tsx` keeps it pressable where no field was the reason.
- Every collection with a name in its address uses `nameInAddress()` in place of Payload's `slugField()`. A folder of `src/app` in square brackets that isn't `[slug]` fails `proxy.test.ts` until it is a name there, or an id.
- Payload reads the email of `forgot-password` before its `beforeOperation` hook, so a NUL there is refused and not taken out.

## Tests

- **One slow job at a time.** `test:int`, `test:e2e`, `test:speed` and a store that you serve yourself share their ports and one Postgres, and two at once stop each other or read each other's store. Builders side by side need a lock of their own: the sessions so far used a script outside the repo that waits for a folder. Before a script signs in or saves anything at port 3200, check which folder its store runs from. The old repo's tests have other ports, 3100 among them, so they don't meet these.
- To run cases again and again, serve one build and point Playwright at it with a config that has no `webServer`. A whole `pnpm test:e2e` builds the store each time.
- `-g` takes a name without its apostrophe. With one it matches nothing and says nothing.
- `expectNoFault` holds a page to `faultsOf`, which are axe and forced colours, and to `storeFaultsOf`: targets of 44 px, and at 100% and 200% no broken word, no line out of its box and no sideways scroll. It enlarges the page's text, so anything read after it is at 200%.
- **The seed's links lead to About with a `category` in its address, which the store takes for another page.** So they lead to `/about?category=2` and the like, and a press of one is a real page change. About is whole once it was fetched ahead, so a case that needs a page change to ask the store calls `loseAhead` first (`line.e2e.spec.ts`). The sample diary's page is another with words of its own, and is drawn at each visit: a case that compares the words of two pages starts there.
- `withAccount` puts the links to Sign in and the account into About, as they will be once step 8 has built their pages. A case that calls `fillHeader` calls it first.
- `openAbout`, `openMenu`, `listen`, `heard` and `enlargeText` are in `tests/e2e/pages/checks.ts`, and `signIn` and `WAYS_BACK` in `tests/e2e/fixtures.ts`. `full-header.ts` puts the header's whole row together, with the buttons that later steps bring. Rich text is in `tests/stack/rich-text.ts`, and a product in `tests/stack/product.ts`: what each product must have is written there alone. A whole product, with its craft, its photographs and its facts, is the diary of `src/seed`, which the browser tests' store holds and `addCatalogue` puts into any other.
- What opens is in the page for a frame before it moves. Wait for it by its own `toBeVisible()`, and then `waitForStillPage`, which can't know that something is coming. For 0.4 s after it opens, a press does nothing and a key does, but for Enter and Space where a key opened it.
- In Playwright 1.66's Chromium, a redirect of a fetch ahead, such as that of `/`, comes as a request of its own whose `redirectedFrom()` is null. So a case that counts requests stops the redirect itself (`frame.e2e.spec.ts`, "are each fetched ahead once a page").
- Before code is there to lead somewhere, a case can put a part into About by its own markup, as `finish.e2e.spec.ts` does with the loader.
- Take a route away with `page.unrouteAll({ behavior: "wait" })`. `page.unroute()` fails the case while a handler is still at work.
- `page.clock.fastForward(10_500)` ends a wait of ten seconds at once, but for a request that is given up by `AbortSignal.timeout`, as a form's is.
- Playwright asks Chrome to close the newest `CloseWatcher` by Escape, hidden from the page. An Escape that the page takes never reaches one.
- Playwright finds no text and no role inside a `<noscript>`.
- `navigator.onLine` is false in Chromium on a machine with no network card but the loopback.
- A touch from CDP carries its own `timestamp`. Without it a flick on a busy machine is too slow to be one.
- The sandbox takes a variable of your shell out of Playwright's workers, so `process.env.X` in a spec is undefined.
- To make a page fail: `failOnTheWay` in `errors.e2e.spec.ts` sends what Next.js sends when a page throws on the server.
- Playwright switches off the browser's memory of whole pages, which Back restores as they were left. `account-link.test.tsx` sends the `pageshow` of one by hand. A route switches off what the browser keeps of answers too. A case about Back and what was kept opens a context of its own, by `browser.newContext()`, and routes nothing in it.
- `tests/int/call.ts` asks Payload's own API for something, as a browser does, with no store running.
- The admin panel's cases run one after the other, since they share the settings. A new case that saves a setting or About joins that file, and one with documents of its own `editing.e2e.spec.ts`. `panel.ts` beside it opens a form once its scripts run.
- A case that reads the redirect of `/` or the page not found names the ticket that changes it, #18 or #13.

## What may surprise you

- `offline.ts` listens for `beforeunload` only while a page is awaited, since Firefox keeps no page for Back that listens for it all the time. Nobody has tried Firefox or Safari: unit tests stand in for the first.
- A cropped photograph keeps its file name, and Next.js keeps its resized pictures by their address for four hours. So `src/lib/photograph-address.ts` puts the time of the last save in the address. The small copy needs the same where a browser may keep it.
