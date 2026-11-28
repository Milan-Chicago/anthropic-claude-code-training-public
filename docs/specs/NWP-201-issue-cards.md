# SPEC · NWP-201 — Issue virtual cards from the console

> Written before any code. Generated with `/spec`, then edited by a human.
> Load it as context when you build: `@docs/specs/NWP-201-issue-cards.md`

**Ticket:** [NWP-201](../tickets/NWP-201.md)
**Author:** Claude Code, for review
**Status:** building

## Problem

Ops asks the platform team to create virtual cards by hand, 12–20 times a week, and it takes hours. Last month two cards went out with the wrong spend limit because the request lived in a Slack thread. Marcus Bell (Head of Merchant Ops) wants ops to issue a card, see what they have issued, and open one to check it, from the console.

## Current state

- There is no card anything: no type in `src/data/types.ts`, nothing in `src/data/store.ts`, no `/cards` route, no nav entry. Payment card fields (`cardBrand`, `last4`, `src/data/types.ts:31-32`) are a different concept: they describe a customer's card, not an issued one.
- **Store:** `src/data/store.ts:16-38` holds `merchants, payments, refunds, disputes, payouts` on `globalThis`; data comes from `generate()` (`src/data/generate.ts`), deterministic from `SEED` (`generate.ts:16`) via one shared PRNG (`generate.ts:30`). Adding draws to that PRNG mid-run would reshuffle every seeded payment.
- **Merchants** carry a settlement `currency` and `timezone` (`src/data/types.ts:14-22`, `src/data/merchants.ts`). This is what the ticket does not say: a card's currency has an obvious right answer per merchant.
- **Money helpers:** `formatMoney`, `formatMoneyCompact`, `parseAmountToMinorUnits` in `src/lib/money.ts:14-52`. **Dates:** `formatDate`, `formatInZone` in `src/lib/dates.ts:22-36`. **"Now"** is `GENERATED_AT` (`src/data/generate.ts:58`).
- **Route handlers:** only `GET /api/payments` (`src/app/api/payments/route.ts`) and the export. No existing error shape on `main`; `.claude/rules/api-routes.md` requires one.
- **UI primitives:** `Button` (with `isLoading`, `src/components/Button.tsx:99-122`), `Input`, `Select`, `Badge`, `Table`, `Drawer` (Radix Dialog, used as a modal). There is **no `Dialog` component**, although `.claude/rules/components.md` lists one; the Drawer is the dialog. Its close button has no accessible name (`src/components/Drawer.tsx:111-117`).
- **Patterns to copy:** list page `src/app/payouts/page.tsx`, detail page with a timeline in the merchant's zone `src/app/payments/[id]/page.tsx:28-36,96-115`, status pill `src/components/ui/payments/StatusBadge.tsx`, nav `src/components/ui/navigation/AppSidebar.tsx:26-50` + `src/app/siteConfig.ts`.

## Domain rules

| Rule | Source | What breaks if ignored |
| --- | --- | --- |
| "Money is integer minor units. `$250.00` is `25000`." | `merchant-console/CLAUDE.md` §Conventions 1; ticket rule 1 | Limits drift, `$` strings in the store |
| "Generated numbers use the `4242` test BIN and a valid Luhn check digit." Generated server-side. | `CLAUDE.md` §Card rules; `.claude/rules/cards.md` | Real-looking PANs; numbers made in the browser |
| "The full number is returned exactly once, in the creation response. After that, last four only." Store "the last four and the generated number's reference." | `CLAUDE.md`; ticket rule 2; `.claude/rules/api-routes.md` | PAN leaks through list/detail payloads or client state |
| "`active ⇄ frozen`, either to `cancelled`, and `cancelled` is terminal." Guarded on the server. | `CLAUDE.md`; `.claude/rules/cards.md` | A cancelled card comes back to life |
| "Validate on the server … against an allowlist." Merchant, limit `1..5,000,000`, currency `USD/EUR/GBP`. | `CLAUDE.md` §4; ticket core criterion 6 | Client-only checks, bad cards in the store |
| "Use `GENERATED_AT`, not `new Date()`, for 'today'." | `CLAUDE.md` §Data lives in memory | Cards dated months after every payment |
| Same error shape everywhere; message safe to show a user. | `.claude/rules/api-routes.md` | UI cannot render errors consistently |

## Approach

Add a `Card` type and a `cards` array to the store, seeded with a handful of cards from a **separate** PRNG so existing payment data is untouched. Pure card logic (Luhn number generation, masking, the status state machine, input validation) lives in `src/lib/cards.ts` with tests beside it. Store operations (issue, list, find, transition) live in `src/data/cards.ts`. Three route handlers expose them: `POST/GET /api/cards`, `GET/PATCH /api/cards/[id]`. Pages are server components that read the store directly (as `/payouts` and `/payments/[id]` do); the issue dialog and freeze/unfreeze/cancel buttons are client components that call the API and then `router.refresh()`. The stored card holds `last4` and an opaque `numberRef` only; the full number exists in one local variable and the `POST` response body. Every card keeps an event log (issued, frozen, unfrozen, cancelled) shown as a timeline in the merchant's timezone, which answers "what happened to this card last Tuesday".

