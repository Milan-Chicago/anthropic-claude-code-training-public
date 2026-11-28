"use client"

import { Button } from "@/components/Button"
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/Drawer"
import { Input } from "@/components/Input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select"
import { Card, Currency } from "@/data/types"
import {
  CARD_CATEGORIES,
  CARD_CURRENCIES,
  groupCardNumber,
  MAX_SPEND_LIMIT,
  NICKNAME_MAX_LENGTH,
} from "@/lib/cards"
import { formatMoney, parseAmountToMinorUnits } from "@/lib/money"
import { Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"

type MerchantOption = { id: string; name: string; currency: Currency }
type Field = "merchantId" | "nickname" | "spendLimit" | "currency" | "category"

const EMPTY = { merchantId: "", nickname: "", limit: "", currency: "", category: "" }

/**
 * Issue a virtual card (NWP-201). The server validates and generates the
 * number; this form only helps the user get it right first time. After a
 * successful issue the full number is shown once, then dropped from state
 * the moment the dialog closes.
 */
export function IssueCardDialog({ merchants }: { merchants: MerchantOption[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState<{ message: string; field?: Field } | null>(null)
  const [pending, setPending] = useState(false)
  const [issued, setIssued] = useState<{ card: Card; number: string } | null>(null)
  // One key per opening of the dialog: a double click or a retry of the same
  // submission is recognised by the server and does not issue a second card.
  const [idempotencyKey, setIdempotencyKey] = useState("")

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      setForm(EMPTY)
      setError(null)
      setIdempotencyKey(crypto.randomUUID())
    } else {
      // Never leave the full number in client state after the reveal.
      if (issued) router.refresh()
      setIssued(null)
    }
  }

  const merchant = merchants.find((m) => m.id === form.merchantId)
  const set = (changes: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...changes }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (pending) return
    setError(null)

    if (!form.merchantId) return setError({ field: "merchantId", message: "Choose a merchant." })
    if (!form.nickname.trim()) {
      return setError({ field: "nickname", message: "Give the card a nickname." })
    }
    const spendLimit = parseAmountToMinorUnits(form.limit)
    if (spendLimit === null) {
      return setError({ field: "spendLimit", message: "Enter the limit as an amount, like 250 or 250.00." })
    }
    if (!form.currency) return setError({ field: "currency", message: "Choose a currency." })
    if (!form.category) return setError({ field: "category", message: "Choose a spending category." })

    setPending(true)
    try {
      const response = await fetch("/api/cards", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
        body: JSON.stringify({
          merchantId: form.merchantId,
          nickname: form.nickname,
          spendLimit,
          currency: form.currency,
          category: form.category,
        }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        setError({
          message: body?.error?.message ?? "The card could not be issued. Try again.",
          field: body?.error?.field,
        })
        return
      }
      setIssued({ card: body.card, number: body.number })
    } catch {
      setError({ message: "Could not reach the server. Check your connection and try again." })
    } finally {
      setPending(false)
    }
  }

  const fieldError = (field: Field) => (error?.field === field ? error.message : undefined)

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerTrigger asChild>
        <Button className="w-full gap-2 sm:w-fit">
          <Plus className="-ml-0.5 size-4 shrink-0" aria-hidden="true" />
          Issue card
        </Button>
      </DrawerTrigger>
      <DrawerContent className="sm:max-w-md">
        {issued ? (
          <Success issued={issued} />
        ) : (
          <form onSubmit={submit} noValidate className="flex h-full flex-col">
            <DrawerHeader>
              <DrawerTitle>Issue a virtual card</DrawerTitle>
              <DrawerDescription>
                Single-merchant, virtual, and limited from the moment it exists.
              </DrawerDescription>
            </DrawerHeader>

            <DrawerBody className="flex flex-col gap-5">
              <FormField id="card-nickname" label="Nickname" error={fieldError("nickname")}>
                <Input
                  id="card-nickname"
                  value={form.nickname}
                  maxLength={NICKNAME_MAX_LENGTH}
                  placeholder="e.g. Google Ads"
                  hasError={!!fieldError("nickname")}
                  aria-invalid={!!fieldError("nickname")}
                  aria-describedby={fieldError("nickname") ? "card-nickname-error" : undefined}
                  onChange={(event) => set({ nickname: event.target.value })}
                  autoFocus
                />
              </FormField>

              <FormField id="card-merchant" label="Merchant" error={fieldError("merchantId")}>
                <Select
                  value={form.merchantId}
                  onValueChange={(merchantId) => {
                    // Default the currency to the merchant's settlement currency.
                    const next = merchants.find((m) => m.id === merchantId)
                    set({ merchantId, currency: next?.currency ?? "" })
                  }}
                >
                  <SelectTrigger
                    id="card-merchant"
                    hasError={!!fieldError("merchantId")}
                    aria-invalid={!!fieldError("merchantId")}
                    aria-describedby={fieldError("merchantId") ? "card-merchant-error" : undefined}
                  >
                    <SelectValue placeholder="Choose a merchant" />
                  </SelectTrigger>
                  <SelectContent>
                    {merchants.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-[1fr_8rem]">
                <FormField
                  id="card-limit"
                  label="Spend limit"
                  error={fieldError("spendLimit")}
                  hint={
                    form.currency
                      ? `Up to ${formatMoney(MAX_SPEND_LIMIT, form.currency as Currency)}`
                      : undefined
                  }
                >
                  <Input
                    id="card-limit"
                    inputMode="decimal"
                    autoComplete="off"
                    value={form.limit}
                    placeholder="250.00"
                    hasError={!!fieldError("spendLimit")}
                    aria-invalid={!!fieldError("spendLimit")}
                    aria-describedby={fieldError("spendLimit") ? "card-limit-error" : "card-limit-hint"}
                    onChange={(event) => set({ limit: event.target.value })}
                  />
                </FormField>
                <FormField id="card-currency" label="Currency" error={fieldError("currency")}>
                  <Select value={form.currency} onValueChange={(currency) => set({ currency })}>
                    <SelectTrigger
                      id="card-currency"
                      hasError={!!fieldError("currency")}
                      aria-invalid={!!fieldError("currency")}
                      aria-describedby={fieldError("currency") ? "card-currency-error" : undefined}
                    >
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {CARD_CURRENCIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
              {merchant && form.currency && form.currency !== merchant.currency && (
                <p className="-mt-3 text-sm text-amber-700 dark:text-amber-500">
                  {merchant.name} settles in {merchant.currency}. Cards must match.
                </p>
              )}

              <FormField
                id="card-category"
                label="Spending category"
                error={fieldError("category")}
                hint="The card only works for this kind of spend."
              >
                <Select value={form.category} onValueChange={(category) => set({ category })}>
                  <SelectTrigger
                    id="card-category"
                    hasError={!!fieldError("category")}
                    aria-invalid={!!fieldError("category")}
                    aria-describedby={fieldError("category") ? "card-category-error" : "card-category-hint"}
                  >
                    <SelectValue placeholder="Choose a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(CARD_CATEGORIES).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              {error && !error.field && (
                <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-400">
                  {error.message}
                </p>
              )}
            </DrawerBody>

            <DrawerFooter className="mt-6">
              <DrawerClose asChild>
                <Button variant="secondary" type="button">
                  Cancel
                </Button>
              </DrawerClose>
              <Button type="submit" isLoading={pending} loadingText="Issuing…">
                Issue card
              </Button>
            </DrawerFooter>
          </form>
        )}
      </DrawerContent>
    </Drawer>
  )
}

function Success({ issued }: { issued: { card: Card; number: string } }) {
  const { card, number } = issued
  return (
    <div className="flex h-full flex-col">
      <DrawerHeader>
        <DrawerTitle>Card issued</DrawerTitle>
        <DrawerDescription>
          {card.nickname} · {formatMoney(card.spendLimit, card.currency)} limit
        </DrawerDescription>
      </DrawerHeader>
      <DrawerBody className="flex flex-col gap-4">
        <p role="status" className="text-sm text-gray-700 dark:text-gray-300">
          This is the only time the full number is shown. Copy it somewhere safe
          now; afterwards the console shows only the last four digits.
        </p>
        <p
          className="rounded-md bg-gray-50 p-4 text-center font-mono text-xl tracking-wider text-gray-900 tabular-nums dark:bg-gray-900 dark:text-gray-50"
          aria-label={`Card number ${groupCardNumber(number)}`}
        >
          {groupCardNumber(number)}
        </p>
      </DrawerBody>
      <DrawerFooter className="mt-6">
        <DrawerClose asChild>
          <Button>Done</Button>
        </DrawerClose>
      </DrawerFooter>
    </div>
  )
}

function FormField({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-gray-900 dark:text-gray-50">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-gray-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
