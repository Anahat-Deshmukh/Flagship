import { BarChart, Bar, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts'

export default function EvaluationChart({
  days,
}: {
  days: { day: string; enabled: number; disabled: number }[]
}) {
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={days}>
          <CartesianGrid vertical={false} stroke="#262933" />
          <XAxis
            dataKey="day"
            tickFormatter={(v) => String(v).slice(5)}
            tickLine={false}
            minTickGap={22}
          />
          <YAxis width={35} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: '#ffffff0a' }}
            contentStyle={{ background: '#14161c', border: '1px solid #343846' }}
          />
          <Bar dataKey="enabled" fill="#5687ff" stackId="a" isAnimationActive={false} />
          <Bar dataKey="disabled" fill="#787e90" stackId="a" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
