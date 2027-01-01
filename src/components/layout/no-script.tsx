import { MessageCircleIcon } from "@/components/icons/drawn"
import type { ReactNode } from "react"

import { WrittenWords } from "@/components/editorial/written-words"
import { Mark } from "@/components/layout/mark"
import { buttonVariants } from "@/components/ui/button-variants"
import { WholeWords } from "@/components/ui/whole-words"
import { answerHours } from "@/lib/copy"
import { centredSheet, mainRoom, pageContainer, phoneInset4 } from "@/lib/layout"
import { phoneText, whatsAppHref } from "@/lib/phone"

// A loader waits for a script to bring the page, so without one it would wait for ever.
const STYLE = "[data-loader] { display: none !important }"

/** What a page shows to a browser that runs no JavaScript, and to no other. */
export function NoScript({ children }: { children: ReactNode }) {
  return (
    <noscript>
      <style>{STYLE}</style>
      {children}
    </noscript>
  )
}

/**
 * What it holds: a sheet in the middle of what the screen has left under the header,
 * over the page's own words. The number to write to is a button, unless the store owner took it out.
 */
export function NoScriptSheet({
  whatsApp,
  hours,
}: {
  whatsApp?: string | null
  hours: string | null
}) {
  return (
    <div className={`flex items-center bg-cloth ${mainRoom}`}>
      <div className={`${pageContainer} min-w-0 grow py-[20px]`}>
        <section className={`${centredSheet} pt-9 pb-6 md:py-12`}>
          <Mark className="size-18" />
          {/* The page's own words follow the sheet, and the page's h1 is theirs. */}
          <h2 className="@container mt-6 w-full text-h1">
            <WholeWords>This store needs JavaScript.</WholeWords>
          </h2>
          <p className="mt-3 text-lead">Turn it on{whatsApp && ", or WhatsApp us"}.</p>
          {whatsApp && (
            <a
              href={whatsAppHref(whatsApp)}
              className={`${buttonVariants({ variant: "outline", size: "lg" })} ${phoneInset4} mt-7 w-full flex-wrap md:w-auto`}
            >
              <MessageCircleIcon size={20} aria-hidden="true" focusable="false" />
              {phoneText(whatsApp)}
            </a>
          )}
          {hours && (
            <p className="mt-4 text-small text-dust">
              <WrittenWords text={answerHours(hours)} />
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
