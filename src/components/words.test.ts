// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import ts from "typescript"
import { expect, it } from "vitest"

// CAT-60: what the code itself says to a shopper stands in one file for each part of the store, and not in the parts that
// draw it. So whoever reads over what a product's page says opens lib/product-words.ts alone.

/** The folders that hold some words of their own, and why. */
const HOLD_SOME = {
  editorial: "the one name that a screen reader says of a table",
  feedback:
    "what an error page says is in lib/error-words.ts, and its buttons' names are beside them",
  information: "its parts draw what the store owner wrote",
  layout:
    "each part of the frame is in every page's first script, which has no room for another file",
  ui: "the names of parts that every page shares, for a screen reader",
}
/** What the store owner reads in the admin panel, and no shopper. */
const PANEL = ["admin"]

const HERE = import.meta.dirname
const SAID = new Set(["aria-label", "title", "alt", "placeholder"])

/** The words that a file says by itself: text between its tags, and what it says to a screen reader. */
function wordsIn(file: string) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true)
  const words: string[] = []
  const look = (node: ts.Node) => {
    if (ts.isJsxText(node) && /\p{L}{2}/u.test(node.text)) words.push(node.text.trim())
    if (ts.isJsxAttribute(node) && SAID.has(node.name.getText()) && node.initializer)
      if (ts.isStringLiteral(node.initializer) && node.initializer.text)
        words.push(node.initializer.text)
    ts.forEachChild(node, look)
  }
  look(source)
  return words
}

const folders = readdirSync(HERE, { withFileTypes: true }).filter((entry) => entry.isDirectory())
it.each(
  folders.map(({ name }) => name).filter((name) => !(name in HOLD_SOME) && !PANEL.includes(name))
)("the parts in %s say nothing by themselves", (folder) => {
  const files = readdirSync(path.join(HERE, folder)).filter((name) =>
    /(?<!\.test)\.tsx$/.test(name)
  )
  expect(files.flatMap((name) => wordsIn(path.join(HERE, folder, name)))).toEqual([])
})
