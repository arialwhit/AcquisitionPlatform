import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, CheckCircle2, Loader2, Sparkles, Terminal } from 'lucide-react'
import { useStore } from '../lib/store'
import { apiFetch } from '../lib/api'
import { btn, card, field, Heading, pill, primary, Status } from '../components/ui'

interface CommandResponse {
  reply: string
  model: string
  toolCalls: Array<{ name: string; arguments: unknown; result: unknown }>
  suggestedDraft?: {
    name: string
    audience: 'Mechanic' | 'Customer'
    location: string
    channel: 'WhatsApp' | 'Gmail' | 'WhatsApp and Gmail'
    message: string
  } | null
  estimatedUsage: { requests: number; inputTokens: number; outputTokens: number }
}

export function CommandPage() {
  const { leads, campaigns, conversations, agentRuns, saveCampaign, recordAgentRun, recordApiUsage, toast } =
    useStore()
  const navigate = useNavigate()
  const [prompt, setPrompt] = useState('')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [lastResult, setLastResult] = useState<CommandResponse | null>(null)

  const suggestions = [
    'Summarize my current CRM acquisition pipeline',
    'Which external integrations are currently configured?',
    'Search my prospects for mechanics in Abuja',
    'Prepare a WhatsApp mechanic onboarding campaign draft for Abuja',
    'List conversations awaiting human attention',
  ]

  async function runCommand(text: string) {
    if (!text.trim() || running) return
    setRunning(true)
    setError('')
    try {
      const mechanics = leads.filter((l) => l.kind === 'Mechanic')
      const customers = leads.filter((l) => l.kind === 'Customer')
      const qualified = leads.filter((l) =>
        ['Qualified', 'Permission confirmed', 'Campaign eligible', 'Interested', 'Registered', 'Verified', 'Activated'].includes(
          l.status,
        ),
      )
      const consented = leads.filter((l) => l.permissionStatus === 'granted')
      const res = await apiFetch<CommandResponse>('/api/ai/command', {
        method: 'POST',
        body: JSON.stringify({
          prompt: text.trim(),
          context: {
            leadsCount: leads.length,
            mechanicsCount: mechanics.length,
            customersCount: customers.length,
            qualifiedCount: qualified.length,
            consentedCount: consented.length,
            campaignsCount: campaigns.length,
            openConversations: conversations.filter((c) => c.status !== 'resolved').length,
            needsAttention: conversations.filter((c) => c.status === 'needs_attention').length,
            leadsSample: leads.slice(0, 80).map((l) => ({
              id: l.id,
              name: l.name || l.business || 'Unnamed',
              kind: l.kind,
              specialty: l.specialty || '',
              city: l.city || '',
              status: l.status,
              permissionStatus: l.permissionStatus,
            })),
          },
        }),
      })
      setLastResult(res)
      setPrompt('')
      await recordAgentRun({
        agentName: 'AI Command Centre',
        prompt: text.trim(),
        response: res.reply,
        toolsUsed: res.toolCalls.map((t) => t.name).join(', '),
        model: res.model,
        status: res.suggestedDraft ? 'pending_approval' : 'completed',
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
      const msg = err instanceof Error ? err.message : 'AI command failed.'
      setError(msg)
      await recordAgentRun({
        agentName: 'AI Command Centre',
        prompt: text.trim(),
        response: msg,
        toolsUsed: '',
        model: 'gemini-helium',
        status: 'failed',
      })
      await recordApiUsage({
        provider: 'gemini',
        model: 'gemini-helium',
        requests: 1,
        inputTokens: 0,
        outputTokens: 0,
        failed: true,
        estimated: true,
      })
    } finally {
      setRunning(false)
    }
  }

  return (
    <>
      <Heading
        title="AI Command Centre"
        description="Execute permitted workspace tools powered by Gemini Interactions API with function calling."
        action={<Status tone="ok">Server-side Gemini ready</Status>}
      />

      <section className={`${card} overflow-hidden`}>
        <div className="border-b border-rule p-5">
          <div className="mb-2 grid size-11 place-items-center rounded-xl bg-[#fff1e2] text-[#884607]">
            <Sparkles size={22} />
          </div>
          <h2 className="text-xl font-extrabold">Ask or instruct your acquisition OS</h2>
          <p className="mt-1 text-sm text-muted">
            Gemini can inspect your CRM summary, search prospects, check live integration status, and stage
            campaign drafts for approval. Bulk sends are never executed automatically.
          </p>
        </div>

        <div className="grid gap-2 p-5 sm:grid-cols-2">
          {suggestions.map((s) => (
            <button key={s} className={`${btn} justify-start text-left`} onClick={() => setPrompt(s)}>
              <Sparkles size={15} className="shrink-0 text-orange" />
              {s}
            </button>
          ))}
        </div>

        <form
          className="flex flex-wrap gap-2 border-t border-rule p-5"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            void runCommand(prompt)
          }}
        >
          <input
            aria-label="AI instruction"
            placeholder="Enter a command…"
            className={`${field} min-w-0 grow basis-56`}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={running}
          />
          <button className={primary} disabled={!prompt.trim() || running}>
            {running ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
            {running ? 'Running…' : 'Run command'}
          </button>
        </form>

        {error && (
          <p role="alert" className="mx-5 mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </p>
        )}

        {lastResult && (
          <div className="mx-5 mb-5 space-y-3 rounded-xl border border-rule bg-canvas p-4 text-sm">
            {lastResult.toolCalls.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {lastResult.toolCalls.map((tc, i) => (
                  <span key={`${tc.name}-${i}`} className={pill}>
                    <Terminal size={12} className="text-orange" />
                    Tool: {tc.name}
                  </span>
                ))}
              </div>
            )}
            <p className="whitespace-pre-wrap leading-relaxed">{lastResult.reply}</p>
            {lastResult.suggestedDraft && (
              <div className="rounded-lg border border-orange/40 bg-surface p-3">
                <div className="flex items-center gap-1.5 font-extrabold">
                  <CheckCircle2 size={16} className="text-orange" /> Campaign draft staged
                </div>
                <p className="mt-1 text-muted">
                  {lastResult.suggestedDraft.name} · {lastResult.suggestedDraft.audience} ·{' '}
                  {lastResult.suggestedDraft.channel} · {lastResult.suggestedDraft.location}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    className={primary}
                    onClick={async () => {
                      await saveCampaign({
                        ...lastResult.suggestedDraft!,
                        objective: 'Mechanic onboarding',
                      })
                      toast('Campaign draft saved to Firestore.')
                      navigate('/campaigns')
                    }}
                  >
                    Save draft to Campaigns
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className={`${card} mt-5 p-5`}>
        <h2 className="text-lg font-extrabold">Recent audited command history</h2>
        {agentRuns.length ? (
          <div className="mt-3 divide-y divide-rule">
            {agentRuns.slice(0, 10).map((run) => (
              <div key={run.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{run.prompt}</strong>
                  <span className={pill}>
                    {run.agentName} · {run.status}
                  </span>
                </div>
                {run.toolsUsed && <p className="mt-1 text-xs text-muted">Tools: {run.toolsUsed}</p>}
                <p className="mt-1 whitespace-pre-wrap text-muted">{run.response.slice(0, 320)}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">No AI command runs logged yet.</p>
        )}
      </section>
    </>
  )
}