Decisions the ticket leaves open, taken here so review can overturn them:
- **Currency must match the merchant's settlement currency.** The form preselects it and the server rejects a mismatch (allowlist first, then match). This is the "picks the wrong currency" case.
- **Double submit:** the submit button is disabled while pending, and the request carries an `Idempotency-Key`; a repeat key returns `409` with the existing card id and never re-reveals the number.
- **Timestamps** come from an app clock anchored at `GENERATED_AT` (`GENERATED_AT` + time since the store was created), so new cards sort after seeded data and nothing is dated in the real-world future relative to the rest of the app.

**Considered and rejected:** keeping the full number in the store behind a "revealed" flag (rule 2 forbids persisting it at all); doing validation in the form only (the client is not trusted); seeding cards from the main PRNG (would change every existing payment and payout).

## File map

| File | Add or change | Why |
| --- | --- | --- |
| `src/data/types.ts` | change | `Card`, `CardStatus`, `CardCategory`, `CardEvent` |
| `src/lib/cards.ts` | add | Luhn check digit, number generation on the 4242 BIN, mask, transitions, input validation |
| `src/lib/cards.test.ts` | add | Luhn, BIN, mask, every transition, validation cases |
| `src/data/cards.ts` | add | issue / list / find / transition against the store; seeded cards; app clock |
| `src/data/cards.test.ts` | add | issue never stores the number; idempotency; cancelled is terminal |
| `src/data/store.ts` | change | `cards` + `idempotency` + clock start on the store |
| `src/app/api/cards/route.ts` | add | `GET` list, `POST` issue (201, reveal once) |
| `src/app/api/cards/[id]/route.ts` | add | `GET` detail, `PATCH` freeze/unfreeze/cancel |
| `src/app/cards/page.tsx` | add | list, empty state, issue button |
| `src/app/cards/[id]/page.tsx` | add | detail, spend bar, timeline, actions |
| `src/components/ui/cards/*` | add | IssueCardDialog, CardStatusBadge, CardActions, SpendBar |
| `src/app/siteConfig.ts`, `AppSidebar.tsx` | change | Cards in the nav |
| `src/components/Drawer.tsx` | change | `aria-label="Close"` on the close button |

## Plan

1. **Types + `src/lib/cards.ts` + tests** — done when: `npm test` proves Luhn, BIN, masking, transitions, validation.
2. **Store + `src/data/cards.ts` + seeded cards** — done when: tests prove issue stores no full number and cancelled is terminal.
3. **Route handlers** — done when: `curl` shows 201 with number once, list/detail without it, 400 for each bad input, 409 for an illegal transition.
4. **`/cards` list + issue dialog + success screen** — done when: issuing in the browser shows the full number once, then the list shows `•••• 1234`.
5. **`/cards/[id]` detail + spend bar + actions + timeline** — done when: freeze/unfreeze/cancel work without a reload and appear in the timeline.
6. **Nav, a11y, empty/error states, `/ship-ready`** — done when: test, tsc, lint pass.

## Verification

| Acceptance criterion | How it is proven |
| --- | --- |
| Issue a card | Browser: submit the dialog, card appears in the list; `curl POST` 201 |
| Card list | Browser `/cards`: nickname, merchant, `•••• NNNN`, limit, status, created |
| Card detail | Browser `/cards/[id]`: full record, spend vs limit bar |
| 4242 + Luhn, server-side | `cards.test.ts`; generator only imported by `src/data/cards.ts` |
| Reveal once, mask forever | `cards.test.ts` (stored card has no number); `curl GET` list/detail has no 16-digit string |
| Server-side validation | `curl POST` with missing merchant, 0, -1, 5,000,001, `JPY` → 400 each; `cards.test.ts` |
| Stretch: freeze/unfreeze, spend bar, category, tests, empty/error states | Browser + `cards.test.ts` |

## Risks

- Hot reload re-imports modules: cards live on the `globalThis` store like everything else, so they survive.
- The clock anchor resets on dev-server restart; so does all data, by design.

## Out of scope

- Persistence (NWP-203), auth/roles, real card networks, editing a limit after issue (NWP-202).
- Recording real spend: seeded cards carry a fixed `spent`; new cards start at zero.

## Open questions

- Should a card's currency be allowed to differ from the merchant's settlement currency? This spec says no.
- Should cancelling need a typed confirmation? This spec uses a confirm step in the UI only.
