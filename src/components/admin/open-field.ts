import type { Way } from "@/lib/field-way"

/** How long a tab or a row may take to draw what is in it. */
const PATIENCE_MS = 3_000
const LOOK_MS = 50

/** Waits until something is there to be found. */
async function found<Found>(look: () => Found | null | undefined): Promise<Found | null> {
  for (let waited = 0; waited < PATIENCE_MS; waited += LOOK_MS) {
    const thing = look()
    if (thing) return thing
    await new Promise((done) => setTimeout(done, LOOK_MS))
  }
  return null
}

const FOCUSABLE = "input, textarea, select, button, [contenteditable='true'], [tabindex='0']"

/**
 * Opens a field of a form in the admin panel and gives it the focus: its tab first, then each closed row that it
 * stands in. It presses what a person would, by the names and the ids that Payload gives them.
 */
export async function openField(form: HTMLElement, path: string, { tabs, rows }: Way) {
  for (const tab of tabs) {
    const button = [...form.querySelectorAll<HTMLElement>(".tabs-field__tab-button")].find(
      ({ firstChild }) => firstChild?.textContent?.trim() === tab
    )
    button?.click()
  }
  for (const { path: list, at } of rows) {
    const id = `${list.replaceAll(".", "-")}-row-${at}`
    const row = await found(() => form.querySelector<HTMLElement>(`#${CSS.escape(id)}`))
    row?.querySelector<HTMLElement>(".collapsible__toggle--collapsed")?.click()
  }
  const id = `#${CSS.escape(`field-${path.replaceAll(".", "__")}`)}`
  const field = await found(() => form.querySelector<HTMLElement>(id))
  if (!field) return
  const target = field.matches(FOCUSABLE) ? field : field.querySelector<HTMLElement>(FOCUSABLE)
  field.scrollIntoView({ block: "center" })
  target?.focus({ preventScroll: true })
}
