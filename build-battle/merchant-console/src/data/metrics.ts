import { lastUtcDays, utcDayKey } from "@/lib/dates"
import { Currency } from "./types"
import { GENERATED_AT } from "./generate"
import { store } from "./store"

/**
 * Dashboard metrics. Amounts are integer minor units. Series that sum
 * amounts take a currency and only count payments in it, because there is no
 * FX conversion here and adding USD to EUR produces a meaningless number.
 */

export interface DailyVolume {
  date: string
  currency: Currency
  /** Integer minor units. */
  captured: number
  /** Integer minor units. */
  refunded: number
}

export function dailyVolume(days: number, currency: Currency): DailyVolume[] {
  const keys = lastUtcDays(days, GENERATED_AT)
  const buckets = new Map<string, DailyVolume>(
    keys.map((date) => [date, { date, currency, captured: 0, refunded: 0 }]),
  )

  for (const payment of store.payments) {
    if (payment.currency !== currency) continue
    // Bucketing is UTC, whatever timezone the server runs in.
    const bucket = buckets.get(utcDayKey(payment.createdAt))
    if (!bucket) continue

    if (payment.status === "captured") bucket.captured += payment.amount
    if (payment.status === "refunded") bucket.refunded += payment.amount
  }

  return keys.map((date) => buckets.get(date)!)
}

export function headlineMetrics() {
  const captured = store.payments.filter((p) => p.status === "captured")
  const refunded = store.payments.filter((p) => p.status === "refunded")

  // Gross volume is everything that moved through the platform.
  const grossVolume =
    captured.reduce((sum, p) => sum + p.amount, 0) +
    refunded.reduce((sum, p) => sum + p.amount, 0)

  const authorized = store.payments.filter(
    (p) => p.status !== "failed",
  ).length
  const authRate = store.payments.length
    ? authorized / store.payments.length
    : 0

  const openDisputes = store.disputes.filter(
    (d) => d.status === "needs_response" || d.status === "under_review",
  )

  return {
    grossVolume,
    authRate,
    paymentCount: store.payments.length,
    openDisputes: openDisputes.length,
    disputedAmount: openDisputes.reduce((sum, d) => sum + d.amount, 0),
  }
}
