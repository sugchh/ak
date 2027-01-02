import type { ReactNode } from "react"

import { aboutOf, type Named } from "@/lib/told"

import "./verdict.css"

/**
 * The reasons that a product is hidden, or what would be better of it: what each is about, and what is wrong. `toField`
 * draws the button or the link that opens the field, round its words, and the whole row takes a press on it.
 */
export const Reasons = ({
  reasons,
  toField,
}: Readonly<{
  reasons: readonly Named[]
  toField: (reason: Named, words: ReactNode) => ReactNode
}>) => (
  <ul className="verdict__reasons">
    {reasons.map((reason) => {
      const { label, where, says, at } = reason
      const about = aboutOf(reason)
      return (
        <li key={`${about} ${at.list} ${at.id} ${at.path} ${says}`}>
          {toField(
            reason,
            <>
              {about && `${about}, `}
              <strong>{label}</strong>: {says}
            </>
          )}
          {where && <span className="verdict__where">{where}</span>}
        </li>
      )
    })}
  </ul>
)
