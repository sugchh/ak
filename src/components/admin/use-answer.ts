"use client"

import { useConfig } from "@payloadcms/ui"
import { useEffect, useEffectEvent, useMemo, useState } from "react"

/** Where Payload's own API stands, as its config says it. */
export function useApi() {
  const { config } = useConfig()
  return `${config.serverURL}${config.routes.api}`
}

/** What the store answers at an address, or null where it isn't reached, or refuses. */
export async function ask(address: string, signal?: AbortSignal): Promise<unknown> {
  try {
    const answer = await fetch(address, { credentials: "include", ...(signal && { signal }) })
    return answer.ok ? await answer.json() : null
  } catch {
    return null
  }
}

/** How long a question waits for its answer. */
const PATIENCE = 10_000

type Question<Answer> = Readonly<{
  /** Its address in the API, such as /products/7/verdict, or null while there is nothing to ask. */
  path: string | null
  /** Whether the answer is what was asked for. Any other counts as none. */
  isRight: (answer: unknown) => answer is Answer
  /** What else the answer depends on: the store is asked again once this is another thing. */
  about?: unknown
  /** How long to wait before asking, so that a question which changes with each letter is asked once. */
  pause?: number
}>

/**
 * What the store answers, asked again whenever the question changes. `now` is undefined until the newest question has its
 * answer, and null when there is none. `before` is the answer to the question before it.
 */
export function useAnswer<Answer>({ path, isRight, about, pause = 0 }: Question<Answer>) {
  const api = useApi()
  const question = useMemo(() => ({ path, about }), [path, about])
  const [given, setGiven] = useState<{ question: object; answer: Answer | null } | null>(null)
  const check = useEffectEvent((answer: unknown) => (isRight(answer) ? answer : null))

  useEffect(() => {
    if (question.path === null) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(PATIENCE)])
    const wait = setTimeout(() => {
      void ask(`${api}${question.path}`, signal).then((answer) => {
        if (!controller.signal.aborted) setGiven({ question, answer: check(answer) })
      })
    }, pause)
    return () => {
      clearTimeout(wait)
      controller.abort()
    }
  }, [api, question, pause])

  return {
    now: given?.question === question ? given.answer : undefined,
    before: given?.answer ?? null,
  }
}
