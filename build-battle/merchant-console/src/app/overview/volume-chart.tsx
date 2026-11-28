"use client"

import { BarChart } from "@/components/BarChart"
import { Currency } from "@/data/types"
import { formatMoneyCompact } from "@/lib/money"

/** Values arrive as integer minor units and are formatted only here. */
export function VolumeChart({
  data,
  currency,
}: {
  data: { date: string; Captured: number; Refunded: number }[]
  currency: Currency
}) {
  return (
    <BarChart
      className="mt-2 h-72"
      data={data}
      index="date"
      categories={["Captured", "Refunded"]}
      colors={["blue", "gray"]}
      valueFormatter={(value: number) => formatMoneyCompact(value, currency)}
      yAxisWidth={64}
      showLegend
    />
  )
}
