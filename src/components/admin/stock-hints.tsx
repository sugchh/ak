"use client"

import { useField, useFormFields } from "@payloadcms/ui"

import type { Product } from "@/payload-types"

import "./product-form.css"

/**
 * Beside a product's stock nature: what the count means for one that is made to order (CAT-27), and whether a small
 * batch of one is in truth one of a kind (CAT-28).
 */
export function StockHints({ path }: Readonly<{ path: string }>) {
  const { setValue, value } = useField<Product["stockNature"]>({ path })
  const count = useFormFields(([fields]) => fields["inventory"]?.value)
  const hasOptions = useFormFields(([fields]) => fields["enableVariants"]?.value) === true
  return (
    <div role="status" className="hint">
      {value === "made_to_order" && (
        <p>
          {hasOptions ? "The stock count of each option" : "The stock count"} is how many orders the
          store takes. At 0 it takes none.
        </p>
      )}
      {value === "small_batch" && !hasOptions && count === 1 && (
        <p>
          Was only one made?{" "}
          <button
            type="button"
            className="offer"
            onClick={() => setValue("one_of_a_kind" satisfies Product["stockNature"])}
          >
            Make it One of a kind
          </button>
        </p>
      )}
    </div>
  )
}
