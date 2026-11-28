import { Currency } from "@/data/types"
import { formatMoney } from "@/lib/money"
import { cx } from "@/lib/utils"

/** Spend past this share of the limit turns the bar amber. */
const WARN_AT = 0.8

/**
 * Spend against the limit. Takes minor units and a currency and formats
 * here, at the edge. The bar is an SVG so its width needs no inline style.
 */
export function SpendBar({
  spent,
  limit,
  currency,
}: {
  spent: number
  limit: number
  currency: Currency
}) {
  const share = limit > 0 ? Math.min(spent / limit, 1) : 0
  const percent = Math.round(share * 100)
  const warn = share > WARN_AT

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span className="tabular-nums text-gray-900 dark:text-gray-50">
          {formatMoney(spent, currency)}{" "}
          <span className="text-gray-500">of {formatMoney(limit, currency)}</span>
        </span>
        <span className={cx("tabular-nums", warn ? "text-amber-700 dark:text-amber-500" : "text-gray-500")}>
          {percent}% used
        </span>
      </div>
      <svg
        className="mt-2 h-2 w-full overflow-hidden rounded-full"
        role="progressbar"
        aria-label="Spend against limit"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(spent, limit)}
        aria-valuetext={`${formatMoney(spent, currency)} of ${formatMoney(limit, currency)}, ${percent}% used`}
      >
        <rect width="100%" height="100%" className="fill-gray-200 dark:fill-gray-800" />
        <rect
          width={`${share * 100}%`}
          height="100%"
          className={warn ? "fill-amber-500" : "fill-blue-500"}
        />
      </svg>
      <p className="mt-1.5 text-sm text-gray-500">
        {formatMoney(Math.max(limit - spent, 0), currency)} remaining
      </p>
    </div>
  )
}
