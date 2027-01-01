import { expect, it } from "vitest"

import { dayOf, todayInIndia } from "./india-day"

// India is five and a half hours ahead of the clock that a date is kept by.
it("changes the day at midnight in India, wherever the store runs", () => {
  expect(todayInIndia(new Date("2027-01-01T18:29:59Z"))).toBe("2027-01-01")
  expect(todayInIndia(new Date("2027-01-01T18:30:00Z"))).toBe("2027-01-02")
})

// The admin panel keeps a day that was picked as noon of that day, by the clock of the world.
it("reads the day that was picked", () => {
  expect(dayOf("2027-01-02T12:00:00.000Z")).toBe("2027-01-02")
  expect(dayOf("2027-01-02T00:00:00.000Z")).toBe("2027-01-02")
})
