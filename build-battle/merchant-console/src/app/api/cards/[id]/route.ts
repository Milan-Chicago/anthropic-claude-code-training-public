import { cardById, transitionCard } from "@/data/cards"
import { parseCardAction } from "@/lib/cards"
import { NextRequest } from "next/server"
import { apiError } from "../../errors"

type Params = { params: Promise<{ id: string }> }

/** One card's record. Never includes the full number. */
export async function GET(_request: NextRequest, { params }: Params) {
  const card = cardById((await params).id)
  if (!card) return apiError(404, "Card not found.")
  return Response.json({ card })
}

/**
 * Freezes, unfreezes, or cancels a card: `{ "action": "freeze" | "unfreeze" |
 * "cancel" }`. The state machine is enforced here, not only in the UI.
 */
export async function PATCH(request: NextRequest, { params }: Params) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return apiError(400, "The request body must be JSON.")
  }

  const action = parseCardAction((body as { action?: unknown } | null)?.action)
  if (!action.ok) return apiError(400, action.message, "action")

  const result = transitionCard((await params).id, action.value)
  if (!result.ok) {
    return apiError(result.reason === "not_found" ? 404 : 409, result.message)
  }
  return Response.json({ card: result.card })
}
