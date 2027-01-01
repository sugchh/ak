import { Pill } from "@payloadcms/ui"
import type {
  BeforeListTableServerProps,
  DefaultServerCellComponentProps,
  UIFieldServerProps,
} from "payload"
import { formatAdminURL } from "payload/shared"

import { readPhotographUses } from "@/lib/data/photograph-uses"

// Where the store uses a photograph, in the admin panel's list of them and on the form of each (CAT-58).

const NOT_USED = "Not used"

type CellProps = Pick<DefaultServerCellComponentProps, "payload"> &
  Partial<Pick<DefaultServerCellComponentProps, "rowData">>

/** The places that use it, or the mark of one that nothing uses. */
export async function UsesCell({ payload, rowData }: CellProps) {
  // Payload draws each part of such a field in the form too, where there is no row.
  if (!rowData) return null
  const id: unknown = rowData["id"]
  const uses = typeof id === "number" ? (await readPhotographUses(payload)).get(id) : undefined
  const [first, ...others] = uses ?? []
  if (!first)
    return (
      <Pill pillStyle="warning" size="small">
        {NOT_USED}
      </Pill>
    )
  return others.length > 0 ? `${first.name}, and ${others.length} more` : first.name
}

/** Each place with a link to its form. What is deleted here goes from there too. */
export async function UsesField({ id, payload }: UIFieldServerProps) {
  // A photograph that is being added has no number, and no uses.
  if (typeof id !== "number") return null
  const uses = (await readPhotographUses(payload)).get(id) ?? []
  return (
    <div className="field-type">
      <h3>Where it shows</h3>
      {uses.length === 0 ? (
        <p>Nothing uses this photograph. You can delete it, and its files go with it.</p>
      ) : (
        <>
          <ul>
            {uses.map(({ kind, name, href }) => (
              <li key={href}>
                <a href={href}>{name}</a> ({kind})
              </li>
            ))}
          </ul>
          <p>If you delete this photograph, each of these goes without it.</p>
        </>
      )}
    </div>
  )
}

/** How many nothing uses, over the list, with a way to see them alone. */
export async function UnusedPhotographs({ payload }: BeforeListTableServerProps) {
  const uses = await readPhotographUses(payload)
  const unused = [...uses].flatMap(([id, places]) => (places.length === 0 ? [id] : []))
  if (unused.length === 0) return null
  const list = formatAdminURL({
    adminRoute: payload.config.routes.admin,
    path: "/collections/media",
  })
  return (
    <p>
      {unused.length === 1
        ? "Nothing uses 1 photograph. "
        : `Nothing uses ${unused.length} photographs. `}
      <a href={`${list}?where[id][in]=${unused.join(",")}`}>See them alone</a>
    </p>
  )
}
