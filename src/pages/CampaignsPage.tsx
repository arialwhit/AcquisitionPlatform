import { useState } from 'react'
import { ArrowLeft, ArrowRight, Megaphone, Plus } from 'lucide-react'
import { useStore } from '../lib/store'
import { useAuth } from '../lib/auth'
import { agents, type Kind } from '../workspace'
import type { FirestoreCampaign } from '../lib/data'
import { btn, card, Empty, field, Heading, Label, Modal, pill, primary, Status } from '../components/ui'

type Draft = Partial<FirestoreCampaign> & {
  name: string
  audience: Kind
  channel: 'WhatsApp' | 'Gmail' | 'WhatsApp and Gmail'
}

const emptyDraft = (): Draft => ({
  name: '',
  objective: 'Mechanic onboarding',
  audience: 'Mechanic',
  location: 'Abuja',
  source: '',
  segment: 'All contacts',
  channel: 'WhatsApp',
  message: '',
  attachment: '',
  followup: '',
  start: '',
  limit: '20',
  schedule: '',
  agent: 'Unassigned',
  status: 'Draft',
})

export function CampaignsPage() {
  const { campaigns, leads, saveCampaign, requestCampaignApproval } = useStore()
  const { isAdmin } = useAuth()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [preview, setPreview] = useState(false)
  const [saving, setSaving] = useState(false)

  const matched = draft
    ? leads.filter(
        (l) =>
          l.kind === draft.audience &&
          (!draft.location || l.city.toLowerCase().includes(draft.location.toLowerCase())) &&
          (draft.segment === 'All contacts' || l.status === draft.segment),
      )
    : []
  const eligible = matched.filter((l) => l.permissionStatus === 'granted')
  const unverified = matched.length - eligible.length

  return (
    <>
      <Heading
        title="Campaigns"
        description="Build outreach campaigns backed by Firestore, check real opt-in consent eligibility, and submit for administrator approval."
        action={
          <button
            className={primary}
            onClick={() => {
              setDraft(emptyDraft())
              setPreview(false)
            }}
          >
            <Plus size={18} /> New campaign
          </button>
        }
      />

      <section className={card}>
        <div className="border-b border-rule px-5 py-4">
          <h2 className="text-lg font-extrabold">Workspace campaigns</h2>
        </div>
        {campaigns.length ? (
          campaigns.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 border-b border-rule p-4">
              <Megaphone size={20} className="text-muted" />
              <div className="min-w-0 flex-1">
                <strong>{c.name}</strong>
                <p className="text-sm text-muted">
                  {c.objective} · {c.channel} · {c.audience} · {c.location}
                </p>
              </div>
              <Status tone={c.status === 'Approved' || c.status === 'Running' ? 'ok' : 'warn'}>
                {c.status}
              </Status>
              {c.status === 'Draft' && (
                <button className={btn} onClick={() => void requestCampaignApproval(c)}>
                  Request approval
                </button>
              )}
              <button
                className={btn}
                onClick={() => {
                  setDraft(c)
                  setPreview(false)
                }}
              >
                Edit
              </button>
            </div>
          ))
        ) : (
          <Empty
            icon={Megaphone}
            title="No campaigns yet"
            text="Create a campaign draft to evaluate audience consent eligibility before requesting approval."
          >
            <button
              className={btn}
              onClick={() => {
                setDraft(emptyDraft())
                setPreview(false)
              }}
            >
              Create draft
            </button>
          </Empty>
        )}
      </section>

      {draft && (
        <Modal
          title={preview ? 'Campaign eligibility preview' : 'Campaign draft'}
          wide
          close={() => setDraft(null)}
        >
          {preview ? (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  ['Matched CRM contacts', matched.length],
                  ['Missing opt-in consent', unverified],
                  ['Eligible (consent verified)', eligible.length],
                ].map(([label, num]) => (
                  <div key={String(label)} className="rounded-lg bg-soft p-3 text-sm">
                    <strong className="block text-xl">{num}</strong>
                    {label}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-muted">
                <span className={pill}>{draft.channel}</span>
                <span className={pill}>Limit: {draft.limit}/day</span>
                {draft.start && <span className={pill}>Start: {draft.start}</span>}
              </div>
              <div className="whitespace-pre-wrap rounded-lg border border-rule p-4 text-sm">
                {draft.message}
              </div>
              <div className="flex flex-wrap gap-2">
                <button className={btn} onClick={() => setPreview(false)}>
                  <ArrowLeft size={16} /> Edit
                </button>
                <button
                  className={primary}
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true)
                    try {
                      await saveCampaign(draft)
                      setDraft(null)
                    } finally {
                      setSaving(false)
                    }
                  }}
                >
                  {saving ? 'Saving…' : 'Save campaign to Firestore'}
                </button>
                {!isAdmin && (
                  <span className="self-center text-xs text-muted">
                    Admin approval required after saving.
                  </span>
                )}
              </div>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                setPreview(true)
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Label name="Campaign name">
                  <input
                    required
                    className={field}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </Label>
                <Label name="Objective">
                  <select
                    className={field}
                    value={draft.objective}
                    onChange={(e) => setDraft({ ...draft, objective: e.target.value })}
                  >
                    {[
                      'Mechanic onboarding',
                      'Provider recruitment',
                      'Customer acquisition',
                      'Fleet partnership',
                      'Business enquiry',
                    ].map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </Label>
                <Label name="Target audience">
                  <select
                    className={field}
                    value={draft.audience}
                    onChange={(e) => setDraft({ ...draft, audience: e.target.value as Kind })}
                  >
                    <option>Mechanic</option>
                    <option>Customer</option>
                  </select>
                </Label>
                <Label name="Location">
                  <input
                    className={field}
                    value={draft.location ?? ''}
                    onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                  />
                </Label>
                <Label name="Channel">
                  <select
                    className={field}
                    value={draft.channel}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        channel: e.target.value as 'WhatsApp' | 'Gmail' | 'WhatsApp and Gmail',
                      })
                    }
                  >
                    <option>WhatsApp</option>
                    <option>Gmail</option>
                    <option>WhatsApp and Gmail</option>
                  </select>
                </Label>
                <Label name="Daily sending limit">
                  <input
                    type="number"
                    min={1}
                    required
                    className={field}
                    value={draft.limit ?? '20'}
                    onChange={(e) => setDraft({ ...draft, limit: e.target.value })}
                  />
                </Label>
                <Label name="Start date">
                  <input
                    type="date"
                    className={field}
                    value={draft.start ?? ''}
                    onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                  />
                </Label>
                <Label name="Assigned AI agent">
                  <select
                    className={field}
                    value={draft.agent ?? 'Unassigned'}
                    onChange={(e) => setDraft({ ...draft, agent: e.target.value })}
                  >
                    <option>Unassigned</option>
                    {agents.map(([name]) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </Label>
              </div>
              <Label name="Campaign message">
                <textarea
                  required
                  className={`${field} min-h-24`}
                  value={draft.message ?? ''}
                  onChange={(e) => setDraft({ ...draft, message: e.target.value })}
                />
              </Label>
              <Label name="Follow-up sequence">
                <textarea
                  className={field}
                  value={draft.followup ?? ''}
                  onChange={(e) => setDraft({ ...draft, followup: e.target.value })}
                />
              </Label>
              <button className={primary}>
                Preview audience & consent <ArrowRight size={17} />
              </button>
            </form>
          )}
        </Modal>
      )}
    </>
  )
}
