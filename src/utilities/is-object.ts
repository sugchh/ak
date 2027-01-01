/** Whether something is an object with fields, and no list. */
export function isObject(thing: unknown): thing is Record<string, unknown> {
  return typeof thing === "object" && thing !== null && !Array.isArray(thing)
}
