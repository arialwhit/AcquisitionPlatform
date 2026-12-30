import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowDownToLine, ChartNoAxesCombined } from 'lucide-react'
import { useStore } from '../lib/store'
import { btn, card, DateFilter, Empty, fmt, Heading } from '../components/ui'
import { exportLeadsFile } from './CrmPage'

export function AnalyticsPage() {
  const { leads, campaigns, conversations, agentRuns, apiUsage, recordExportJob, toast } = useStore()
  const [period, setPeriod] = useState('Last 30 days')

  const filteredLeads = useMemo(() => {
    const now = Date.now()
    const cutoff =
      period === 'Today'
        ? now - 86_400_000
        : period === 'Yesterday'
          ? now - 2 * 86_400_000
          : period === 'Last 7 days'
            ? now - 7 * 86_400_000
            : period === 'Last 30 days'
              ? now - 30 * 86_400_000
              : 0
    return leads.filter((l) => !cutoff || new Date(l.createdAt || now).getTime() >= cutoff)
  }, [leads, period])

  const mechanics = filteredLeads.filter((l) => l.kind === 'Mechanic')
  const customers = filteredLeads.filter((l) => l.kind === 'Customer')
  const qualified = filteredLeads.filter((l) =>
    ['Qualified', 'Permission confirmed', 'Campaign eligible', 'Interested', 'Registered', 'Verified', 'Activated'].includes(
      l.status,
    ),
  )
  const consented = filteredLeads.filter((l) => l.permissionStatus === 'granted')
  const verified = mechanics.filter((l) => ['Verified', 'Activated'].includes(l.status))

  const byStage = useMemo(() => {
    const map = new Map<string, number>()
    filteredLeads.forEach((l) => map.set(l.status, (map.get(l.status) ?? 0) + 1))
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }))
  }, [filteredLeads])

  const bySource = useMemo(() => {
    const map = new Map<string, number>()
    filteredLeads.forEach((l) => {
      const key = l.source || 'Unspecified'
      map.set(key, (map.get(key) ?? 0) + 1)
    })
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .slice(0, 8)
  }, [filteredLeads])

  const byCity = useMemo(() => {
    const map = new Map<string, number>()
    filteredLeads.forEach((l) => {
      const key = l.city || 'Unspecified'
      map.set(key, (map.get(key) ?? 0) + 1)
    })
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .slice(0, 8)
  }, [filteredLeads])

  const metrics: [string, string, string][] = [
    ['Total prospects', fmt(filteredLeads.length), 'Firestore CRM'],
    ['Mechanics', fmt(mechanics.length), 'Mechanic pipeline'],
    ['Customers', fmt(customers.length), 'Customer pipeline'],
    ['Qualified prospects', fmt(qualified.length), 'Stage-based'],
    ['Verified consent', fmt(consented.length), 'Opt-in documented'],
    ['Verified mechanics', fmt(verified.length), 'CRM verified stage'],
    ['Campaigns', fmt(campaigns.length), 'Draft & active'],
    ['Conversations', fmt(conversations.length), 'Unified inbox'],
    ['AI agent runs', fmt(agentRuns.length), 'Audited executions'],
    ['API requests logged', fmt(apiUsage.reduce((s, r) => s + r.requests, 0)), 'Estimated local log'],
  ]

  return (
    <>
      <Heading
        title="Analytics"
        description="Real metrics calculated strictly from your Firestore database records. Zero fabricated figures."
        action={
          <div className="flex flex-wrap gap-2">
            <DateFilter value={period} onChange={setPeriod} />
            <button
              className={btn}
              disabled={!filteredLeads.length}
              onClick={async () => {
                await exportLeadsFile(filteredLeads, 'Excel')
                await recordExportJob('XLSX', filteredLeads.length)
                toast('Exported analytics dataset to Excel.')
              }}
            >
              <ArrowDownToLine size={16} /> Export Excel
            </button>
          </div>
        }
      />

      <div className="grid gap-3 min-[420px]:grid-cols-2 xl:grid-cols-5">
        {metrics.map(([label, val, sub]) => (
          <section key={label} className={`${card} p-4`}>
            <h2 className="text-xs font-bold text-muted">{label}</h2>
            <p className="mt-1 font-display text-2xl font-extrabold">{val}</p>
            <p className="text-xs text-muted">{sub}</p>
          </section>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        {[
          { title: 'Prospects by pipeline stage', data: byStage },
          { title: 'Prospects by lead source', data: bySource },
          { title: 'Prospects by city', data: byCity },
        ].map((chart) => (
          <section key={chart.title} className={`${card} p-5`}>
            <h2 className="text-lg font-extrabold">{chart.title}</h2>
            <p className="mb-4 text-sm text-muted">Computed from live Firestore records</p>
            {chart.data.length ? (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart.data} margin={{ top: 8, right: 8, left: -18, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--rule)" />
                    <XAxis dataKey="name" tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--rule)',
                        borderRadius: 10,
                        color: 'var(--ink)',
                      }}
                    />
                    <Bar dataKey="count" fill="#e88a2c" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <Empty
                icon={ChartNoAxesCombined}
                title="No data yet"
                text="Add or import prospects to populate this chart."
              />
            )}
          </section>
        ))}
      </div>
    </>
  )
}
