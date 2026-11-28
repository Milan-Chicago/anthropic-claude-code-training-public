import { describe, expect, it } from "vitest"
import { countAndVolumeByWeek, volumeByWeek } from "./analytics"
import { payment, withPayments } from "./fixtures.test-helpers"

// The newest week is [2026-08-06, 2026-08-13) UTC; twelve weeks earlier is
// the matching "previous period" week.
const THIS_WEEK = "2026-08-10T12:00:00.000Z"
const PREVIOUS_PERIOD = "2026-05-18T12:00:00.000Z"

describe("weekly volume", () => {
  withPayments(() => [
    payment({ id: "pay_a", amount: 12345, createdAt: THIS_WEEK }),
    payment({ id: "pay_b", amount: 1, createdAt: THIS_WEEK }),
    payment({ id: "pay_eur", amount: 500000, currency: "EUR", createdAt: THIS_WEEK }),
    payment({ id: "pay_failed", amount: 999, status: "failed", createdAt: THIS_WEEK }),
    payment({ id: "pay_prev", amount: 4999, createdAt: PREVIOUS_PERIOD }),
  ])

  it("volumeByWeek reports integer minor units per currency", () => {
    const usd = volumeByWeek(12, "USD").at(-1)!
    expect(usd["This period"]).toBe(12346)
    expect(usd["Previous period"]).toBe(4999)

    const eur = volumeByWeek(12, "EUR").at(-1)!
    expect(eur["This period"]).toBe(500000)
    expect(eur["Previous period"]).toBe(0)
  })

  it("countAndVolumeByWeek reports integer minor units per currency", () => {
    const usd = countAndVolumeByWeek(12, "USD").at(-1)!
    expect(usd["Captured volume"]).toBe(12346)
    expect(usd.Payments).toBe(3)

    const eur = countAndVolumeByWeek(12, "EUR").at(-1)!
    expect(eur["Captured volume"]).toBe(500000)
    expect(eur.Payments).toBe(1)
  })
})
