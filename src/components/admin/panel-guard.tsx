"use client"

import { ServerFunctionsProvider, toast, useServerFunctions } from "@payloadcms/ui"
import type { ServerFunctionClient } from "payload"
import { useCallback, useEffect, useEffectEvent, useRef, type ReactNode } from "react"

import { askForTheRest, ofNow } from "@/lib/form-answers"
import { guardPanel, NOT_REACHED, SIGNED_OUT, type PanelLine } from "@/lib/panel-line"
import { addressOfForm, fieldsAt, heardAnswer } from "@/lib/refused-fields"
import { isObject } from "@/utilities/is-object"

import { useWhoseWords } from "./whose-words"

const say = (words: string) => void toast.error(words, { id: words })
const FAILED = "Something went wrong in the store. Try again in a moment."

/**
 * Has each failure in the admin panel read in plain words (CAT-33), whichever of Payload's forms and lists meets it:
 * what they ask of Payload's API goes through lib/panel-line.ts, and what they ask of its server functions through
 * here. It draws nothing of its own but the question of `useWhoseWords`.
 */
export function PanelGuard({ children }: Readonly<{ children?: ReactNode }>) {
  const { serverFunction } = useServerFunctions()
  const line = useRef<PanelLine | null>(null)
  const { isTheirs, question } = useWhoseWords(line)
  const theirs = useEffectEvent(isTheirs)

  useEffect(() => {
    const { fetch: own } = globalThis
    const guard = guardPanel(own, say, (account) => theirs(account))
    window.fetch = guard.fetch
    line.current = guard
    return () => {
      window.fetch = own
    }
  }, [])

  const guarded = useCallback<ServerFunctionClient>(
    async ({ name, args }) => {
      // Payload's own check for an old tab covers the form at its first letter, and lets nobody do anything but lose
      // what they typed. The store refuses the save instead, and the form keeps it (CAT-22).
      const asked = name === "form-state" ? { ...args, checkForStaleData: false } : args
      try {
        const answer = await serverFunction({ name, args: asked })
        if (name !== "form-state") return answer
        const { collectionSlug, formState, globalSlug, schemaPath, skipValidation } = args
        // A part of a form asks too, such as a link in a text, and by the same address. Nothing is known of what it holds.
        if (schemaPath !== (collectionSlug ?? globalSlug))
          return ofNow(answer, formState, undefined)
        const address = addressOfForm(args)
        if (skipValidation === false && isObject(answer))
          heardAnswer(address, formState, answer["state"])
        askForTheRest(address, formState)
        return ofNow(answer, formState, fieldsAt(address))
      } catch (error) {
        const account = await line.current?.accountNow()
        say(
          account === undefined
            ? NOT_REACHED
            : account === null
              ? `${SIGNED_OUT}, then try again.`
              : FAILED
        )
        throw error
      }
    },
    [serverFunction]
  )
  return (
    <ServerFunctionsProvider serverFunction={guarded}>
      {children}
      {question}
    </ServerFunctionsProvider>
  )
}
