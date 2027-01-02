// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { expect, it } from "vitest"

// Screens that the store adds to the admin panel use Payload's own parts (docs/spec/README.md, rule 7), so that an update
// of Payload's looks reaches them. A press that stands among words is text-button.tsx, round Payload's button.
it("no part of the admin panel draws a button of its own", () => {
  const parts = readdirSync(import.meta.dirname).filter((name) => /(?<!\.test)\.tsx$/.test(name))
  const draws = (name: string) =>
    /<button\b/.test(readFileSync(path.join(import.meta.dirname, name), "utf8"))
  expect(parts.filter(draws)).toEqual([])
})
