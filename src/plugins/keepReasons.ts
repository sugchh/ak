import type { Field, Plugin } from "payload"

const PARTS = [
  "@/components/feedback/refused-reasons#RefusedReasons",
  "@/components/admin/open-field#OpenField",
  "@/components/admin/leave-guard#UnsavedForm",
]

/** The names of the refused fields, over the form. It keeps nothing, and no list or bulk edit offers it. */
const list: Field = {
  name: "refusedList",
  type: "ui",
  admin: {
    components: { Field: "@/components/admin/refused-list#RefusedList" },
    disableBulkEdit: true,
    disableListColumn: true,
  },
}

/**
 * Keeps the reasons for a refused save on the form of every collection and setting, beside their fields
 * (refused-reasons.tsx), names each over the form (refused-list.tsx), opens the field that a reason leads to
 * (open-field.tsx), and says whether the form holds something unsaved (leave-guard.tsx). It stands after the other
 * plugins, so it has theirs too.
 */
export const keepReasonsPlugin: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) => {
    const { components } = collection.admin ?? {}
    const beforeDocumentControls = [...(components?.edit?.beforeDocumentControls ?? []), ...PARTS]
    const edit = { ...components?.edit, beforeDocumentControls }
    const fields = [list, ...collection.fields]
    return {
      ...collection,
      fields,
      admin: { ...collection.admin, components: { ...components, edit } },
    }
  }),
  globals: (config.globals ?? []).map((global) => {
    const { components } = global.admin ?? {}
    const beforeDocumentControls = [
      ...(components?.elements?.beforeDocumentControls ?? []),
      ...PARTS,
    ]
    const elements = { ...components?.elements, beforeDocumentControls }
    const fields = [list, ...global.fields]
    return {
      ...global,
      fields,
      admin: { ...global.admin, components: { ...components, elements } },
    }
  }),
})
