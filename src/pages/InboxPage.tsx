import { useEffect, useState, type FormEvent } from 'react'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { Bot, Inbox, Plus, Send, UserCheck } from 'lucide-react'
import { useStore } from '../lib/store'
import { useAuth } from '../lib/auth'
import { db, handleFirestoreError, OperationType } from '../lib/firebase'
import { apiFetch } from '../lib/api'
import { tsToIso, type FirestoreMessage } from '../lib/data'
import { btn, card, Empty, field, Heading, Label, Modal, pill, primary, Status } from '../components/ui'
import type { Kind } from '../workspace'

export function InboxPage() {
  const { leads, conversations, createConversation, updateConversation, addMessage, toast } = useStore()
  const { user } = useAuth()
  const filters = [
    'All conversations',
    'WhatsApp',
    'Gmail',
    'Mechanics',
    'Customers',
    'AI active',
    'Needs attention',
  ]
  const [filter, setFilter] = useState(filters[0])
  const [activeId, setActiveId] = useState<string>('')
  const [messages, setMessages] = useState<FirestoreMessage[]>([])
  const [draft, setDraft] = useState('')
  const [isNote, setIsNote] = useState(false)
  const [sending, setSending] = useState(false)
  const [newModal, setNewModal] = useState(false)
  const [newLeadId, setNewLeadId] = useState('')
  const [newName, setNewName] = useState('')
  const [newHandle, setNewHandle] = useState('')
  const [newPipe, setNewPipe] = useState<Kind>('Mechanic')
  const [newChannel, setNewChannel] = useState<'WhatsApp' | 'Gmail'>('WhatsApp')
  const [sendError, setSendError] = useState('')

  const visible = conversations.filter((c) => {
    if (filter === 'WhatsApp') return c.channel === 'WhatsApp'
    if (filter === 'Gmail') return c.channel === 'Gmail'
    if (filter === 'Mechanics') return c.pipeline === 'Mechanic'
    if (filter === 'Customers') return c.pipeline === 'Customer'
    if (filter === 'AI active') return c.handlingMode === 'ai'
    if (filter === 'Needs attention') return c.status === 'needs_attention'
    return true
  })

  const active = conversations.find((c) => c.id === activeId) ?? null
  const linkedLead = active?.leadId ? leads.find((l) => l.id === active.leadId) : undefined

  useEffect(() => {
    if (!activeId) {
      setMessages([])
      return
    }
    const q = query(
      collection(db, 'conversations', activeId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100),
    )
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(
          snap.docs.map((d) => {
            const data = d.data()
            return {
              ...(data as Omit<FirestoreMessage, 'id'>),
              id: d.id,
              createdAt: tsToIso(data.createdAt),
            }
          }),
        )
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${activeId}/messages`),
    )
    return unsub
  }, [activeId])

  async function handleSend(e: FormEvent) {
    e.preventDefault()
    if (!active || !draft.trim()) return
    setSendError('')
    setSending(true)
    const content = draft.trim()
    try {
      if (isNote) {
        await addMessage(active.id, {
          direction: 'note',
          sender: user?.displayName || user?.email || 'Admin',
          content,
          deliveryStatus: 'note',
        })
        setDraft('')
        return
      }
      if (active.channel === 'WhatsApp') {
        const consented = linkedLead?.permissionStatus === 'granted'
        if (!consented) {
          await addMessage(active.id, {
            direction: 'outbound',
            sender: user?.displayName || 'Admin',
            content,
            deliveryStatus: 'draft',
            failureReason: 'Contact opt-in consent is not verified.',
          })
          setSendError(
            'Saved as draft — Meta WhatsApp dispatch requires verified opt-in consent on the linked CRM record.',
          )
          setDraft('')
          return
        }
        try {
          const res = await apiFetch<{ providerMessageId: string }>('/api/messages/whatsapp/send', {
            method: 'POST',
            body: JSON.stringify({
              to: active.contactHandle,
              text: content,
              consentConfirmed: true,
            }),
          })
          await addMessage(active.id, {
            direction: 'outbound',
            sender: user?.displayName || 'Admin',
            content,
            deliveryStatus: 'sent',
            providerMessageId: res.providerMessageId,
          })
          setDraft('')
          toast('Message accepted by Meta WhatsApp Cloud API.')
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'WhatsApp send failed.'
          await addMessage(active.id, {
            direction: 'outbound',
            sender: user?.displayName || 'Admin',
            content,
            deliveryStatus: 'failed',
            failureReason: msg,
          })
          setSendError(msg)
          setDraft('')
        }
      } else {
        await addMessage(active.id, {
          direction: 'outbound',
          sender: user?.displayName || 'Admin',
          content,
          deliveryStatus: 'draft',
          failureReason: 'Gmail OAuth send adapter requires server credentials.',
        })
        setSendError('Saved as draft. Connect Gmail OAuth server credentials to dispatch live emails.')
        setDraft('')
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <Heading
        title="Unified Inbox"
        description="Real-time Firestore conversation threads with human takeover, internal notes, and consent-gated WhatsApp dispatch."
        action={
          <button className={primary} onClick={() => setNewModal(true)}>
            <Plus size={17} /> New thread
          </button>
        }
      />

      <div className={`${card} grid min-h-[540px] overflow-hidden md:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_260px]`}>
        <nav aria-label="Inbox filters" className="border-b border-rule p-3 md:border-b-0 md:border-r">
          <div className="mb-3 flex flex-wrap gap-1 md:flex-col">
            {filters.map((f) => (
              <button
                key={f}
                aria-pressed={f === filter}
                className={`min-h-10 rounded-lg px-3 text-left text-xs font-bold ${f === filter ? 'bg-soft text-ink' : 'text-muted hover:bg-canvas'}`}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="divide-y divide-rule border-t border-rule pt-2">
            {visible.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setActiveId(c.id)
                  setSendError('')
                }}
                className={`w-full rounded-lg px-2 py-2.5 text-left text-xs transition ${c.id === activeId ? 'bg-soft' : 'hover:bg-canvas'}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <strong className="truncate text-sm">{c.contactName}</strong>
                  <span className="text-[11px] text-muted">{c.channel}</span>
                </div>
                <p className="mt-0.5 truncate text-muted">{c.lastMessage || 'No messages yet'}</p>
              </button>
            ))}
            {!visible.length && <p className="p-2 text-xs text-muted">No threads in this filter.</p>}
          </div>
        </nav>

        <div className="flex min-w-0 flex-col">
          {active ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
                <div>
                  <h2 className="font-extrabold">{active.contactName}</h2>
                  <p className="text-xs text-muted">
                    {active.channel} · {active.pipeline} · {active.contactHandle || 'No handle'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className={btn}
                    onClick={() =>
                      void updateConversation(active.id, {
                        handlingMode: active.handlingMode === 'ai' ? 'human' : 'ai',
                      })
                    }
                  >
                    {active.handlingMode === 'ai' ? (
                      <>
                        <UserCheck size={15} /> Take over
                      </>
                    ) : (
                      <>
                        <Bot size={15} /> Return to AI
                      </>
                    )}
                  </button>
                  <button
                    className={btn}
                    onClick={() =>
                      void updateConversation(active.id, {
                        status: active.status === 'resolved' ? 'open' : 'resolved',
                      })
                    }
                  >
                    {active.status === 'resolved' ? 'Reopen' : 'Resolve'}
                  </button>
                </div>
              </div>

              <div className="grow space-y-3 overflow-y-auto bg-canvas/40 p-4">
                {messages.length ? (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[80%] rounded-xl border px-3.5 py-2.5 text-sm ${
                        m.direction === 'note'
                          ? 'mx-auto border-orange/40 bg-[#fff5ea] text-navy dark:bg-[#2a231d] dark:text-[#ffd4a6]'
                          : m.direction === 'outbound'
                            ? 'ml-auto border-navy bg-navy text-white'
                            : 'border-rule bg-surface text-ink'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-3 text-[11px] opacity-80">
                        <span className="font-bold">{m.sender}</span>
                        <span>{m.deliveryStatus}</span>
                      </div>
                      <p className="whitespace-pre-wrap">{m.content}</p>
                      {m.failureReason && (
                        <p className="mt-1 text-xs text-orange">{m.failureReason}</p>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="py-10 text-center text-sm text-muted">
                    No messages yet. Add an internal note or consent-verified reply below.
                  </p>
                )}
              </div>

              {sendError && (
                <p role="alert" className="border-t border-rule bg-[#fff5ea] px-4 py-2 text-xs font-semibold text-navy dark:bg-[#2a231d] dark:text-[#ffd4a6]">
                  {sendError}
                </p>
              )}

              <form onSubmit={(e) => void handleSend(e)} className="border-t border-rule p-3">
                <div className="mb-2 flex items-center gap-3 text-xs font-bold">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={isNote} onChange={(e) => setIsNote(e.target.checked)} />
                    Internal note (not sent externally)
                  </label>
                </div>
                <div className="flex gap-2">
                  <input
                    className={field}
                    placeholder={isNote ? 'Write internal team note…' : 'Type reply…'}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  <button className={primary} disabled={!draft.trim() || sending}>
                    <Send size={16} />
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="grid grow place-items-center">
              <Empty
                icon={Inbox}
                title="Select or create a conversation"
                text="Threads sync live from Firestore. Create a thread linked to a CRM prospect to begin."
              >
                <button className={btn} onClick={() => setNewModal(true)}>
                  New conversation
                </button>
              </Empty>
            </div>
          )}
        </div>

        <aside className="border-t border-rule p-4 md:col-span-2 xl:col-span-1 xl:border-l xl:border-t-0">
          <h2 className="font-extrabold">Lead profile</h2>
          {active ? (
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between border-t border-rule pt-2">
                <span className="text-muted">Mode</span>
                <Status tone={active.handlingMode === 'human' ? 'ok' : 'warn'}>
                  {active.handlingMode === 'ai' ? 'AI active' : 'Human control'}
                </Status>
              </div>
              <div className="flex justify-between border-t border-rule pt-2">
                <span className="text-muted">Status</span>
                <span className={pill}>{active.status.replace('_', ' ')}</span>
              </div>
              <div className="flex justify-between border-t border-rule pt-2">
                <span className="text-muted">CRM Stage</span>
                <span>{linkedLead?.status ?? 'Unlinked'}</span>
              </div>
              <div className="flex justify-between border-t border-rule pt-2">
                <span className="text-muted">Consent</span>
                <span className="font-bold">{linkedLead?.permissionStatus ?? 'unknown'}</span>
              </div>
              <div className="flex justify-between border-t border-rule pt-2">
                <span className="text-muted">City</span>
                <span>{linkedLead?.city || '—'}</span>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">No conversation selected.</p>
          )}
        </aside>
      </div>

      {newModal && (
        <Modal title="Open conversation thread" close={() => setNewModal(false)}>
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault()
              const id = await createConversation({
                leadId: newLeadId || undefined,
                contactName: newName.trim(),
                contactHandle: newHandle.trim(),
                pipeline: newPipe,
                channel: newChannel,
              })
              setNewModal(false)
              setActiveId(id)
              setNewLeadId('')
              setNewName('')
              setNewHandle('')
            }}
          >
            <Label name="Link existing CRM prospect (optional)">
              <select
                className={field}
                value={newLeadId}
                onChange={(e) => {
                  const id = e.target.value
                  setNewLeadId(id)
                  const lead = leads.find((l) => l.id === id)
                  if (lead) {
                    setNewName(lead.name || lead.business)
                    setNewHandle(newChannel === 'WhatsApp' ? lead.phone : lead.email)
                    setNewPipe(lead.kind)
                  }
                }}
              >
                <option value="">None (manual)</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name || l.business} ({l.kind})
                  </option>
                ))}
              </select>
            </Label>
            <Label name="Contact name">
              <input className={field} required value={newName} onChange={(e) => setNewName(e.target.value)} />
            </Label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Label name="Channel">
                <select
                  className={field}
                  value={newChannel}
                  onChange={(e) => setNewChannel(e.target.value as 'WhatsApp' | 'Gmail')}
                >
                  <option>WhatsApp</option>
                  <option>Gmail</option>
                </select>
              </Label>
              <Label name="Pipeline">
                <select className={field} value={newPipe} onChange={(e) => setNewPipe(e.target.value as Kind)}>
                  <option>Mechanic</option>
                  <option>Customer</option>
                </select>
              </Label>
            </div>
            <Label name={newChannel === 'WhatsApp' ? 'E.164 Phone (+234...)' : 'Email address'}>
              <input className={field} value={newHandle} onChange={(e) => setNewHandle(e.target.value)} />
            </Label>
            <button className={primary}>Create thread</button>
          </form>
        </Modal>
      )}
    </>
  )
}
