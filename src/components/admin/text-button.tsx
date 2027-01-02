"use client"

import { Button } from "@payloadcms/ui"
import type { MouseEvent, ReactNode } from "react"

import "./text-button.css"

type Props = Readonly<{
  children: ReactNode
  onPress: (event: MouseEvent) => void
}>

/** A press that stands among words, and looks as a link there. */
export const TextButton = ({ children, onPress }: Props) => (
  <Button buttonStyle="none" className="text-button" margin={false} onClick={onPress}>
    {children}
  </Button>
)
