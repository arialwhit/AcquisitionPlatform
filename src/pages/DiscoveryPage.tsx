import { useState, type FormEvent } from 'react'
import { ExternalLink, Loader2, MapPin, Plus, Search } from 'lucide-react'
import { useStore } from '../lib/store'
import { apiFetch } from '../lib/api'
import { btn, card, Empty, field, Heading, Label, pill, primary } from '../components/ui'
import type { Kind } from '../workspace'

interface DiscoveryResult {
  provider: string
  summary: string
  sources: Array<{ title: string; url: string }>
  places: Array<{
    business: string
    phone: string
    address: string
    website: string
    sourceUrl: string
    source: string
  }>
  estimatedUsage: { requests: number; inputTokens: number; outputTokens: number }
}

export function DiscoveryPage() {
  const { saveLead, recordApiUsage, toast } = useStore()
  const [kind, setKind] = useState<Kind>('Mechanic')
  const [mode, setMode] = useState<'maps' | 'search' | 'places'>('maps')
  const [params, setParams] = useState({
    city: 'Abuja',
    state: 'Federal Capital Territory',
    country: 'Nigeria',
    keywords: '',
    name: '',
    category: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<DiscoveryResult | null>(null)
  const [savedUrls, setSavedUrls] = useState<string[]>([])

  const categories =
    kind === 'Mechanic'
      ? [
          'General automobile mechanics',
          'Auto electricians',
          'Car diagnostic specialists',
          'Vulcanizers',
          'Tyre repairers',
          'Battery and jump-start providers',
          'Towing operators',
          'Mobile mechanics',
          'Vehicle recovery operators',
          'Air-conditioning technicians',
          'Brake specialists',
          'Engine specialists',
        ]
      : [
          'Individual motorists',
          'Fleet operators',
          'Transport companies',
          'Logistics companies',
          'Commercial vehicle operators',
        ]

  async function handleSearch(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await apiFetch<DiscoveryResult>('/api/discovery/search', {
        method: 'POST',
        body: JSON.stringify({ kind, mode, ...params }),
      })
      setResult(data)
      await recordApiUsage({
        provider: mode === 'places' ? 'places' : mode === 'maps' ? 'places' : 'search',
        model: mode === 'places' ? 'places-v1' : 'gemini-helium',
        requests: data.estimatedUsage.requests,
        inputTokens: data.estimatedUsage.inputTokens,
        outputTokens: data.estimatedUsage.outputTokens,
        failed: false,
        estimated: mode !== 'places',
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discovery search failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Heading
        title="Lead Discovery"
        description="Discover real publicly listed mechanics and fleet businesses using Gemini Maps/Search grounding or Google Places API."
      />

      <div className="grid gap-4 xl:grid-cols-[420px_minmax(0,1fr)]">
        <form className={`${card} h-fit space-y-4 p-5`} onSubmit={(e) => void handleSearch(e)}>
          <Label name="Discovery source">
            <select
              className={field}
              value={mode}
              onChange={(e) => setMode(e.target.value as 'maps' | 'search' | 'places')}
            >
              <option value="maps">Google Maps grounding (Gemini)</option>
              <option value="search">Google Search grounding (Gemini)</option>
              <option value="places">Google Places API (requires Places key)</option>
            </select>
          </Label>
          <Label name="Prospect type">
            <select
              className={field}
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as Kind)
                setParams({ ...params, category: '' })
              }}
            >
              <option>Mechanic</option>
              <option>Customer</option>
            </select>
          </Label>
          <Label name="Business category">
            <select
              className={field}
              value={params.category}
              onChange={(e) => setParams({ ...params, category: e.target.value })}
            >
              <option value="">Any category</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Label>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ['city', 'City'],
                ['state', 'State'],
                ['country', 'Country'],
                ['name', 'Business name'],
                ['keywords', 'Keywords / service'],
              ] as const
            ).map(([k, l]) => (
              <Label name={l} key={k}>
                <input
                  className={field}
                  value={params[k]}
                  onChange={(e) => setParams({ ...params, [k]: e.target.value })}
                />
              </Label>
            ))}
          </div>
          <button className={`${primary} w-full`} disabled={loading}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={17} />}
            {loading ? 'Searching live sources…' : 'Run discovery search'}
          </button>
          {error && (
            <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
        </form>

        <section className={`${card} p-5`}>
          {result ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold">Verified discovery output</h2>
                <span className={pill}>{result.sources.length} cited source(s)</span>
              </div>
              <p className="whitespace-pre-wrap rounded-xl border border-rule bg-canvas p-4 text-sm leading-relaxed">
                {result.summary}
              </p>

              {result.places.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-extrabold">Cited businesses & sources</h3>
                  {result.places.map((p, idx) => {
                    const saved = savedUrls.includes(p.sourceUrl || p.business)
                    return (
                      <div
                        key={`${p.sourceUrl}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule p-3 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <strong className="block truncate">{p.business}</strong>
                          <span className="block text-xs text-muted">
                            {p.address}
                            {p.phone ? ` · ${p.phone}` : ''}
                          </span>
                          {p.sourceUrl && /^https?:\/\//i.test(p.sourceUrl) && (
                            <a
                              href={p.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-orange hover:underline"
                            >
                              Open source <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                        <button
                          className={btn}
                          disabled={saved}
                          onClick={async () => {
                            await saveLead({
                              kind,
                              status: 'Discovered',
                              business: p.business,
                              name: p.business,
                              phone: p.phone,
                              address: p.address,
                              city: params.city,
                              state: params.state,
                              specialty: params.category || params.keywords,
                              website: p.website,
                              source: p.source,
                              sourceUrl: p.sourceUrl,
                              confidence: mode === 'places' ? 'verified' : 'inferred',
                              permissionStatus: 'unknown',
                            })
                            setSavedUrls((xs) => [...xs, p.sourceUrl || p.business])
                            toast('Saved prospect to Firestore CRM.')
                          }}
                        >
                          <Plus size={14} /> {saved ? 'Saved' : 'Save to CRM'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <Empty
              icon={MapPin}
              title="Ready to discover real businesses"
              text="Search results cite live Google Maps or Search sources. Missing phone numbers are never invented."
            />
          )}
        </section>
      </div>
    </>
  )
}
