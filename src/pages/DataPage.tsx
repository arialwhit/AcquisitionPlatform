import { useState } from 'react'
import { ArrowDownToLine, FileSpreadsheet, Upload } from 'lucide-react'
import { useStore } from '../lib/store'
import {
  blankLead,
  csvCell,
  download,
  leadFields,
  leadKeys,
  normalizePhone,
  parseCsv,
  validateLead,
  type Kind,
  type Lead,
  type LeadField,
} from '../workspace'
import { btn, card, Empty, field, Heading, Label, primary } from '../components/ui'
import { exportLeadsFile } from './CrmPage'

export function DataPage() {
  const { leads, batchImportLeads, recordExportJob, dataJobs, toast } = useStore()
  const [sheet, setSheet] = useState<string[][]>([])
  const [map, setMap] = useState<Partial<Record<LeadField, number>>>({})
  const [kind, setKind] = useState<Kind>('Mechanic')
  const [filename, setFilename] = useState('')
  const [fileFormat, setFileFormat] = useState('CSV')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [drag, setDrag] = useState(false)
  const [segment, setSegment] = useState('All contacts')
  const [format, setFormat] = useState('CSV')

  async function load(file?: File) {
    if (!file) return
    setError('')
    setSheet([])
    setLoading(true)
    setFilename(file.name)
    try {
      if (file.size > 8_000_000) throw new Error('Choose a file smaller than 8 MB.')
      let rows: string[][]
      if (/\.xlsx$/i.test(file.name)) {
        setFileFormat('XLSX')
        const { readSheet } = await import('read-excel-file/browser')
        rows = (await readSheet(file, 1)).map((r) => r.map((v) => String(v ?? '')))
      } else if (/\.json$/i.test(file.name)) {
        setFileFormat('JSON')
        const data = JSON.parse(await file.text())
        if (!Array.isArray(data) || !data.length || data.some((d) => !d || typeof d !== 'object' || Array.isArray(d))) {
          throw new Error('Use a JSON array of contact objects.')
        }
        const headers = Array.from(new Set(data.slice(0, 5001).flatMap((d) => Object.keys(d))))
        rows = [headers, ...data.slice(0, 5001).map((d) => headers.map((k) => String(d[k] ?? '')))]
      } else if (/\.csv$/i.test(file.name)) {
        setFileFormat('CSV')
        rows = parseCsv(await file.text())
      } else {
        throw new Error('Choose a CSV, XLSX or JSON file.')
      }
      if (rows.length < 2 || rows.length > 5001 || rows[0].length > 100) {
        throw new Error('Use a header and 1–5,000 contact rows with up to 100 columns.')
      }
      const aliases: Partial<Record<LeadField, string[]>> = {
        name: ['name', 'fullname', 'contactname'],
        phone: ['phonenumber', 'mobile', 'telephone'],
        business: ['business', 'workshop'],
        specialty: ['mechanictype', 'service'],
        city: ['location', 'address'],
      }
      const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
      setMap(
        Object.fromEntries(
          leadKeys.map((k) => [
            k,
            rows[0].findIndex((h) => [clean(k), clean(leadFields[k]), ...(aliases[k] ?? [])].includes(clean(h))),
          ]),
        ),
      )
      setSheet(rows)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file could not be read.')
    } finally {
      setLoading(false)
    }
  }

  const existingLeadsAsLead: Lead[] = leads.map((l) => ({
    id: l.id,
    name: l.name,
    business: l.business,
    phone: l.phone,
    email: l.email,
    city: l.city,
    specialty: l.specialty,
    kind: l.kind,
    status: l.status,
    notes: l.notes,
    tags: l.tags,
    owner: l.assignedTo,
    created: l.createdAt || '',
  }))

  const accepted: Lead[] = []
  const rejected: { row: number; issue: string }[] = []
  sheet.slice(1).forEach((r, i) => {
    const lead = { ...blankLead(kind), id: `preview-${i}` }
    leadKeys.forEach((k) => {
      lead[k] = r[map[k] ?? -1]?.trim() ?? ''
    })
    const issue = validateLead(lead, [...existingLeadsAsLead, ...accepted])
    if (issue) rejected.push({ row: i + 2, issue })
    else accepted.push({ ...lead, phone: normalizePhone(lead.phone) })
  })

  const filtered = leads.filter(
    (l) =>
      segment === 'All contacts' ||
      (segment === 'Mechanics'
        ? l.kind === 'Mechanic'
        : segment === 'Customers'
          ? l.kind === 'Customer'
          : segment === 'Verified mechanics'
            ? l.kind === 'Mechanic' && l.status === 'Verified'
            : l.status === segment),
  )

  return (
    <>
      <Heading
        title="Import & Export"
        description="Upload spreadsheets, map columns, deduplicate against your Firestore CRM, and export data anytime."
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className={`${card} p-5`}>
          <h2 className="text-lg font-extrabold">Import contacts to Firestore</h2>
          <p className="mb-4 mt-1 text-sm text-muted">
            CSV, XLSX (first sheet), or JSON · up to 8 MB. Imported records always start with unverified outreach permission.
          </p>
          <label
            className={`flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-rule p-4 text-center ${drag ? 'bg-soft' : 'bg-canvas'}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              if (!loading) void load(e.dataTransfer.files[0])
            }}
          >
            <Upload size={23} className="mb-2 text-muted" />
            <strong className="text-sm">{loading ? 'Reading file…' : filename || 'Drop a file here or browse'}</strong>
            <input
              type="file"
              aria-label="Choose spreadsheet"
              accept=".csv,.xlsx,.json"
              disabled={loading}
              className="mt-2 max-w-full text-sm text-muted file:mr-2 file:rounded file:border-0 file:bg-soft file:px-2 file:py-2"
              onChange={(e) => {
                void load(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          {error && (
            <p role="alert" className="mt-3 text-sm font-bold text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
          {sheet.length > 0 && (
            <div className="mt-5 space-y-4">
              <Label name="Destination pipeline">
                <select className={field} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                  <option>Mechanic</option>
                  <option>Customer</option>
                </select>
              </Label>
              <h3 className="font-extrabold">Column mapping</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {leadKeys.map((k) => (
                  <Label key={k} name={leadFields[k]}>
                    <select
                      className={field}
                      value={map[k] ?? -1}
                      onChange={(e) => setMap({ ...map, [k]: Number(e.target.value) })}
                    >
                      <option value={-1}>Do not import</option>
                      {sheet[0].map((h, i) => (
                        <option value={i} key={i}>
                          {h || `Column ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </Label>
                ))}
              </div>
              <p className="text-sm font-bold">
                {accepted.length} ready · {rejected.length} rejected
              </p>
              {accepted.slice(0, 5).map((a) => (
                <div key={a.id} className="flex flex-wrap justify-between gap-1 border-t border-rule pt-2 text-sm">
                  <strong>{a.name || a.business}</strong>
                  <span className="text-muted">{a.phone || a.email}</span>
                </div>
              ))}
              {rejected.slice(0, 5).map((r) => (
                <p className="text-sm text-muted" key={r.row}>
                  Row {r.row}: {r.issue}
                </p>
              ))}
              <div className="flex flex-wrap gap-2">
                <button
                  className={primary}
                  disabled={!accepted.length || importing}
                  onClick={async () => {
                    setImporting(true)
                    try {
                      await batchImportLeads(
                        accepted.map((a) => ({
                          kind,
                          name: a.name,
                          business: a.business,
                          phone: a.phone,
                          email: a.email,
                          city: a.city,
                          specialty: a.specialty,
                          notes: a.notes,
                          tags: a.tags,
                          assignedTo: a.owner,
                          status: 'New',
                        })),
                        filename,
                        fileFormat,
                        rejected.length,
                      )
                      setSheet([])
                      setFilename('')
                    } finally {
                      setImporting(false)
                    }
                  }}
                >
                  {importing ? 'Importing…' : `Import ${accepted.length} valid rows`}
                </button>
                {rejected.length > 0 && (
                  <button
                    className={btn}
                    onClick={() =>
                      download(
                        'rejected-rows.csv',
                        ['Row,Issue', ...rejected.map((r) => `${r.row},${csvCell(r.issue)}`)].join('\r\n'),
                        'text/csv',
                      )
                    }
                  >
                    Download rejected rows
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        <div className="space-y-4">
          <section className={`${card} space-y-3 p-5`}>
            <h2 className="text-lg font-extrabold">Export contacts</h2>
            <Label name="Segment">
              <select className={field} value={segment} onChange={(e) => setSegment(e.target.value)}>
                {['All contacts', 'Mechanics', 'Customers', 'Qualified', 'Interested', 'Verified mechanics'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Label>
            <Label name="File format">
              <select className={field} value={format} onChange={(e) => setFormat(e.target.value)}>
                {['CSV', 'Excel', 'JSON'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Label>
            <button
              className={btn}
              disabled={!filtered.length}
              onClick={async () => {
                try {
                  await exportLeadsFile(filtered, format)
                  await recordExportJob(format, filtered.length)
                  toast(`Exported ${filtered.length} records.`)
                } catch {
                  toast('Export failed. Please try again.')
                }
              }}
            >
              <ArrowDownToLine size={17} /> Download {filtered.length} records
            </button>
          </section>

          <section className={`${card} p-5`}>
            <h2 className="text-lg font-extrabold">Import & export history</h2>
            {dataJobs.length ? (
              <div className="mt-3 divide-y divide-rule">
                {dataJobs.slice(0, 10).map((job) => (
                  <div key={job.id} className="py-2.5 text-sm">
                    <strong className="capitalize">
                      {job.kind} · {job.format}
                    </strong>
                    <p className="text-muted">
                      {job.acceptedCount} records
                      {job.rejectedCount > 0 ? ` · ${job.rejectedCount} rejected` : ''}
                      {job.filename ? ` · ${job.filename}` : ''}
                    </p>
                    <span className="text-xs text-muted">
                      {job.createdAt ? new Date(job.createdAt).toLocaleString() : ''}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                icon={FileSpreadsheet}
                title="No jobs recorded yet"
                text="Validated imports and exports persist here in Firestore."
              />
            )}
          </section>
        </div>
      </div>
    </>
  )
}
