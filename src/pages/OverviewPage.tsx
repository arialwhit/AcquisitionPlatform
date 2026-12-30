import { useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  ChevronRight,
  ClipboardCheck,
  ListChecks,
  MapPin,
  Megaphone,
  Plug,
  Sparkles,
  Upload,
  UserRoundCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useStore } from '../lib/store'
import { card, DateFilter, fmt, Heading, Modal, pill, primary } from '../components/ui'

const setupSteps: [string, string, LucideIcon, string][] = [
  ['Check integrations', 'Verify Gemini, WhatsApp, Gmail & Places status.', Plug, '/integrations'],
  ['Import your contacts', 'Upload CSV/XLSX/JSON and deduplicate into Firestore.', Upload, '/data'],
  ['Create a campaign', 'Draft outreach and verify consent eligibility.', Megaphone, '/campaigns'],
]

export function OverviewPage() {
  const [period, setPeriod] = useState('Last 30 days')
  const [setup, setSetup] = useState(false)
  const [imageError, setImageError] = useState(false)
  const { leads, campaigns, conversations, approvals, agentRuns, dataJobs } = useStore()

  const qualified = leads.filter((l) =>
    ['Qualified', 'Permission confirmed', 'Campaign eligible', 'Interested', 'Registered', 'Verified', 'Activated'].includes(
      l.status,
    ),
  ).length
  const verified = leads.filter((l) => l.kind === 'Mechanic' && ['Verified', 'Activated'].includes(l.status)).length
  const consented = leads.filter((l) => l.permissionStatus === 'granted').length

  const done = [true, dataJobs.some((j) => j.kind === 'import') || leads.length > 0, campaigns.length > 0]

  const metrics: [string, LucideIcon, string, string, string][] = [
    ['Total prospects', Users, 'bg-[#eaf0fc] text-[#31569b]', fmt(leads.length), 'Firestore CRM'],
    ['Qualified prospects', UserRoundCheck, 'bg-[#e6f5ee] text-[#23734d]', fmt(qualified), 'Stage-based count'],
    ['Opt-in consent', Megaphone, 'bg-[#fff1e3] text-[#9b4c08]', fmt(consented), 'Verified permission'],
    ['Verified mechanics', ClipboardCheck, 'bg-[#f0eafe] text-[#694ca0]', fmt(verified), 'Verified/Activated'],
  ]

  const stageCounts = Array.from(
    leads.reduce((map, l) => map.set(l.status, (map.get(l.status) ?? 0) + 1), new Map<string, number>()).entries(),
  ).map(([stage, count]) => ({ stage, count }))

  return (
    <>
      <Heading
        title="Overview"
        description="Track live acquisition, CRM records, approvals, and AI activity across AutoTech ResQ Growth OS."
        action={<DateFilter value={period} onChange={setPeriod} />}
      />

      <section className="relative isolate mb-5 overflow-hidden rounded-2xl border border-[#253e5c] bg-[#0b1e38] text-white shadow-sm">
        {!imageError && (
          <img
            className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_64%]"
            src="/abuja-night.png"
            onError={() => setImageError(true)}
            alt=""
          />
        )}
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#091b33_0%,#0b1e38eb_36%,#0b1e3866_72%,#0b1e382a_100%)]" />
        <div className="p-5 sm:p-7">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#f6b36e65] bg-[#0b1e38c9] px-2.5 py-1 text-xs font-extrabold tracking-[.11em] text-[#ffc082]">
            <Sparkles size={13} /> ACQUISITION WORKSPACE
          </div>
          <h2 className="max-w-xl text-[30px] font-extrabold leading-[1.1] tracking-[-.04em] sm:text-[38px]">
            Your growth command centre.
          </h2>
          <p className="mt-2 max-w-[490px] text-sm leading-relaxed text-[#d9e5f5]">
            Connected to Firebase Authentication, Firestore, and your server-side Gemini AI assistant. All
            metrics reflect real database records only.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button className={primary} onClick={() => setSetup(true)}>
              Set up workspace <ArrowRight size={17} />
            </button>
            <Link
              to="/command"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/30 bg-navy/80 px-3.5 text-sm font-bold hover:bg-navy"
            >
              <Sparkles size={16} /> AI Command Centre
            </Link>
          </div>
        </div>
        <div className="absolute bottom-5 right-5 hidden items-center gap-1.5 rounded-full border border-white/25 bg-navy/90 px-2.5 py-1 text-xs font-semibold text-white md:flex">
          <MapPin size={14} className="text-orange" /> Abuja, Nigeria
        </div>
      </section>

      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold tracking-tight">Acquisition snapshot</h2>
        <Link to="/analytics" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-extrabold text-ink hover:underline">
          View analytics <ArrowUpRight size={16} />
        </Link>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([name, Icon, color, val, desc]) => (
          <section key={name} className={`${card} min-w-0 p-4`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${color}`}>
                <Icon size={18} />
              </span>
              <span className={pill}>Live Firestore</span>
            </div>
            <p className="mt-3 text-sm font-bold text-muted">{name}</p>
            <p className="my-0.5 font-display text-2xl font-extrabold">{val}</p>
            <p className="text-sm text-muted">{desc}</p>
          </section>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(290px,1fr)]">
        <section className={`${card} min-w-0 p-5`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">Pipeline distribution</h2>
              <p className="mt-1 text-sm text-muted">Calculated live from Firestore CRM records</p>
            </div>
            <span className={pill}>
              <span className="size-2 rounded-full bg-emerald-500" /> Real data only
            </span>
          </div>
          {stageCounts.length ? (
            <div className="mt-4 h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stageCounts} margin={{ top: 6, right: 8, left: -20, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--rule)" />
                  <XAxis dataKey="stage" tick={{ fill: 'var(--muted)', fontSize: 11 }} />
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
            <div className="mt-5 grid h-[170px] place-items-center rounded-xl border border-dashed border-rule bg-canvas text-center">
              <div className="p-4">
                <strong className="text-sm">No acquisition records yet</strong>
                <p className="mt-1 text-sm text-muted">Add a prospect, run Lead Discovery, or import a spreadsheet.</p>
              </div>
            </div>
          )}
        </section>

        <section className={`${card} p-5`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">Workspace setup</h2>
              <p className="mt-1 text-sm text-muted">Get ready for your first campaign.</p>
            </div>
            <span className="rounded-full bg-[#fff1e2] px-2.5 py-1 text-xs font-extrabold text-[#864306]">
              {done.filter(Boolean).length} / 3 complete
            </span>
          </div>
          <div className="my-4 h-1.5 overflow-hidden rounded-full bg-soft">
            <div
              className="h-full rounded-full bg-orange"
              style={{ width: `${(done.filter(Boolean).length / 3) * 100}%` }}
            />
          </div>
          <div className="divide-y divide-rule">
            {setupSteps.map(([title, desc, Icon, to], i) => (
              <Link to={to} key={title} className="flex min-h-[57px] items-center gap-3 rounded-sm py-1.5 hover:bg-canvas">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-soft text-muted">
                  {done[i] ? <Check size={16} /> : <Icon size={16} />}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm">{title}</strong>
                  <span className="block text-sm text-muted">{desc}</span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-muted" />
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {[
          ['Campaigns', `${campaigns.length} saved`, Megaphone, '/campaigns'],
          ['AI agent runs', `${agentRuns.length} audited`, Bot, '/command'],
          [
            'Pending approvals',
            `${approvals.filter((a) => a.status === 'pending').length} pending · ${conversations.length} threads`,
            ListChecks,
            '/activity',
          ],
        ].map(([title, sub, Icon, to]) => {
          const Glyph = Icon as LucideIcon
          return (
            <Link key={String(title)} to={String(to)} className={`${card} flex min-h-20 items-center gap-3 px-4 hover:bg-soft`}>
              <Glyph size={19} className="text-muted" />
              <span className="flex-1 text-sm font-bold">
                {String(title)}
                <span className="block font-normal text-muted">{String(sub)}</span>
              </span>
              <ArrowUpRight size={16} />
            </Link>
          )
        })}
      </div>

      {setup && (
        <Modal close={() => setSetup(false)} title="Workspace setup checklist">
          <div className="divide-y divide-rule">
            {setupSteps.map(([title, desc, Icon, to], i) => (
              <Link
                key={title}
                to={to}
                onClick={() => setSetup(false)}
                className="flex min-h-16 items-center gap-3 text-sm hover:bg-soft"
              >
                <Icon size={20} />
                <span className="flex-1">
                  <strong>{title}</strong>
                  <span className="block text-muted">{desc}</span>
                </span>
                {done[i] ? <Check size={18} className="text-emerald-600" /> : <ChevronRight size={18} />}
              </Link>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}
