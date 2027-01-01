"use client"

import { ServerFunctionsProvider, toast, useServerFunctions } from "@payloadcms/ui"
import type { ServerFunctionClient } from "payload"
import { useCallback, useEffect, useRef, type ReactNode } from "react"

import { guardPanel, NOT_REACHED, SIGNED_OUT } from "@/lib/panel-line"

const say = (words: string) => void toast.error(words, { id: words })
const FAILED = "Something went wrong in the store. Try again in a moment."

/**
 * Has each failure in the admin panel read in plain words (CAT-33), whichever of Payload's forms and lists meets it:
 * what they ask of Payload's API goes through lib/panel-line.ts, and what they ask of its server functions through
 * here. It draws nothing of its own.
 */
export function PanelGuard({ children }: Readonly<{ children?: ReactNode }>) {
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
