import type {
  CardAction,
  CardCategory,
  CardStatus,
  Currency,
  Merchant,
} from "@/data/types"

/**
 * Pure card rules (NWP-201): number generation, masking, the status state
 * machine, and validation of an issue request. No runtime imports, so the
 * issue dialog can use the same allowlists the server enforces. Randomness
 * is passed in: the server supplies a cryptographic source, the seed a
 * deterministic one. Numbers are never generated in the browser.
 */

/** Test BIN. Every number starts with it, so nothing here resembles a real PAN. */
export const CARD_BIN = "4242"
export const CARD_NUMBER_LENGTH = 16

export const CARD_CURRENCIES: readonly Currency[] = ["USD", "EUR", "GBP"]

/** Highest spend limit ops may set, in minor units. */
export const MAX_SPEND_LIMIT = 5_000_000

export const NICKNAME_MAX_LENGTH = 40

export const CARD_CATEGORIES: Record<CardCategory, string> = {
  advertising: "Advertising",
  software: "Software & subscriptions",
  travel: "Travel",
  contractors: "Contractors",
  office_supplies: "Office supplies",
}

export const CARD_ACTIONS: readonly CardAction[] = ["freeze", "unfreeze", "cancel"]

/** Luhn check digit for a string of digits that does not yet carry one. */
export function luhnCheckDigit(partial: string): number {
  let sum = 0
  // Walk right to left; the digit next to the (future) check digit is doubled.
  for (let i = 0; i < partial.length; i++) {
    let digit = Number(partial[partial.length - 1 - i])
    if (i % 2 === 0) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
  }
  return (10 - (sum % 10)) % 10
}

export function isValidLuhn(number: string): boolean {
  if (!/^\d{2,}$/.test(number)) return false
  return luhnCheckDigit(number.slice(0, -1)) === Number(number.slice(-1))
}

/**
 * A 16-digit number on the test BIN with a valid check digit.
 * `randomDigit` must return an integer 0–9.
 */
export function generateCardNumber(randomDigit: () => number): string {
  let body = CARD_BIN
  while (body.length < CARD_NUMBER_LENGTH - 1) body += String(randomDigit())
  return body + String(luhnCheckDigit(body))
}

/** The only way a card number is shown after creation. */
export function maskCardNumber(last4: string): string {
  return `•••• ${last4}`
}

/** The one-time reveal, grouped for reading aloud: `4242 4242 4242 4242`. */
export function groupCardNumber(number: string): string {
  return number.replace(/(\d{4})(?=\d)/g, "$1 ")
}

type Result<T> = { ok: true; value: T } | { ok: false; message: string }

const TRANSITIONS: Record<CardStatus, Partial<Record<CardAction, CardStatus>>> = {
  active: { freeze: "frozen", cancel: "cancelled" },
  frozen: { unfreeze: "active", cancel: "cancelled" },
  cancelled: {},
}

/** `active ⇄ frozen`, either to `cancelled`, and `cancelled` is terminal. */
export function nextCardStatus(
  status: CardStatus,
  action: CardAction,
): Result<CardStatus> {
  const next = TRANSITIONS[status][action]
  if (next) return { ok: true, value: next }
  if (status === "cancelled") {
    return { ok: false, message: "This card is cancelled and cannot be changed." }
  }
  return {
    ok: false,
    message: `A ${status} card cannot be ${PAST_TENSE[action]}.`,
  }
}

const PAST_TENSE: Record<CardAction, string> = {
  freeze: "frozen",
  unfreeze: "unfrozen",
  cancel: "cancelled",
}

export function parseCardAction(raw: unknown): Result<CardAction> {
  return CARD_ACTIONS.includes(raw as CardAction)
    ? { ok: true, value: raw as CardAction }
    : { ok: false, message: "Unknown card action." }
}

export interface IssueCardInput {
  merchantId: string
  nickname: string
  spendLimit: number
  currency: Currency
  category: CardCategory
}

export type IssueCardError = { ok: false; message: string; field: keyof IssueCardInput }

/**
 * Validates an issue request from the client. `spendLimit` arrives as integer
 * minor units. Each check rejects early with the field it concerns, so the
 * dialog can point at it.
 */
export function validateIssueCard(
  body: unknown,
  findMerchant: (id: string) => Merchant | undefined,
): { ok: true; value: IssueCardInput } | IssueCardError {
  const input = (typeof body === "object" && body !== null ? body : {}) as Record<
    string,
    unknown
  >

  const merchant =
    typeof input.merchantId === "string" ? findMerchant(input.merchantId) : undefined
  if (!merchant) {
    return { ok: false, field: "merchantId", message: "Choose a merchant." }
  }

  const nickname = typeof input.nickname === "string" ? input.nickname.trim() : ""
  if (nickname.length === 0) {
    return { ok: false, field: "nickname", message: "Give the card a nickname." }
  }
  if (nickname.length > NICKNAME_MAX_LENGTH) {
    return {
      ok: false,
      field: "nickname",
      message: `Keep the nickname to ${NICKNAME_MAX_LENGTH} characters.`,
    }
  }

  const limit = input.spendLimit
  if (typeof limit !== "number" || !Number.isSafeInteger(limit)) {
    return {
      ok: false,
      field: "spendLimit",
      message: "Spend limit must be a whole number of minor units.",
    }
  }
  if (limit <= 0) {
    return { ok: false, field: "spendLimit", message: "Spend limit must be more than zero." }
  }
  if (limit > MAX_SPEND_LIMIT) {
    return {
      ok: false,
      field: "spendLimit",
      message: `Spend limit cannot exceed ${MAX_SPEND_LIMIT.toLocaleString("en-US")} minor units.`,
    }
  }

  if (!CARD_CURRENCIES.includes(input.currency as Currency)) {
    return { ok: false, field: "currency", message: "Currency must be USD, EUR, or GBP." }
  }
  const currency = input.currency as Currency
  if (currency !== merchant.currency) {
    return {
      ok: false,
      field: "currency",
      message: `${merchant.name} settles in ${merchant.currency}, so the card must be in ${merchant.currency}.`,
    }
  }

  if (typeof input.category !== "string" || !(input.category in CARD_CATEGORIES)) {
    return { ok: false, field: "category", message: "Choose a spending category." }
  }

  return {
    ok: true,
    value: {
      merchantId: merchant.id,
      nickname,
      spendLimit: limit,
      currency,
      category: input.category as CardCategory,
    },
  }
}
