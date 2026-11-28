import { describe, expect, it } from "vitest"
import { payment, withPayments } from "./fixtures.test-helpers"
import { dailyVolume } from "./metrics"

/**
 * Run as if the server sat west of UTC, where local-time bucketing pushes
 * early-UTC payments onto the previous day. Node re-reads TZ on change.
 */
process.env.TZ = "America/Los_Angeles"

const day = (rows: ReturnType<typeof dailyVolume>, date: string) =>
  rows.find((row) => row.date === date)!

describe("dailyVolume", () => {
  describe("bucketing", () => {
    withPayments(() => [
      // 02:00 UTC on the 12th is still the 11th in Los Angeles.
      payment({ id: "pay_early", amount: 5000, createdAt: "2026-08-12T02:00:00.000Z" }),
    ])

    it("buckets by UTC date, not the server's local date", () => {
      const rows = dailyVolume(30, "USD")
      expect(day(rows, "2026-08-12").captured).toBe(5000)
      expect(day(rows, "2026-08-11").captured).toBe(0)
    })
  })

  describe("money", () => {
    withPayments(() => [
      payment({ id: "pay_a", amount: 10, createdAt: "2026-08-12T10:00:00.000Z" }),
      payment({ id: "pay_b", amount: 20, createdAt: "2026-08-12T11:00:00.000Z" }),
      payment({ id: "pay_c", amount: 1999, status: "refunded", createdAt: "2026-08-12T12:00:00.000Z" }),
      payment({ id: "pay_eur", amount: 100000, currency: "EUR", createdAt: "2026-08-12T13:00:00.000Z" }),
      payment({ id: "pay_gbp", amount: 7000, currency: "GBP", status: "refunded", createdAt: "2026-08-12T14:00:00.000Z" }),
    ])

    it("sums integer minor units", () => {
      const row = day(dailyVolume(30, "USD"), "2026-08-12")
      expect(row.captured).toBe(30)
      expect(row.refunded).toBe(1999)
      for (const r of dailyVolume(30, "USD")) {
        expect(Number.isInteger(r.captured)).toBe(true)
        expect(Number.isInteger(r.refunded)).toBe(true)
      }
    })

    it("never adds amounts in different currencies together", () => {
      expect(day(dailyVolume(30, "USD"), "2026-08-12")).toMatchObject({
        captured: 30,
        refunded: 1999,
      })
      expect(day(dailyVolume(30, "EUR"), "2026-08-12")).toMatchObject({
        captured: 100000,
        refunded: 0,
      })
      expect(day(dailyVolume(30, "GBP"), "2026-08-12")).toMatchObject({
        captured: 0,
        refunded: 7000,
      })
    })
  })
})
