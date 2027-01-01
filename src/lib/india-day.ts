const IN_INDIA = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" })

/** Today where the store is, such as 2027-01-31. Two of these compare as their days do. */
export const todayInIndia = (now = new Date()) => IN_INDIA.format(now)

/** The day that someone picked in the admin panel, in the same form. */
export const dayOf = (picked: string | Date) => new Date(picked).toISOString().slice(0, 10)
