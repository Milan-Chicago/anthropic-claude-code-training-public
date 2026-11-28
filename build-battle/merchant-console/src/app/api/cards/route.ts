import { issueCard, listCards } from "@/data/cards"
import { merchantById } from "@/data/merchants"
import { validateIssueCard } from "@/lib/cards"
import { NextRequest } from "next/server"
import { apiError } from "../errors"

/** Every issued card, newest first. Never includes a full number. */
export function GET() {
  return Response.json({ cards: listCards() })
}

/**
 * Issues a card (NWP-201). The body is validated against allowlists before it
 * reaches the store. The 201 response is the only place the full number ever
 * appears. Send an Idempotency-Key header so a double submit creates one card.
 */
export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return apiError(400, "The request body must be JSON.")
  }

  const input = validateIssueCard(body, merchantById)
  if (!input.ok) return apiError(400, input.message, input.field)

  const key = request.headers.get("idempotency-key")?.trim().slice(0, 100) || undefined
  const result = issueCard(input.value, key)
  if (!result.ok) {
    return apiError(
      409,
      "This request already issued a card. Its number was shown once and cannot be shown again.",
      undefined,
      { cardId: result.duplicateOf.id },
    )
  }

  return Response.json(
    { card: result.card, number: result.number },
    { status: 201, headers: { "cache-control": "no-store" } },
  )
}
