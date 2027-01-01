import type { Plugin } from "payload"

const PARTS = [
  "@/components/feedback/refused-reasons#RefusedReasons",
  "@/components/admin/open-field#OpenField",
]

/**
 * Keeps the reasons for a refused save on the form of every collection and setting (refused-reasons.tsx), and
 * opens the field of it that a reason leads to (open-field.tsx). It stands after the other plugins, so it has
 * theirs too.
 */
export const keepReasonsPlugin: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) => {
    const { components } = collection.admin ?? {}
    const beforeDocumentControls = [...(components?.edit?.beforeDocumentControls ?? []), ...PARTS]
    const edit = { ...components?.edit, beforeDocumentControls }
    return { ...collection, admin: { ...collection.admin, components: { ...components, edit } } }
  }),
  globals: (config.globals ?? []).map((global) => {
    const { components } = global.admin ?? {}
    const beforeDocumentControls = [
      ...(components?.elements?.beforeDocumentControls ?? []),
      ...PARTS,
    ]
    const elements = { ...components?.elements, beforeDocumentControls }
    return { ...global, admin: { ...global.admin, components: { ...components, elements } } }
  }),
})
