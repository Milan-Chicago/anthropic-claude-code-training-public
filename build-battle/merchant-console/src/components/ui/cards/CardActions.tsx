"use client"

import { Button } from "@/components/Button"
import { CardAction, CardStatus } from "@/data/types"
import { useRouter } from "next/navigation"
import { useState } from "react"

/**
 * Freeze, unfreeze, or cancel a card without a full page reload. The server
 * enforces the state machine; this only offers the moves that are legal now.
 * Cancelling asks for a second click because it cannot be undone.
 */
export function CardActions({
  cardId,
  nickname,
  status,
  showCancel = false,
}: {
  cardId: string
  nickname: string
  status: CardStatus
  showCancel?: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState<CardAction | null>(null)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (status === "cancelled") return null

  const run = async (action: CardAction) => {
    setPending(action)
    setError(null)
    try {
      const response = await fetch(`/api/cards/${encodeURIComponent(cardId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setError(body?.error?.message ?? "That did not work. Try again.")
        return
      }
      setConfirmingCancel(false)
      router.refresh()
    } catch {
      setError("Could not reach the server. Try again.")
    } finally {
      setPending(null)
    }
  }

  const toggle: CardAction = status === "frozen" ? "unfreeze" : "freeze"

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {!confirmingCancel && (
        <Button
          variant="secondary"
          className="py-1"
          isLoading={pending === toggle}
          loadingText={toggle === "freeze" ? "Freezing…" : "Unfreezing…"}
          disabled={pending !== null}
          aria-label={`${toggle === "freeze" ? "Freeze" : "Unfreeze"} ${nickname}`}
          onClick={() => run(toggle)}
        >
          {toggle === "freeze" ? "Freeze" : "Unfreeze"}
        </Button>
      )}
      {showCancel &&
        (confirmingCancel ? (
          <>
            <span className="text-sm text-gray-700 dark:text-gray-300">
              Cancel for good? This cannot be undone.
            </span>
            <Button
              variant="destructive"
              className="py-1"
              isLoading={pending === "cancel"}
              loadingText="Cancelling…"
              onClick={() => run("cancel")}
            >
              Yes, cancel card
            </Button>
            <Button
              variant="secondary"
              className="py-1"
              disabled={pending !== null}
              onClick={() => setConfirmingCancel(false)}
            >
              Keep card
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            className="py-1"
            disabled={pending !== null}
            onClick={() => setConfirmingCancel(true)}
          >
            Cancel card
          </Button>
        ))}
      {error && (
        <p role="alert" className="w-full text-right text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}
