import { isValidLuhn } from "@/lib/cards"
import { describe, expect, it } from "vitest"
import { cardById, issueCard, listCards, transitionCard } from "./cards"
import { GENERATED_AT } from "./generate"
import { store } from "./store"

const input = {
  merchantId: "mch_01",
  nickname: "Test subscriptions",
  spendLimit: 50_000,
  currency: "USD" as const,
  category: "software" as const,
}

describe("issueCard", () => {
  it("returns the full number once and stores only the last four", () => {
    const result = issueCard(input)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.number).toMatch(/^4242\d{12}$/)
    expect(isValidLuhn(result.number)).toBe(true)
    expect(result.card.last4).toBe(result.number.slice(-4))

    const stored = JSON.stringify(cardById(result.card.id))
    expect(stored).not.toContain(result.number)
    expect(stored).not.toContain(result.number.slice(0, 12))
  })

  it("starts active, unspent, with an issued event dated after the seed", () => {
    const result = issueCard(input)
    if (!result.ok) throw new Error("issue failed")
    expect(result.card.status).toBe("active")
    expect(result.card.spent).toBe(0)
    expect(result.card.events.map((e) => e.type)).toEqual(["issued"])
    expect(result.card.createdAt >= GENERATED_AT.toISOString()).toBe(true)
  })

  it("creates one card for a repeated idempotency key", () => {
    const before = store.cards.length
    const first = issueCard(input, "key-twice")
    const second = issueCard(input, "key-twice")
    expect(first.ok).toBe(true)
    expect(second.ok).toBe(false)
    if (first.ok && !second.ok) expect(second.duplicateOf.id).toBe(first.card.id)
    expect(store.cards.length).toBe(before + 1)
  })
})

describe("transitionCard", () => {
  it("records freeze, unfreeze, and cancel, then refuses anything after cancel", () => {
    const issued = issueCard(input)
    if (!issued.ok) throw new Error("issue failed")
    const id = issued.card.id

    expect(transitionCard(id, "freeze")).toMatchObject({ ok: true, card: { status: "frozen" } })
    expect(transitionCard(id, "unfreeze")).toMatchObject({ ok: true, card: { status: "active" } })
    expect(transitionCard(id, "cancel")).toMatchObject({ ok: true, card: { status: "cancelled" } })
    expect(transitionCard(id, "unfreeze")).toMatchObject({ ok: false, reason: "invalid" })

    expect(cardById(id)!.events.map((e) => e.type)).toEqual([
      "issued",
      "frozen",
      "unfrozen",
      "cancelled",
    ])
  })

  it("reports an unknown card", () => {
    expect(transitionCard("card_nope", "freeze")).toMatchObject({
      ok: false,
      reason: "not_found",
    })
  })
})

describe("seeded cards", () => {
  it("carry no full numbers and list newest first", () => {
    const cards = listCards().filter((c) => c.numberRef.startsWith("cref_seed_"))
    expect(cards.length).toBe(5)
    for (const card of cards) {
      expect(card.last4).toMatch(/^\d{4}$/)
      expect(JSON.stringify(card)).not.toMatch(/\d{13,}/)
    }
    const dates = cards.map((c) => c.createdAt)
    expect(dates).toEqual([...dates].sort().reverse())
  })
})
