"use client"

import { FieldDescription, FieldError, FieldLabel, fieldBaseClass, useField } from "@payloadcms/ui"
import { mergeFieldStyles } from "@payloadcms/ui/shared"
import type { NumberFieldClientComponent } from "payload"
import { useState } from "react"

import { amountProblem, paiseTyped, rupeesTyped } from "@/lib/money"

/** The form stops at an amount that the store would refuse, and says why beside it. */
const validate = (paise: unknown) => paise == null || (amountProblem(paise) ?? true)

/**
 * The field of an amount in the admin panel, in Payload's own looks: typed in rupees as people write them, with or
 * without commas, and kept in paise. It takes no letter, as Payload's field for a number doesn't, and it never rounds
 * what was typed.
 */
export const RupeesField: NumberFieldClientComponent = ({ field, path: ownPath, readOnly }) => {
  const { customComponents, disabled, path, setValue, showError, value } = useField<unknown>({
    potentiallyStalePath: ownPath,
    validate,
  })
  // What is being typed stands as it is until the store owner leaves the field.
  const [typed, setTyped] = useState<string | null>(null)
  const { label, required = false, admin: { description } = {} } = field
  const isOff = Boolean(readOnly) || disabled
  const looks = [fieldBaseClass, "number", showError && "error", isOff && "read-only"]
  return (
    <div className={looks.filter(Boolean).join(" ")} style={mergeFieldStyles(field)}>
      {label && <FieldLabel label={label} path={path} required={required} />}
      <div className={`${fieldBaseClass}__wrap`}>
        <FieldError path={path} showError={showError} />
        <input
          id={`field-${path.replaceAll(".", "__")}`}
          name={path}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          disabled={isOff}
          value={typed ?? (typeof value === "number" ? rupeesTyped(value) : "")}
          onBlur={() => setTyped(null)}
          onChange={({ target }) => {
            const paise = paiseTyped(target.value)
            if (paise === undefined) return
            setTyped(target.value)
            setValue(paise)
          }}
        />
        {description && <FieldDescription description={description} path={path} />}
        {customComponents?.AfterInput}
      </div>
    </div>
  )
}
