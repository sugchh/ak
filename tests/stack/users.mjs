// The users of the browser tests' store, which seed.ts makes. Payload loses a session when one user
// signs in twice at the same moment, so each of Playwright's parallel slots has users of its own. The second store owner
// of a slot is counted from the end, so half as many slots can run at once.
export const SLOTS = 16

/** @param {string} kind @param {number} slot */
function userOf(kind, slot) {
  if (slot >= SLOTS) throw new Error(`Playwright runs more than ${SLOTS} at once: raise SLOTS`)
  return { email: `${kind}-${slot}@test.com`, password: "not-for-production" }
}

/** A store owner, who opens the admin panel. @param {number} slot */
export const adminOf = (slot) => userOf("admin", slot)

/** A shopper with an account and one order, whose number is the slot's, from 1. @param {number} slot */
export const shopperOf = (slot) => ({ ...userOf("shopper", slot), order: slot + 1 })
