# The admin panel says what a form was opened on, and keeps every rule by reading the config

Payload writes the whole of a document back at each save. So a tab that was opened before another tab's save would undo that save, and could open a paused store again (CAT-22, CAT-50). Its own check covers the form at the first letter with a dialog that can only reload, which loses what was typed. Its forms also show the browser's own error when the line is cut, and wait for ever after some failures (CAT-33).

- **Every save of a form names the state that the form was opened on**, in a header. The store compares it with the newest state while it holds the document's row, so of two saves at one moment one is refused. A bulk edit reads all that it changes before it writes the first, so it has the list to itself meanwhile. A shopper, who may change their own carts alone, never has: with many of them they could keep everybody else from theirs. A request without the header opened no form, and isn't refused: the store's own code, or a press of Payload's that sends no form.
- **The header is added where the panel's requests leave it**, in one part that stands between Payload's screens and the browser's fetch. The same part turns a lost line and an ended session into plain words. It knows the form's own last save, which a form that saves itself may not have heard of as the next one leaves.
- **A form with something unsaved stays open once its owner is signed out**, and is saved as they come back. Where somebody else comes back, they read whose words it holds before any of them is saved, by a press or by the form itself, since the store would record a changed price under their name.
- **A form that shows a customer's details isn't kept**: an account, an order, a cart, an address or a payment. What it shows would stay on the screen for whoever uses the browser next, and that weighs more than what was typed there.
- **A rule that holds for many lists is a plugin over the config.** It finds what it is about by itself: each list and setting, each amount and count, each page that saves itself as a draft. What a later step brings has the rule without asking for it, and the check stops where a decision is needed.
- **What is recorded of a price, a count or a Business detail is a row for each change**, with the name of who made it. So it says nothing of a later save that left the value alone, and stays when an account goes.
- **Each address that a product was published at is a row that leads to the product**, and not to another address. So a third move needs no chain. No other product is given the address, or the links that shoppers have to the first would open the second. It is free again once the first is deleted for good.
- **The store itself reads those rows at a shopper's visit, without the access rules** (`src/lib/data/old-addresses.ts`). Nobody else may read them, since they also name what is hidden. The product that an address leads to is read with the rules on, so a shopper learns of none that they can't see.

## Considered options

- **Payload's `updatedAt` in what the form sends.** It is there, but a form that saves itself sends an old one when two saves follow each other closely, a setting that nobody has saved has none, and "Revert to published" sends an old document on purpose.
- **Payload's lock on a document.** It is between two people, and not between two tabs of one. Whoever takes the document over saves over the other.
- **The time and the name of the last save, as Payload keeps them in its versions.** They are those of the document. A price that Asha changed would read as Bela's once Bela mends a word.
- **A redirect from one address to the next.** Each move would add a step to the chain, and an address that came back would lead round in a ring.

## Consequences

- A screen that saves by a request of its own sends the header by itself, as the count in the list of products does.
- The part that reads the panel's requests knows Payload's addresses and the shape of its answers. So an update of Payload has to be tried in each kind of form and list, with the line cut and with the session gone.
- An order takes stock off with no save, so an open form of the product doesn't know of it, and would write its own count back. Step 10 has to say what a sale does to an open form.
