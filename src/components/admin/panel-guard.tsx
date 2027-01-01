"use client"

import { ServerFunctionsProvider, toast, useAuth, useServerFunctions } from "@payloadcms/ui"
import type { ServerFunctionClient } from "payload"
import { useCallback, useEffect, useRef, type ReactNode } from "react"

import { guardPanel, NOT_REACHED, SIGNED_OUT } from "@/lib/panel-line"

import { useComeBack } from "./use-come-back"

const say = (words: string) => void toast.error(words, { id: words })
const FAILED = "Something went wrong in the store. Try again in a moment."

/**
 * Has Payload learn who is signed in again, once somebody comes back to a tab that has lost its session. A form is kept
 * there (CAT-21), and is saved once they have signed in in another tab, which tells this one nothing. Payload locks a
 * form in the name of whoever types in it, and would say that it is locked by somebody else: by its own owner.
 */
function useOwnerAgain() {
  const { fetchFullUser, user } = useAuth()
  useComeBack(() => {
    if (!user) void fetchFullUser()
  })
}

/**
 * Has each failure in the admin panel read in plain words (CAT-33), whichever of Payload's forms and lists meets it:
 * what they ask of Payload's API goes through lib/panel-line.ts, and what they ask of its server functions through
 * here. It draws nothing of its own.
 */
export function PanelGuard({ children }: Readonly<{ children?: ReactNode }>) {
  useOwnerAgain()
  const { serverFunction } = useServerFunctions()
  const isSignedOut = useRef<() => Promise<boolean | null>>(() => Promise.resolve(null))

  useEffect(() => {
    const { fetch: own } = globalThis
    const guard = guardPanel(own, say)
    window.fetch = guard.fetch
    isSignedOut.current = guard.isSignedOut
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
        return await serverFunction({ name, args: asked })
      } catch (error) {
        const isOut = await isSignedOut.current()
        say(isOut === null ? NOT_REACHED : isOut ? `${SIGNED_OUT}, then try again.` : FAILED)
        throw error
      }
    },
    [serverFunction]
  )
  return <ServerFunctionsProvider serverFunction={guarded}>{children}</ServerFunctionsProvider>
}
