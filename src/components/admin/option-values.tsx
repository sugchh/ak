import { VariantOptionsSelector } from "@payloadcms/plugin-ecommerce/rsc"
import type { ComponentProps } from "react"

import { fieldId } from "@/lib/field-address"

/**
 * The value that an option is chosen by, such as Small, in the shop plugin's own field. The plugin gives it no id, so a
 * reason that leads here would open nothing (CAT-12).
 */
export const OptionValues = (props: ComponentProps<typeof VariantOptionsSelector>) => (
  <div id={fieldId(props.path)}>
    <VariantOptionsSelector {...props} />
  </div>
)
