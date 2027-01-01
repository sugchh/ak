import { DELETE, GET, PATCH, type POST } from "@/app/(payload)/api/[...slug]/route"

import { STORE } from "../stack/settings.mjs"

const METHODS = new Map<typeof POST, string>([
  [GET, "GET"],
  [PATCH, "PATCH"],
  [DELETE, "DELETE"],
])

type Asked = Readonly<{
  body?: object
  token?: string | undefined
  /** What else the browser says with it. */
  headers?: Readonly<Record<string, string>>
}>

/** Asks Payload's own API for something, as a browser does, with the token of whoever is signed in. */
export const call = async (
  handler: typeof POST,
  route: string,
  { body, token, headers }: Asked = {}
) => {
  const url = new URL(`${STORE}/api/${route}`)
  const request = new Request(url, {
    method: METHODS.get(handler) ?? "POST",
    headers: {
      "content-type": "application/json",
      ...(token && { authorization: `JWT ${token}` }),
      ...headers,
    },
    ...(body && { body: JSON.stringify(body) }),
  })
  const slug = url.pathname.split("/").slice(2)
  const answer = await handler(request, { params: Promise.resolve({ slug }) })
  return { status: answer.status, body: await answer.json() }
}
