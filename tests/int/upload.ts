import { PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { STORE } from "../stack/settings.mjs"

/** A file as a browser sends it: its name and its type are what the browser says, and prove nothing. */
export type Sent = Readonly<{ name: string; type: string; bytes: Buffer }>

/**
 * Sends files to Payload's own API, as the admin panel's form does: a new photograph, or, with an id, one in the place
 * of another. It gives the answer, as a browser reads it.
 */
export async function upload(
  files: Sent | Sent[],
  {
    token,
    data = { alt: "A bowl" },
    id,
    edits = {},
  }: { token?: string | undefined; data?: object; id?: number; edits?: Record<string, string> } = {}
) {
  const form = new FormData()
  for (const { name, type, bytes } of [files].flat())
    form.append("file", new Blob([Uint8Array.from(bytes)], { type }), name)
  form.append("_payload", JSON.stringify(data))
  const slug = ["media", ...(id === undefined ? [] : [String(id)])]
  const request = new Request(`${STORE}/api/${slug.join("/")}?${new URLSearchParams(edits)}`, {
    method: id === undefined ? "POST" : "PATCH",
    headers: { ...(token && { authorization: `JWT ${token}` }) },
    body: form,
  })
  const answer = await (id === undefined ? POST : PATCH)(request, {
    params: Promise.resolve({ slug }),
  })
  return { status: answer.status, body: await answer.json() }
}
