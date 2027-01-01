/** The lists whose documents may move, each with the folder of their addresses. */
const FOLDERS = { products: "/products" } as const
export type Moving = keyof typeof FOLDERS
export const isMoving = (list: string): list is Moving => list in FOLDERS

/** The address of a document of one of them, by the name that it has there. */
export const addressIn = (list: Moving, name: string) => `${FOLDERS[list]}/${name}`
