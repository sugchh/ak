"use client"

import { useEffect, useEffectEvent } from "react"

/** Calls `onBack` each time that somebody comes back to this tab, from another one or from another window. */
export function useComeBack(onBack: () => void) {
  const comeBack = useEffectEvent(onBack)
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") comeBack()
    }
    window.addEventListener("focus", look)
    document.addEventListener("visibilitychange", look)
    return () => {
      window.removeEventListener("focus", look)
      document.removeEventListener("visibilitychange", look)
    }
  }, [])
}
