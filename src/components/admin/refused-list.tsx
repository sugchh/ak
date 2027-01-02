"use client"

import { Banner, useWatchForm } from "@payloadcms/ui"

import { inLine, namesOnWay, wayTo } from "@/lib/way-to-field"

import { useOpenField } from "./open-field"
import { TextButton } from "./text-button"
import { useFormConfig } from "./use-form-config"
import { useRefused } from "./use-refused"

const words = (label: unknown) => (typeof label === "string" ? label : "")

/**
 * Names over the form each field that kept a save or a publish from passing, in plain words, and opens one at a press
 * (CAT-67). A page that saves itself as a draft loses Payload's own marks at the next pause. So a reason stays here
 * until its field is changed, or the page is published.
 */
export function RefusedList() {
  const { fields } = useWatchForm()
  const reasons = useRefused()
  const openField = useOpenField()
  const config = useFormConfig()
  if (reasons.length === 0 || !config) return null
  const hasDrafts = Boolean(config.versions && config.versions.drafts)

  return (
    <Banner type="error">
      <p style={{ margin: 0 }}>
        {`This isn’t ${hasDrafts ? "published" : "saved"} yet. ${reasons.length === 1 ? "One thing is" : "These things are"} missing or wrong:`}
      </p>
      <ul style={{ margin: 0, paddingInlineStart: "1.25rem" }}>
        {reasons.map(({ path, message }) => {
          const way = wayTo(config.fields, path, (at) => fields[at]?.value)
          return (
            <li key={path}>
              <strong>
                <TextButton
                  onPress={({ currentTarget }) => openField(currentTarget.closest("form"), path)}
                >
                  {way ? inLine(namesOnWay(way, words)) : path}
                </TextButton>
              </strong>
              {`: ${message}`}
            </li>
          )
        })}
      </ul>
    </Banner>
  )
}
