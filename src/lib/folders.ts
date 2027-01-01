/** The lists whose documents may move, each with the folder of their addresses. */
const FOLDERS = { products: "/products" } as const
export type Moving = keyof typeof FOLDERS
export const isMoving = (list: string): list is Moving => Object.hasOwn(FOLDERS, list)

/** The address of a document of one of them, by the name that it has there. */
export const addressIn = (list: Moving, name: string) => `${FOLDERS[list]}/${name}`

/** The name that an address has in the folder of a list, or null for an address anywhere else. */
export function nameAt(list: Moving, address: string): string | null {
  const [, name] = address.split(addressIn(list, ""))
  return address === addressIn(list, name ?? "") && name && !name.includes("/") ? name : null
}
