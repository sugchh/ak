/**
 * The photograph of a product that stands for it wherever one alone shows, such as a card or the admin panel's list: the
 * one that the store owner marked, or else the first (CAT-25).
 */
export const mainOf = <Row extends { main?: boolean | null | undefined }>(
  photographs: readonly Row[]
): Row | undefined => photographs.find(({ main }) => main) ?? photographs[0]
