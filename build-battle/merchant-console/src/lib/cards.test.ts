import { describe, expect, it } from "vitest"
import { merchantById } from "@/data/merchants"
import {
  CARD_BIN,
  generateCardNumber,
  groupCardNumber,
  isValidLuhn,
  luhnCheckDigit,
  MAX_SPEND_LIMIT,
  maskCardNumber,
  nextCardStatus,
  parseCardAction,
  validateIssueCard,
} from "./cards"

describe("luhnCheckDigit", () => {
  it("matches the published test numbers on the 4242 BIN", () => {
    expect(luhnCheckDigit("424242424242424")).toBe(2)
    expect(isValidLuhn("4242424242424242")).toBe(true)
  })

  it("rejects a number whose check digit is off by one", () => {
    expect(isValidLuhn("4242424242424241")).toBe(false)
    expect(isValidLuhn("4242424242424243")).toBe(false)
  })
})

describe("generateCardNumber", () => {
  const seq = (digits: number[]) => {
    let i = 0
    return () => digits[i++ % digits.length]
  }

  it("is 16 digits on the 4242 BIN with a valid check digit", () => {
    for (const source of [seq([0]), seq([9]), seq([1, 2, 3, 4, 5, 6, 7, 8, 9, 0])]) {
      const number = generateCardNumber(source)
      expect(number).toMatch(/^\d{16}$/)
      expect(number.startsWith(CARD_BIN)).toBe(true)
      expect(isValidLuhn(number)).toBe(true)
    }
  })

  it("stays valid across many random draws", () => {
    for (let i = 0; i < 500; i++) {
      const number = generateCardNumber(() => Math.floor(Math.random() * 10))
      expect(number.startsWith(CARD_BIN)).toBe(true)
      expect(isValidLuhn(number)).toBe(true)
    }
  })
})

describe("masking", () => {
  it("shows only the last four", () => {
    expect(maskCardNumber("4242")).toBe("•••• 4242")
  })

  it("groups the one-time reveal in fours", () => {
    expect(groupCardNumber("4242424242424242")).toBe("4242 4242 4242 4242")
  })
})

describe("nextCardStatus", () => {
  it("allows active ⇄ frozen", () => {
    expect(nextCardStatus("active", "freeze")).toEqual({ ok: true, value: "frozen" })
    expect(nextCardStatus("frozen", "unfreeze")).toEqual({ ok: true, value: "active" })
  })

  it("allows either to cancelled", () => {
    expect(nextCardStatus("active", "cancel")).toEqual({ ok: true, value: "cancelled" })
    expect(nextCardStatus("frozen", "cancel")).toEqual({ ok: true, value: "cancelled" })
  })

  it("treats cancelled as terminal", () => {
    for (const action of ["freeze", "unfreeze", "cancel"] as const) {
      expect(nextCardStatus("cancelled", action).ok).toBe(false)
    }
  })

  it("rejects no-op transitions", () => {
    expect(nextCardStatus("active", "unfreeze").ok).toBe(false)
    expect(nextCardStatus("frozen", "freeze").ok).toBe(false)
  })

  it("only accepts known actions", () => {
    expect(parseCardAction("freeze")).toEqual({ ok: true, value: "freeze" })
    expect(parseCardAction("delete").ok).toBe(false)
    expect(parseCardAction(undefined).ok).toBe(false)
  })
})

describe("validateIssueCard", () => {
  // mch_01 settles in USD, mch_05 in EUR.
  const valid = {
    merchantId: "mch_01",
    nickname: "  Google Ads  ",
    spendLimit: 25_000,
    currency: "USD",
    category: "advertising",
  }
  const check = (overrides: Record<string, unknown>) =>
    validateIssueCard({ ...valid, ...overrides }, merchantById)

  it("accepts a valid request and trims the nickname", () => {
    expect(check({})).toEqual({
      ok: true,
      value: { ...valid, nickname: "Google Ads", currency: "USD" },
    })
  })

  it.each([
    ["a missing merchant", { merchantId: undefined }, "merchantId"],
    ["an unknown merchant", { merchantId: "mch_999" }, "merchantId"],
    ["a blank nickname", { nickname: "   " }, "nickname"],
    ["a 41-character nickname", { nickname: "x".repeat(41) }, "nickname"],
    ["a zero limit", { spendLimit: 0 }, "spendLimit"],
    ["a negative limit", { spendLimit: -100 }, "spendLimit"],
    ["a limit above 5,000,000", { spendLimit: MAX_SPEND_LIMIT + 1 }, "spendLimit"],
    ["a fractional limit", { spendLimit: 250.5 }, "spendLimit"],
    ["a limit sent as a string", { spendLimit: "25000" }, "spendLimit"],
    ["a currency outside the allowlist", { currency: "JPY" }, "currency"],
    ["a currency that is not the merchant's", { currency: "EUR" }, "currency"],
    ["an unknown category", { category: "gambling" }, "category"],
  ])("rejects %s", (_, overrides, field) => {
    const result = check(overrides)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.field).toBe(field)
      expect(result.message.length).toBeGreaterThan(0)
    }
  })

  it("accepts exactly the maximum limit", () => {
    expect(check({ spendLimit: MAX_SPEND_LIMIT }).ok).toBe(true)
  })

  it("rejects a body that is not an object", () => {
    expect(validateIssueCard(null, merchantById).ok).toBe(false)
    expect(validateIssueCard("card", merchantById).ok).toBe(false)
  })
})
