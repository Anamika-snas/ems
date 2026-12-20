"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatINR } from "./format";

const shortDay = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
});

/** Cumulative sales area chart. Kept in its own module so recharts loads lazily. */
export default function SalesChart({
  daily,
}: {
  daily: { day: string; cumulative: number }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart
        data={daily}
        margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
      >
        <defs>
          <linearGradient id="og-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#e4e0f5" vertical={false} />
        <XAxis
          dataKey="day"
          tickFormatter={(d) => shortDay.format(new Date(d))}
          tick={{ fontSize: 10, fill: "#6b6593" }}
          axisLine={false}
          tickLine={false}
          minTickGap={24}
        />
        <YAxis
          tick={{ fontSize: 10, fill: "#6b6593" }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) =>
            v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
          }
        />
        <Tooltip
          formatter={(v) => [formatINR(Number(v)), "Collected so far"]}
          labelFormatter={(d) => shortDay.format(new Date(String(d)))}
          contentStyle={{
            borderRadius: 10,
            border: "1px solid #ddd7f3",
            fontSize: 12,
          }}
        />
        <Area
          type="monotone"
          dataKey="cumulative"
          stroke="#1e3a8a"
          strokeWidth={2}
          fill="url(#og-area)"
          dot={false}
          activeDot={{ r: 4 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
