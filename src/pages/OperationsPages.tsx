import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  Check,
  Database,
  GitBranch,
  Globe2,
  Inbox,
  Loader2,
  LogOut,
  MapPin,
  Moon,
  Plug,
  Plus,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react'
import type { Edge, Node } from '@xyflow/react'
import { useStore } from '../lib/store'
import { useAuth } from '../lib/auth'
import { apiFetch } from '../lib/api'
import { firebaseProjectId } from '../lib/firebase'
import { agents } from '../workspace'
import {
  buildTemplateGraph,
  WORKFLOW_TEMPLATES,
  WorkflowCanvasEditor,
} from '../components/WorkflowCanvas'
import { btn, buttonIcon, card, Empty, field, fmt, Heading, Label, Modal, pill, primary, Status } from '../components/ui'

export function WorkflowsPage() {
  const { workflows, saveWorkflow, deleteWorkflow } = useStore()
  const [editing, setEditing] = useState<{
    id?: string
    name: string
    nodes: Node[]
    edges: Edge[]
  } | null>(null)

  return (
    <>
      <Heading
        title="Automation Workflows"
        description="Build interactive React Flow automation graphs saved directly to Firestore."
        action={
          <button
            className={primary}
            onClick={() => {
              const g = buildTemplateGraph(['Start trigger'])
              setEditing({ name: 'Untitled workflow', ...g })
            }}
          >
            <Plus size={18} /> New workflow
          </button>
        }
      />

      {!editing ? (
        <>
          <h2 className="mb-3 text-lg font-extrabold">Workflow templates</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Object.entries(WORKFLOW_TEMPLATES).map(([name, titles]) => (
              <button
                key={name}
                className={`${card} flex min-h-24 items-center gap-3 p-4 text-left hover:bg-soft`}
                onClick={() => setEditing({ name, ...buildTemplateGraph(titles) })}
              >
                <span className="grid size-10 place-items-center rounded-xl bg-soft text-muted">
                  <GitBranch size={19} />
                </span>
                <span className="flex-1 text-sm font-bold">
                  {name}
                  <span className="mt-1 block font-medium text-muted">
                    {titles.length} nodes · Use template
                  </span>
                </span>
                <ArrowUpRight size={17} />
              </button>
            ))}
          </div>

          <section className={`${card} mt-5 p-5`}>
            <h2 className="text-lg font-extrabold">Saved workflows in Firestore</h2>
            {workflows.length ? (
              <div className="mt-3 divide-y divide-rule">
                {workflows.map((w) => (
                  <div key={w.id} className="flex flex-wrap items-center gap-3 py-3">
                    <strong className="grow text-sm">{w.name}</strong>
                    <span className={pill}>{w.nodeCount} nodes</span>
                    <Status tone={w.status === 'active' ? 'ok' : 'warn'}>{w.status}</Status>
                    <button
                      className={btn}
                      onClick={() => {
                        let nodes: Node[] = []
                        let edges: Edge[] = []
                        try {
                          nodes = JSON.parse(w.nodesJson || '[]')
                          edges = JSON.parse(w.edgesJson || '[]')
                        } catch {
                          nodes = buildTemplateGraph(['Start trigger']).nodes
                        }
                        setEditing({ id: w.id, name: w.name, nodes, edges })
                      }}
                    >
                      Open editor
                    </button>
                    <button
                      className={buttonIcon}
                      aria-label={`Delete ${w.name}`}
                      onClick={() => void deleteWorkflow(w.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                icon={GitBranch}
                title="No saved workflows"
                text="Start from a template or build a custom graph above."
              />
            )}
          </section>
        </>
      ) : (
        <WorkflowCanvasEditor
          initialName={editing.name}
          initialNodes={editing.nodes}
          initialEdges={editing.edges}
          onClose={() => setEditing(null)}
          onSave={async (name, nodes, edges) => {
            await saveWorkflow({
              id: editing.id,
              name,
              nodesJson: JSON.stringify(nodes),
              edgesJson: JSON.stringify(edges),
              nodeCount: nodes.length,
            })
            setEditing(null)
          }}
        />
      )}
    </>
  )
}

export function AgentsPage() {
  const { agentConfigs, docs, saveAgentConfig, recordAgentRun, recordApiUsage } = useStore()
  const [editor, setEditor] = useState<{
    name: string
    desc: string
    instructions: string
    model: string
    enabled: boolean
  } | null>(null)
  const [testPrompt, setTestPrompt] = useState('')
  const [testReply, setTestReply] = useState('')
  const [running, setRunning] = useState(false)

  return (
    <>
      <Heading
        title="AI Agents"
        description="Configure specialized Gemini agents grounded with your Knowledge Base documents."
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {agents.map(([name, desc]) => {
          const cfg = agentConfigs[name]
          return (
            <section key={name} className={`${card} flex flex-col p-4`}>
              <div className="mb-3 flex items-center justify-between">
                <span className="grid size-9 place-items-center rounded-lg bg-soft text-muted">
                  <Bot size={18} />
                </span>
                <Status tone={cfg?.enabled ? 'ok' : 'warn'}>
                  {cfg?.enabled ? 'Configured' : 'Draft'}
                </Status>
              </div>
              <h2 className="font-extrabold">{name}</h2>
              <p className="mb-3 mt-1 grow text-sm text-muted">{desc}</p>
              <button
                className={`${btn} self-start`}
                onClick={() => {
                  setTestPrompt('')
                  setTestReply('')
                  setEditor({
                    name,
                    desc,
                    instructions: cfg?.instructions ?? '',
                    model: cfg?.model ?? 'gemini-helium',
                    enabled: cfg?.enabled ?? true,
                  })
                }}
              >
                Configure & test
              </button>
            </section>
          )
        })}
      </div>

      {editor && (
        <Modal wide title={editor.name} close={() => setEditor(null)}>
          <div className="space-y-4">
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault()
                await saveAgentConfig({
                  name: editor.name,
                  description: editor.desc,
                  instructions: editor.instructions,
                  model: editor.model,
                  toolsDescription: editor.desc,
                  enabled: editor.enabled,
                })
                setEditor(null)
              }}
            >
              <Label name="System instructions">
                <textarea
                  rows={4}
                  className={field}
                  value={editor.instructions}
                  onChange={(e) => setEditor({ ...editor, instructions: e.target.value })}
                  placeholder="Specify tone, rules, and escalation requirements…"
                />
              </Label>
              <div className="grid gap-3 sm:grid-cols-2">
                <Label name="Model">
                  <select
                    className={field}
                    value={editor.model}
                    onChange={(e) => setEditor({ ...editor, model: e.target.value })}
                  >
                    <option value="gemini-helium">gemini-helium (fast default)</option>
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                  </select>
                </Label>
                <label className="mt-7 flex items-center gap-2 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={editor.enabled}
                    onChange={(e) => setEditor({ ...editor, enabled: e.target.checked })}
                  />
                  Agent enabled
                </label>
              </div>
              <button className={primary}>Save instructions to Firestore</button>
            </form>

            <div className="border-t border-rule pt-4">
              <h3 className="text-sm font-extrabold">Run grounded test against Knowledge Base ({docs.length} docs)</h3>
              <div className="mt-2 flex gap-2">
                <input
                  className={field}
                  placeholder="Ask a test question for this agent…"
                  value={testPrompt}
                  onChange={(e) => setTestPrompt(e.target.value)}
                />
                <button
                  className={btn}
                  disabled={!testPrompt.trim() || running}
                  onClick={async () => {
                    setRunning(true)
                    setTestReply('')
                    try {
                      const res = await apiFetch<{
                        reply: string
                        model: string
                        estimatedUsage: { requests: number; inputTokens: number; outputTokens: number }
                      }>('/api/ai/agent', {
                        method: 'POST',
                        body: JSON.stringify({
                          agentName: editor.name,
                          instructions: editor.instructions,
                          prompt: testPrompt.trim(),
                          knowledgeSnippets: docs.slice(0, 5).map((d) => ({
                            title: d.title,
                            topic: d.topic,
                            content: d.content.slice(0, 2000),
                          })),
                        }),
                      })
                      setTestReply(res.reply)
                      await recordAgentRun({
                        agentName: editor.name,
                        prompt: testPrompt.trim(),
                        response: res.reply,
                        toolsUsed: 'knowledge_base',
                        model: res.model,
                        status: 'completed',
                      })
                      await recordApiUsage({
                        provider: 'gemini',
                        model: res.model,
                        requests: res.estimatedUsage.requests,
                        inputTokens: res.estimatedUsage.inputTokens,
                        outputTokens: res.estimatedUsage.outputTokens,
                        failed: false,
                        estimated: true,
                      })
                    } catch (err) {
                      setTestReply(err instanceof Error ? err.message : 'Agent test failed.')
                    } finally {
                      setRunning(false)
                    }
                  }}
                >
                  {running ? <Loader2 size={15} className="animate-spin" /> : 'Test'}
                </button>
              </div>
              {testReply && (
                <p className="mt-3 whitespace-pre-wrap rounded-lg border border-rule bg-canvas p-3 text-sm">
                  {testReply}
                </p>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

const DOC_TOPICS = [
  'Company introduction',
  'Mechanic registration',
  'Customer registration',
  'Verification process',
  'Commission policy',
  'Token policy',
  'Service requests',
  'Payment policies',
  'Support contacts',
  'Frequently asked questions',
]

export function KnowledgePage() {
  const { docs, saveKnowledgeDoc, deleteKnowledgeDoc } = useStore()
  const [title, setTitle] = useState('')
  const [topic, setTopic] = useState(DOC_TOPICS[0])
  const [content, setContent] = useState('')
  const [saving, setSaving] = useState(false)

  return (
    <>
      <Heading
        title="Knowledge Base"
        description="Save approved AutoTech ResQ documentation to Firestore so AI agents answer strictly from verified facts."
      />
      <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
        <form
          className={`${card} h-fit space-y-3 p-5`}
          onSubmit={async (e) => {
            e.preventDefault()
            setSaving(true)
            try {
              await saveKnowledgeDoc({
                title: title.trim(),
                topic,
                content: content.trim(),
                sourceName: 'Manual entry',
                size: content.length,
              })
              setTitle('')
              setContent('')
            } finally {
              setSaving(false)
            }
          }}
        >
          <h2 className="font-extrabold">Add approved knowledge article</h2>
          <Label name="Title">
            <input className={field} required value={title} onChange={(e) => setTitle(e.target.value)} />
          </Label>
          <Label name="Topic">
            <select className={field} value={topic} onChange={(e) => setTopic(e.target.value)}>
              {DOC_TOPICS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Label>
          <Label name="Upload text / markdown file (optional)">
            <input
              className={field}
              type="file"
              accept=".txt,.md,.json"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (!f) return
                const text = (await f.text()).slice(0, 19000)
                setContent(text)
                if (!title) setTitle(f.name)
              }}
            />
          </Label>
          <Label name="Approved content">
            <textarea
              className={`${field} min-h-36`}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </Label>
          <button className={`${primary} w-full`} disabled={saving}>
            {saving ? 'Saving…' : 'Save to Knowledge Base'}
          </button>
        </form>

        <section className={`${card} p-5`}>
          <h2 className="font-extrabold">Stored documents ({docs.length})</h2>
          {docs.length ? (
            <div className="mt-3 divide-y divide-rule">
              {docs.map((d) => (
                <div key={d.id} className="flex items-start gap-3 py-3 text-sm">
                  <BookOpen size={18} className="mt-0.5 shrink-0 text-orange" />
                  <div className="min-w-0 flex-1">
                    <strong>{d.title}</strong>
                    <p className="text-xs text-muted">
                      {d.topic} · {fmt(d.content.length)} chars
                    </p>
                    <p className="mt-1 line-clamp-2 text-muted">{d.content}</p>
                  </div>
                  <button
                    className={buttonIcon}
                    aria-label={`Remove ${d.title}`}
                    onClick={() => void deleteKnowledgeDoc(d.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              icon={BookOpen}
              title="No knowledge documents yet"
              text="Add verified policies, FAQs, and onboarding guides so AI agents stay accurate."
            />
          )}
        </section>
      </div>
    </>
  )
}

interface IntegrationItem {
  provider: string
  configured: boolean
  missingVars: string[]
  mode: string
}

export function IntegrationsPage() {
  const { toast } = useStore()
  const [items, setItems] = useState<IntegrationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [testing, setTesting] = useState('')
  const [active, setActive] = useState<IntegrationItem | null>(null)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)

  const icons = [Inbox, Inbox, Sparkles, MapPin, Globe2, Database, GitBranch, Plug]

  useEffect(() => {
    apiFetch<{ integrations: IntegrationItem[] }>('/api/integrations/status')
      .then((res) => setItems(res.integrations))
      .catch((err) => toast(err instanceof Error ? err.message : 'Could not load integration status.'))
      .finally(() => setLoading(false))
  }, [toast])

  return (
    <>
      <Heading
        title="Integrations"
        description="Live server-side configuration status. Secret keys remain strictly in server environment variables."
      />
      {loading ? (
        <div className="flex items-center gap-2 p-6 text-sm text-muted">
          <Loader2 size={16} className="animate-spin" /> Checking backend provider status…
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item, i) => {
            const Icon = icons[i % icons.length]
            return (
              <section key={item.provider} className={`${card} p-4`}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="grid size-10 place-items-center rounded-lg bg-soft text-muted">
                    <Icon size={19} />
                  </span>
                  <Status tone={item.configured ? 'ok' : 'warn'}>
                    {item.configured ? 'Configured' : 'Needs env vars'}
                  </Status>
                </div>
                <h2 className="font-extrabold">{item.provider}</h2>
                <p className="mt-1 text-sm text-muted">{item.mode}</p>
                <div className="mt-4 flex gap-2">
                  <button
                    className={btn}
                    onClick={() => {
                      setActive(item)
                      setTestResult(null)
                    }}
                  >
                    Details & test <ArrowRight size={15} />
                  </button>
                </div>
              </section>
            )
          })}
        </div>
      )}

      {active && (
        <Modal title={active.provider} close={() => setActive(null)}>
          <div className="space-y-3 text-sm">
            <Status tone={active.configured ? 'ok' : 'warn'}>
              {active.configured ? 'Environment configured' : 'Missing server credentials'}
            </Status>
            <p className="text-muted">Mode: {active.mode}</p>
            {active.missingVars.length > 0 && (
              <div className="rounded-lg border border-rule bg-canvas p-3">
                <strong className="block text-xs uppercase text-muted">Required server environment variables</strong>
                <ul className="mt-1 list-inside list-disc font-mono text-xs">
                  {active.missingVars.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </div>
            )}
            <button
              className={primary}
              disabled={testing === active.provider}
              onClick={async () => {
                setTesting(active.provider)
                setTestResult(null)
                try {
                  const res = await apiFetch<{ message: string }>('/api/integrations/test', {
                    method: 'POST',
                    body: JSON.stringify({ provider: active.provider }),
                  })
                  setTestResult({ ok: true, msg: res.message })
                } catch (err) {
                  setTestResult({ ok: false, msg: err instanceof Error ? err.message : 'Test failed.' })
                } finally {
                  setTesting('')
                }
              }}
            >
              {testing === active.provider ? 'Testing…' : 'Run live connection test'}
            </button>
            {testResult && (
              <p
                role="status"
                className={`rounded-lg border p-3 ${testResult.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300' : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'}`}
              >
                {testResult.msg}
              </p>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}

export function UsagePage() {
  const { apiUsage } = useStore()
  const totalReq = apiUsage.reduce((s, r) => s + r.requests, 0)
  const totalIn = apiUsage.reduce((s, r) => s + r.inputTokens, 0)
  const totalOut = apiUsage.reduce((s, r) => s + r.outputTokens, 0)
  const totalFail = apiUsage.filter((r) => r.failed).length

  return (
    <>
      <Heading
        title="API Usage"
        description="Estimated usage logged from live backend AI and discovery requests in your Firestore workspace."
      />
      <div className="grid gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
        {[
          ['Total requests', fmt(totalReq)],
          ['Input tokens (est.)', fmt(totalIn)],
          ['Output tokens (est.)', fmt(totalOut)],
          ['Failed calls', fmt(totalFail)],
        ].map(([l, v]) => (
          <section key={l} className={`${card} p-4`}>
            <h2 className="text-xs font-bold text-muted">{l}</h2>
            <p className="mt-1 font-display text-2xl font-extrabold">{v}</p>
          </section>
        ))}
      </div>
      <section className={`${card} mt-4 p-5`}>
        <h2 className="text-lg font-extrabold">Recent API records</h2>
        {apiUsage.length ? (
          <div className="mt-3 divide-y divide-rule">
            {apiUsage.slice(0, 20).map((u) => (
              <div key={u.id} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm">
                <span>
                  <strong className="capitalize">{u.provider}</strong> · {u.model} · {u.requests} req
                </span>
                <span className="text-muted">
                  {fmt(u.inputTokens)} in / {fmt(u.outputTokens)} out{' '}
                  {u.failed ? '· failed' : ''}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Empty
            icon={Activity}
            title="No API requests recorded yet"
            text="Run an AI Command Centre prompt or Lead Discovery search to record real usage."
          />
        )}
      </section>
    </>
  )
}

export function ActivityPage() {
  const { auditLogs, approvals, decideApproval } = useStore()
  const { isAdmin } = useAuth()
  const [filter, setFilter] = useState('all')

  const filtered = filter === 'all' ? auditLogs : auditLogs.filter((l) => l.category === filter)
  const pending = approvals.filter((a) => a.status === 'pending')

  return (
    <>
      <Heading
        title="Activity & Approvals"
        description="Real-time Firestore audit log stream and administrator approval queue."
        action={<Status tone="ok">Live Firestore sync</Status>}
      />

      {pending.length > 0 && (
        <section className={`${card} mb-4 p-5`}>
          <h2 className="mb-3 text-lg font-extrabold">Pending approvals ({pending.length})</h2>
          <div className="divide-y divide-rule">
            {pending.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <strong>{a.summary}</strong>
                  <span className="block text-xs text-muted">{a.kind}</span>
                </div>
                {isAdmin ? (
                  <div className="flex gap-2">
                    <button className={primary} onClick={() => void decideApproval(a, 'approved')}>
                      Approve
                    </button>
                    <button className={btn} onClick={() => void decideApproval(a, 'rejected')}>
                      Reject
                    </button>
                  </div>
                ) : (
                  <span className={pill}>Admin required</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={`${card} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-extrabold">Immutable audit feed</h2>
          <select
            aria-label="Filter category"
            className={`${field} w-auto`}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {['all', 'crm', 'import', 'export', 'campaign', 'ai', 'workflow', 'inbox', 'approval'].map(
              (c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ),
            )}
          </select>
        </div>
        {filtered.length ? (
          <ul className="mt-3 divide-y divide-rule">
            {filtered.map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>
                  <span className={`${pill} mr-2 uppercase`}>{e.category}</span>
                  {e.text}
                </span>
                <time className="text-xs text-muted">
                  {e.createdAt ? new Date(e.createdAt).toLocaleString() : ''}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            icon={Activity}
            title="No audit events yet"
            text="CRM edits, imports, AI runs, and approvals stream here live."
          />
        )}
      </section>
    </>
  )
}

export function SettingsPage() {
  const { dark, setDark } = useStore()
  const { user, profile, role, isAdmin, signOut } = useAuth()

  return (
    <>
      <Heading
        title="Settings"
        description="Manage workspace appearance, account details, and Firebase project info."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <section className={`${card} p-5`}>
          <h2 className="font-extrabold">Appearance</h2>
          <p className="mb-3 mt-1 text-sm text-muted">Choose light or dark mode.</p>
          <div className="flex flex-wrap gap-2">
            {['Light', 'Dark'].map((t, i) => (
              <button
                key={t}
                aria-pressed={dark === Boolean(i)}
                className={`${btn} ${dark === Boolean(i) ? 'border-orange' : ''}`}
                onClick={() => setDark(Boolean(i))}
              >
                {i ? <Moon size={16} /> : <Sun size={16} />} {t}
                {dark === Boolean(i) && <Check size={15} />}
              </button>
            ))}
          </div>
        </section>

        <section className={`${card} space-y-3 p-5`}>
          <div className="flex items-center gap-2">
            <ShieldCheck size={19} className="text-orange" />
            <h2 className="font-extrabold">Signed-in account & RBAC</h2>
          </div>
          <div className="space-y-1 text-sm">
            <p>
              <strong>Name:</strong> {profile?.displayName || user?.displayName || '—'}
            </p>
            <p>
              <strong>Email:</strong> {user?.email || '—'}{' '}
              <Status tone={user?.emailVerified ? 'ok' : 'warn'}>
                {user?.emailVerified ? 'Verified' : 'Unverified'}
              </Status>
            </p>
            <p>
              <strong>Role:</strong> <span className="capitalize">{isAdmin ? 'admin' : role}</span>
            </p>
            <p>
              <strong>Firebase project:</strong> <code>{firebaseProjectId}</code>
            </p>
          </div>
          <button className={btn} onClick={() => void signOut()}>
            <LogOut size={16} /> Sign out
          </button>
        </section>
      </div>
    </>
  )
}
