import { isObject } from "./is-object"

type Fields = Record<string, unknown>

/** The target with the source's fields on top, object by object. An array is replaced whole. */
export function deepMerge<T>(target: T, source: unknown): T {
  if (!isObject(target) || !isObject(source)) return { ...target }

  const merged: Fields = {}
  for (const [key, value] of Object.entries(source)) {
    merged[key] = isObject(value) && isObject(target[key]) ? deepMerge(target[key], value) : value
  }
  return { ...target, ...merged }
}
