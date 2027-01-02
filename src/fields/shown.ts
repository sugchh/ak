import type { Condition } from "payload"

/** What a field for words may want of the admin panel besides what stands under it. */
type Admin = Readonly<{
  components?: { Cell?: string; afterInput?: string[] }
  condition?: Condition
  disableBulkEdit?: boolean
  rows?: number
  width?: string
}>

/**
 * What a field for a few words that shoppers read says under it: where it shows, and how long it may be (CAT-62), such
 * as "Shown on Crafts of India, under the craft's name. Up to 120 letters." Words that are longer stay in the field as
 * they were typed or pasted, and the form refuses them.
 */
export const shown = (where: string, letters: number, admin: Admin = {}) => ({
  admin: { ...admin, description: `${where} Up to ${letters} letters.` },
  maxLength: letters,
})
