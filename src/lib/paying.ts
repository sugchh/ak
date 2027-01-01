// An error page asks about a payment on the checkout and on the pages that follow it, and nowhere else. Each
// of those has an error page of its own beside it, so that no other page loads the question.

/** What such an error page asks, before anyone pays twice. */
export const WERE_YOU_PAYING = {
  question: "Were you paying?",
  answer:
    "Check your email before you pay again. If your payment reached us, we’ll email you about it.",
}

// The checkout and the payment's confirmation, and the order that it made.
const PAYING = /^\/(?:checkout(?:\/|$)|order\/)/

/** Whether someone may have been paying at this path, for the one error page that stands in for every page. */
export const isPaying = (path: string) => PAYING.test(path)
