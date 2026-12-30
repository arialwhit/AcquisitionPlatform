import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useStore } from '../lib/store'
import type { FirestoreLead } from '../lib/data'
import { csvCell, download, normalizePhone, stagesFor, type Kind } from '../workspace'
import { btn, buttonIcon, card, Empty, field, fmt, Heading, Label, Modal, pill, primary } from '../components/ui'

type SortKey = 'contact' | 'kind' | 'specialty' | 'city' | 'permissionStatus' | 'status'

export async function exportLeadsFile(leads: FirestoreLead[], format: string) {
  const keys = [
    'id',
    'kind',
    'status',
    'name',
    'business',
    'phone',
    'whatsapp',
    'email',
    'city',
    'state',
    'specialty',
    'website',
    'source',
    'confidence',
    'permissionStatus',
    'tags',
    'assignedTo',
    'notes',
    'createdAt',
  ] as const
  const rows = [Array.from(keys), ...leads.map((l) => keys.map((k) => String(l[k] ?? '')))]
  if (format === 'JSON') {
    download('autotech-contacts.json', JSON.stringify(leads, null, 2), 'application/json')
  } else if (format === 'Excel') {
    const { default: write } = await import('write-excel-file/browser')
    await write(rows.map((r) => r.map((value) => ({ value, type: String })))).toFile('autotech-contacts.xlsx')
  } else {
    download(
      'autotech-contacts.csv',
      rows.map((r) => r.map(csvCell).join(',')).join('\r\n'),
      'text/csv;charset=utf-8',
    )
  }
}

