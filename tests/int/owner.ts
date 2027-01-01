import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import { expect } from "vitest"

import { PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { call } from "./call"

type Body = Record<string, unknown>
type Refused = Readonly<{ status: number; says: string; fields: Record<string, string> }>

export type Store = Awaited<ReturnType<typeof openStore>>
/** Who runs the store, as the admin panel signs them in: their first account makes the store theirs. */
export async function openStore(email = "owner@artisankatha.test") {
  const payload: Payload = await getPayload({ config })
  return { payload, ...(await signUp(payload, { email })) }
}

/** Another who may open the admin panel, with a session of their own. */
export async function signUp(payload: Payload, { email, name }: { email: string; name?: string }) {
  const user = { email, password: "not-for-production", roles: ["admin" as const] }
  const { id } = await payload.create({
    collection: "users",
    data: { ...user, name: name ?? null },
  })
  const { body } = await call(POST, "users/login", { body: user })
  const token = String(body.token)

  /** What the store answers to a press of Save or Publish: the document. */
  const save = async (route: string, body: Body) => {
    const isNew = !/\/\d+(\?|$)/.test(route) && !route.startsWith("globals/")
    const handler = isNew || route.startsWith("globals/") ? POST : PATCH
    const { status, body: answer } = await call(handler, route, { body, token })
    expect(answer.errors, `${route}: ${JSON.stringify(answer.errors)}`).toBeUndefined()
    expect(status).toBe(isNew ? 201 : 200)
    return (answer.doc ?? answer.result) as Body & { id: number; slug: string; updatedAt: string }
  }
  /** What the store says to a press that it refuses, as a whole and field by field. */
  const refused = async (handler: typeof POST, route: string, body?: Body): Promise<Refused> => {
    const { status, body: answer } = await call(handler, route, { token, ...(body && { body }) })
    expect(answer.errors, route).toBeDefined()
    const [error] = answer.errors
    const errors: { path: string; message: string }[] = error.data?.errors ?? []
    const fields = Object.fromEntries(errors.map(({ path, message }) => [path, message]))
    return { status, says: error.message, fields }
  }
  /** What a form says beside each field that it refuses, by the field. */
  const wrong = async (handler: typeof POST, route: string, body: Body) => {
    const { status, fields } = await refused(handler, route, body)
    expect(status, route).toBe(400)
    return fields
  }
  return { id, token, save, refused, wrong }
}
