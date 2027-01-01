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

/**
 * Whether a text in the code is words for a reader, and no name, class or address: it starts as a sentence or a name
 * does, or has two words side by side. What stands beside a value in a template needs one word.
 */
const isWords = (text: string, isInTemplate = false) =>
  !/\S:\S/.test(text) &&
  /^[\p{L}\p{N}\s.,:;!?’“”()]+$/u.test(text) &&
  (/^\p{Lu}\p{Ll}/u.test(text) ||
    /\p{L} \p{L}/u.test(text) ||
    (isInTemplate && /\p{L}{2}/u.test(text)))

/** The words that a file says by itself: text between its tags, what it says to a screen reader, and in its code. */
function wordsIn(file: string) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true)
  const words: string[] = []
  const look = (node: ts.Node) => {
    if (ts.isJsxText(node) && /\p{L}{2}/u.test(node.text)) words.push(node.text.trim())
    if (ts.isJsxAttribute(node) && SAID.has(node.name.getText()) && node.initializer)
      if (ts.isStringLiteral(node.initializer) && node.initializer.text)
        words.push(node.initializer.text)
    // A directive, such as "use client", is a statement of its own.
    const isOfCode = ts.isJsxAttribute(node.parent) || ts.isExpressionStatement(node.parent)
    if (ts.isStringLiteralLike(node) && !isOfCode && isWords(node.text)) words.push(node.text)
    const isPart = ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)
    if (isPart && isWords(node.text, true)) words.push(node.text.trim())
    ts.forEachChild(node, look)
  }
  ts.forEachChild(source, look)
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

// They work out what a product's page says, and take its words from that one file as the parts do.
it.each(["product.ts", "slide-track.ts"])("lib/%s says nothing by itself either", (name) => {
  expect(wordsIn(path.join(HERE, "../lib", name))).toEqual([])
})
