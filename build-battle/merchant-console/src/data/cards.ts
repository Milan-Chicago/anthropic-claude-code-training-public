import {
  generateCardNumber,
  IssueCardInput,
  nextCardStatus,
} from "@/lib/cards"
import { randomBytes, randomInt } from "node:crypto"
import { GENERATED_AT } from "./generate"
import { store } from "./store"
import { Card, CardAction, CardEvent } from "./types"

/**
 * Card operations against the in-memory store (NWP-201). Server-only: this is
 * the one place a full card number is generated, and it is returned to the
 * caller once, never stored.
 */

/**
 * The app's "now". All seed data is dated relative to GENERATED_AT, so new
 * cards are stamped GENERATED_AT plus however long this store has existed,
 * which keeps them after every seeded record instead of months in the future.
 */
export function appNow(): Date {
  return new Date(GENERATED_AT.getTime() + (Date.now() - store.startedAt))
}

export function listCards(): Card[] {
  return [...store.cards].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function cardById(id: string): Card | null {
  return store.cards.find((card) => card.id === id) ?? null
}

export type IssueResult =
  | { ok: true; card: Card; number: string }
  | { ok: false; duplicateOf: Card }

/**
 * Issues a card. The full number is generated here and handed back in the
 * result for the single creation response; the stored card keeps the last
 * four and an opaque reference only. A repeated idempotency key returns the
 * card it already created, without the number.
 */
export function issueCard(input: IssueCardInput, idempotencyKey?: string): IssueResult {
  if (idempotencyKey) {
    const existingId = store.cardIdempotency.get(idempotencyKey)
    const existing = existingId ? cardById(existingId) : null
    if (existing) return { ok: false, duplicateOf: existing }
  }

  const number = generateCardNumber(() => randomInt(10))
  const at = appNow().toISOString()
  const card: Card = {
    id: `card_${randomBytes(6).toString("hex")}`,
    merchantId: input.merchantId,
    nickname: input.nickname,
    last4: number.slice(-4),
    numberRef: `cref_${randomBytes(8).toString("hex")}`,
    spendLimit: input.spendLimit,
    spent: 0,
    currency: input.currency,
    category: input.category,
    status: "active",
    createdAt: at,
    events: [{ type: "issued", at }],
  }

  store.cards.push(card)
  if (idempotencyKey) store.cardIdempotency.set(idempotencyKey, card.id)
  return { ok: true, card, number }
}

const EVENT_FOR: Record<CardAction, CardEvent["type"]> = {
  freeze: "frozen",
  unfreeze: "unfrozen",
  cancel: "cancelled",
}

export type TransitionResult =
  | { ok: true; card: Card }
  | { ok: false; reason: "not_found" | "invalid"; message: string }

/** Applies a status change, guarded by the state machine, and records it. */
export function transitionCard(id: string, action: CardAction): TransitionResult {
  const card = cardById(id)
  if (!card) return { ok: false, reason: "not_found", message: "Card not found." }

  const next = nextCardStatus(card.status, action)
  if (!next.ok) return { ok: false, reason: "invalid", message: next.message }

  card.status = next.value
  card.events.push({ type: EVENT_FOR[action], at: appNow().toISOString() })
  return { ok: true, card }
}
