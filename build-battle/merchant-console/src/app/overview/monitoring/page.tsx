import {
  authorizationByWeek,
  countAndVolumeByWeek,
  disputeRateByWeek,
  volumeByWeek,
} from "@/data/analytics"
import { merchantCurrencies } from "@/data/merchants"
import { Currency } from "@/data/types"
import { cx } from "@/lib/utils"
import Link from "next/link"
import {
  AuthorizationMix,
  CountAndVolume,
  DisputeRate,
  VolumeByWeek,
} from "./charts"
import { PeriodControls } from "./period-controls"

export default async function MonitoringPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const params = await searchParams
  // Checked against an allowlist; volumes are only ever summed in one currency.
  const currency: Currency =
    merchantCurrencies.find((c) => c === params.currency) ??
    merchantCurrencies[0]

  const volume = volumeByWeek(12, currency)
  const counts = countAndVolumeByWeek(12, currency)
  const authorization = authorizationByWeek(12)
  const disputes = disputeRateByWeek(12)

  return (
    <section aria-label="Payment monitoring">
      <PeriodControls />

      <nav
        aria-label="Volume currency"
        className="flex gap-2 px-6 pb-4 text-sm"
      >
        <span className="text-gray-500">Volume in</span>
        {merchantCurrencies.map((c) => (
          <Link
            key={c}
            href={`?currency=${c}`}
            aria-current={c === currency ? "page" : undefined}
            className={cx(
              "font-medium hover:underline",
              c === currency
                ? "text-gray-900 dark:text-gray-50"
                : "text-blue-600 dark:text-blue-500",
            )}
          >
            {c}
          </Link>
        ))}
      </nav>

      <dl className="grid grid-cols-1 gap-x-14 gap-y-10 border-t border-gray-200 p-6 md:grid-cols-2 dark:border-gray-800">
        <Panel
          title={`Captured volume (${currency})`}
          description={`Weekly captured ${currency} volume against the same span in the previous period`}
        >
          <VolumeByWeek data={volume} currency={currency} />
        </Panel>

        <Panel
          title={`Payments to volume (${currency})`}
          description={`How ${currency} payment count tracks against the money actually captured`}
        >
          <CountAndVolume data={counts} currency={currency} />
        </Panel>

        <Panel
          title="Authorization mix"
          description="Share of attempted payments that were approved rather than failed"
        >
          <AuthorizationMix data={authorization} />
        </Panel>

        <Panel
          title="Dispute rate"
          description="Share of payments that ended in a dispute, by week"
        >
          <DisputeRate data={disputes} />
        </Panel>
      </dl>
    </section>
  )
}

function Panel({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col justify-between p-0">
      <div>
        <dt className="text-sm font-semibold text-gray-900 dark:text-gray-50">
          {title}
        </dt>
        <dd className="mt-0.5 text-sm/6 text-gray-500 dark:text-gray-500">
          {description}
        </dd>
      </div>
      {children}
    </div>
  )
}