export function CrmPage({ kind }: { kind?: Kind }) {
  const { leads, saveLead, deleteLead, recordConsent, recordExportJob, toast } = useStore()
  const location = useLocation()
  const [search, setSearch] = useState(new URLSearchParams(location.search).get('q') ?? '')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [sortKey, setSortKey] = useState<SortKey>('contact')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [selected, setSelected] = useState<string[]>([])
  const [editing, setEditing] = useState<Partial<FirestoreLead> & { kind: Kind } | null>(null)
  const [consentLead, setConsentLead] = useState<FirestoreLead | null>(null)
  const [consentChannel, setConsentChannel] = useState<'whatsapp' | 'email' | 'both'>('whatsapp')
  const [consentStatus, setConsentStatus] = useState<'granted' | 'denied' | 'opted_out'>('granted')
  const [consentEvidence, setConsentEvidence] = useState('')
  const [error, setError] = useState('')
  const [removeConfirm, setRemoveConfirm] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setSearch(new URLSearchParams(location.search).get('q') ?? '')
    setPage(0)
  }, [location.search])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return leads.filter(
      (l) =>
        (!kind || l.kind === kind) &&
        (!status || l.status === status) &&
        (!q ||
          [l.name, l.business, l.phone, l.email, l.city, l.specialty, l.tags, l.source]
            .join(' ')
            .toLowerCase()
            .includes(q)),
    )
  }, [leads, kind, status, search])

  const sorted = useMemo(() => {
    const val = (l: FirestoreLead, key: SortKey) => {
      switch (key) {
        case 'contact':
          return (l.name || l.business || 'Unnamed').toLowerCase()
        case 'kind':
          return (l.kind || '').toLowerCase()
        case 'specialty':
          return (l.specialty || '').toLowerCase()
        case 'city':
          return (l.city || '').toLowerCase()
        case 'permissionStatus':
          return (l.permissionStatus || '').toLowerCase()
        case 'status':
          return (l.status || '').toLowerCase()
      }
    }
    const dir = sortDir === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => val(a, sortKey).localeCompare(val(b, sortKey)) * dir)
  }, [filtered, sortKey, sortDir])

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const pageSize = 12
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const current = Math.min(page, totalPages - 1)
  const shown = useMemo(
    () => sorted.slice(current * pageSize, current * pageSize + pageSize),
    [sorted, current],
  )

  const sortColumns: { key: SortKey; label: string }[] = [
    { key: 'contact', label: 'Contact' },
    { key: 'kind', label: 'Pipeline' },
    { key: 'specialty', label: 'Specialty' },
    { key: 'city', label: 'City' },
    { key: 'permissionStatus', label: 'Consent' },
    { key: 'status', label: 'Stage' },
  ]

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    const name = (editing.name || '').trim()
    const business = (editing.business || '').trim()
    const rawPhone = (editing.phone || '').trim()
    const email = (editing.email || '').trim()
    if (!name && !business) {
      setError('Add a full name or business name.')
      return
    }
    if (!rawPhone && !email) {
      setError('Add a phone number or email address.')
      return
    }
    let phone = ''
    if (rawPhone) {
      phone = normalizePhone(rawPhone)
      if (!phone) {
        setError('Invalid phone number. Nigerian numbers are normalized to +234.')
        return
      }
      if (leads.some((x) => x.id !== editing.id && x.phone === phone)) {
        setError('Duplicate normalized phone number already exists in your CRM.')
        return
      }
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Invalid email address.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await saveLead({
        ...editing,
        name,
        business,
        phone,
        email,
      })
      setEditing(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save contact.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Heading
        title={kind ? `${kind} CRM` : 'All Prospects'}
        description="Manage synced Firestore records, consent status, and acquisition pipelines."
        action={
          <button
            className={primary}
            onClick={() => {
              setError('')
              setRemoveConfirm(false)
              setEditing({
                kind: kind ?? 'Mechanic',
                status: 'New',
                city: 'Abuja',
                state: 'Federal Capital Territory',
                confidence: 'manual',
                permissionStatus: 'unknown',
              })
            }}
          >
            <Plus size={18} /> Add prospect
          </button>
        }
      />

      <section className={card}>
        <div className="flex flex-wrap items-center gap-2 border-b border-rule p-4">
          <input
            className={`${field} max-w-[260px]`}
            type="search"
            placeholder="Search contacts…"
            aria-label="Search contacts"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
          />
          <select
            className={`${field} w-auto max-w-full`}
            aria-label="Pipeline status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All statuses</option>
            {(kind
              ? stagesFor(kind)
              : [...new Set([...stagesFor('Mechanic'), ...stagesFor('Customer')])]
            ).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button
            className={`${btn} sm:ml-auto`}
            disabled={!filtered.length}
            onClick={async () => {
              const target = selected.length ? filtered.filter((l) => selected.includes(l.id)) : filtered
              await exportLeadsFile(target, 'CSV')
              await recordExportJob('CSV', target.length)
              toast(`Exported ${target.length} records as CSV.`)
            }}
          >
            <ArrowDownToLine size={16} /> Export CSV
          </button>
        </div>

        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-rule bg-soft/60 px-4 py-2 text-sm">
            <strong>{selected.length} selected</strong>
            <button className={buttonIcon} aria-label="Clear selection" onClick={() => setSelected([])}>
              <X size={16} />
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-canvas text-muted">
              <tr>
                <th className="px-3 py-3 font-bold">
                  <input
                    type="checkbox"
                    aria-label="Select visible contacts"
                    checked={shown.length > 0 && shown.every((l) => selected.includes(l.id))}
                    onChange={(e) =>
                      setSelected((xs) =>
                        e.target.checked
                          ? [...new Set([...xs, ...shown.map((l) => l.id)])]
                          : xs.filter((id) => !shown.some((l) => l.id === id)),
                      )
                    }
                  />
                </th>
                {sortColumns.map((col) => (
                  <th
                    key={col.key}
                    className="px-3 py-3 font-bold"
                    aria-sort={sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-ink"
                      onClick={() => toggleSort(col.key)}
                    >
                      {col.label}
                      <ArrowUpDown size={13} />
                    </button>
                  </th>
                ))}
                <th className="px-3 py-3 font-bold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((lead) => {
                const tone =
                  lead.permissionStatus === 'granted'
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : lead.permissionStatus === 'opted_out' || lead.permissionStatus === 'denied'
                      ? 'text-red-700 dark:text-red-300'
                      : 'text-muted'
                return (
                  <tr key={lead.id} className="border-t border-rule hover:bg-canvas/50">
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Select ${lead.name || lead.business}`}
                        checked={selected.includes(lead.id)}
                        onChange={(e) =>
                          setSelected((xs) =>
                            e.target.checked ? [...xs, lead.id] : xs.filter((id) => id !== lead.id),
                          )
                        }
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div>
                        <strong className="block">{lead.name || lead.business || 'Unnamed'}</strong>
                        <span className="text-xs text-muted">{lead.phone || lead.email || 'No contact info'}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">{lead.kind}</td>
                    <td className="px-3 py-2.5">{lead.specialty || '—'}</td>
                    <td className="px-3 py-2.5">{lead.city || '—'}</td>
                    <td className="px-3 py-2.5">
                      <span className={`${pill} ${tone}`}>{lead.permissionStatus.replace('_', ' ')}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={pill}>{lead.status}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          className={btn}
                          onClick={() => {
                            setError('')
                            setRemoveConfirm(false)
                            setEditing({ ...lead })
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={btn}
                          title="Record consent"
                          onClick={() => {
                            setConsentLead(lead)
                            setConsentStatus('granted')
                            setConsentEvidence(lead.permissionEvidence || '')
                          }}
                        >
                          <ShieldCheck size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {!shown.length && (
          <Empty
            icon={Users}
            title={leads.length ? 'No matching prospects' : 'No prospects in database yet'}
            text={
              leads.length
                ? 'Adjust your search query or pipeline stage filter.'
                : 'Add a prospect manually, import a spreadsheet, or use Lead Discovery.'
            }
          >
            <Link className={btn} to="/data">
              Import contacts <ArrowRight size={16} />
            </Link>
          </Empty>
        )}

        <div className="flex items-center justify-between border-t border-rule px-4 py-1 text-sm text-muted">
          <span>{fmt(filtered.length)} synced records</span>
          <div className="flex items-center gap-1">
            <button
              className={buttonIcon}
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={18} />
            </button>
            <span>
              Page {current + 1} / {totalPages}
            </span>
            <button
              className={buttonIcon}
              disabled={current + 1 >= totalPages}
              onClick={() => setPage(current + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {editing && (
        <Modal
          wide
          title={editing.id ? 'Edit prospect' : 'Add prospect'}
          close={() => setEditing(null)}
        >
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Label name="Pipeline">
                <select
                  className={field}
                  value={editing.kind}
                  onChange={(e) => setEditing({ ...editing, kind: e.target.value as Kind, status: 'New' })}
                >
                  <option>Mechanic</option>
                  <option>Customer</option>
                </select>
              </Label>
              <Label name="Stage">
                <select
                  className={field}
                  value={editing.status || 'New'}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                >
                  {stagesFor(editing.kind).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Label>
              <Label name="Full name">
                <input
                  className={field}
                  value={editing.name ?? ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </Label>
              <Label name="Business / workshop name">
                <input
                  className={field}
                  value={editing.business ?? ''}
                  onChange={(e) => setEditing({ ...editing, business: e.target.value })}
                />
              </Label>
              <Label name="Phone (auto-normalized to +234)">
                <input
                  className={field}
                  value={editing.phone ?? ''}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                />
              </Label>
              <Label name="Email">
                <input
                  className={field}
                  type="email"
                  value={editing.email ?? ''}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                />
              </Label>
              <Label name="City">
                <input
                  className={field}
                  value={editing.city ?? ''}
                  onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                />
              </Label>
              <Label name="Specialty / service interest">
                <input
                  className={field}
                  value={editing.specialty ?? ''}
                  onChange={(e) => setEditing({ ...editing, specialty: e.target.value })}
                />
              </Label>
              <Label name="Website">
                <input
                  className={field}
                  value={editing.website ?? ''}
                  onChange={(e) => setEditing({ ...editing, website: e.target.value })}
                />
              </Label>
              <Label name="Tags">
                <input
                  className={field}
                  value={editing.tags ?? ''}
                  onChange={(e) => setEditing({ ...editing, tags: e.target.value })}
                />
              </Label>
              <Label name="Assigned to">
                <input
                  className={field}
                  value={editing.assignedTo ?? ''}
                  onChange={(e) => setEditing({ ...editing, assignedTo: e.target.value })}
                />
              </Label>
              <Label name="Lead source">
                <input
                  className={field}
                  value={editing.source ?? ''}
                  onChange={(e) => setEditing({ ...editing, source: e.target.value })}
                />
              </Label>
            </div>
            <Label name="Internal notes">
              <textarea
                className={field}
                rows={3}
                value={editing.notes ?? ''}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
              />
            </Label>
            {error && (
              <p role="alert" className="text-sm font-bold text-red-700 dark:text-red-300">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-between gap-2">
              {editing.id && (
                <button
                  type="button"
                  className={btn}
                  onClick={async () => {
                    if (!removeConfirm) {
                      setRemoveConfirm(true)
                      return
                    }
                    await deleteLead(editing.id!)
                    setEditing(null)
                  }}
                >
                  <Trash2 size={16} /> {removeConfirm ? 'Confirm delete' : 'Delete prospect'}
                </button>
              )}
              <button className={`${primary} ml-auto`} disabled={saving}>
                {saving ? 'Saving…' : 'Save prospect'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {consentLead && (
        <Modal title="Record outreach permission" close={() => setConsentLead(null)}>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault()
              await recordConsent(consentLead.id, consentChannel, consentStatus, consentEvidence.trim())
              setConsentLead(null)
              toast('Consent record saved.')
            }}
          >
            <p className="text-sm text-muted">
              Contact: <strong className="text-ink">{consentLead.name || consentLead.business}</strong>.
              Only contacts with documented opt-in permission can enter sending queues.
            </p>
            <Label name="Channel">
              <select
                className={field}
                value={consentChannel}
                onChange={(e) => setConsentChannel(e.target.value as 'whatsapp' | 'email' | 'both')}
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="both">Both WhatsApp & Email</option>
              </select>
            </Label>
            <Label name="Permission status">
              <select
                className={field}
                value={consentStatus}
                onChange={(e) => setConsentStatus(e.target.value as 'granted' | 'denied' | 'opted_out')}
              >
                <option value="granted">Granted (opt-in verified)</option>
                <option value="denied">Denied</option>
                <option value="opted_out">Opted out / suppress</option>
              </select>
            </Label>
            <Label name="Consent evidence / timestamp source">
              <textarea
                className={field}
                required
                rows={3}
                placeholder="e.g., Signed onboarding form, inbound WhatsApp reply on 2026-12-30, website checkbox…"
                value={consentEvidence}
                onChange={(e) => setConsentEvidence(e.target.value)}
              />
            </Label>
            <button className={primary}>Save consent evidence</button>
          </form>
        </Modal>
      )}
    </>
  )
}
