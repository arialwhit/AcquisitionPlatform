import 'dotenv/config'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import { z } from 'zod'
import { GoogleGenAI } from '@google/genai'
import { getApp, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json')
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string
  firestoreDatabaseId?: string
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId })
const adminAuth = getAuth(adminApp)

const PORT = parseInt(process.env.PORT || '3000', 10)
const isProd =
  process.env.NODE_ENV === 'production' ||
  process.argv.includes('--prod') ||
  (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(__dirname, 'dist', 'index.html')))

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) return null
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  })
}

function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    const host = parsed.hostname.toLowerCase()
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.internal')
    ) {
      return false
    }
    return true
  } catch {
    return false
  }
}

interface AuthedRequest extends Request {
  user?: {
    uid: string
    email?: string
    emailVerified: boolean
  }
  rawBody?: Buffer
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || ''
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' })
    return
  }
  const token = header.slice('Bearer '.length).trim()
  if (!token) {
    res.status(401).json({ error: 'Missing Firebase ID token.' })
    return
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token)
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
    }
    if (!req.user.emailVerified) {
      res.status(403).json({
        error: 'Please verify your email address before running workspace backend actions.',
      })
      return
    }
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired sign-in session. Please sign in again.' })
  }
}

function integrationSnapshot() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim())
  const hasWhatsapp = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  )
  const hasGmail = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GMAIL_REFRESH_TOKEN?.trim(),
  )
  const hasPlaces = Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim())
  const hasN8n = Boolean(process.env.N8N_WEBHOOK_URL?.trim())
  return [
    {
      provider: 'WhatsApp Business',
      configured: hasWhatsapp,
      missingVars: hasWhatsapp
        ? []
        : ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET'],
      mode: 'Official Meta Cloud API',
    },
    {
      provider: 'Gmail',
      configured: hasGmail,
      missingVars: hasGmail ? [] : ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN'],
      mode: 'Google OAuth & Gmail API',
    },
    {
      provider: 'Google Gemini',
      configured: hasGemini,
      missingVars: hasGemini ? [] : ['GEMINI_API_KEY'],
      mode: 'Server-side Interactions API',
    },
    {
      provider: 'Google Maps / Places',
      configured: hasPlaces || hasGemini,
      missingVars: hasPlaces ? [] : ['GOOGLE_PLACES_API_KEY'],
      mode: hasPlaces ? 'Places API (New)' : 'Gemini Maps Grounding',
    },
    {
      provider: 'Google Search grounding',
      configured: hasGemini,
      missingVars: hasGemini ? [] : ['GEMINI_API_KEY'],
      mode: 'Gemini Search Grounding',
    },
    {
      provider: 'Firebase',
      configured: true,
      missingVars: [],
      mode: `Firestore (${firebaseConfig.projectId})`,
    },
    {
      provider: 'n8n',
      configured: hasN8n,
      missingVars: hasN8n ? [] : ['N8N_WEBHOOK_URL'],
      mode: 'External workflow worker',
    },
    {
      provider: 'CRM integrations',
      configured: false,
      missingVars: [],
      mode: 'Adapter interface ready',
    },
  ]
}

const commandSchema = z.object({
  prompt: z.string().min(1).max(2000),
  context: z
    .object({
      leadsCount: z.number().int().min(0).max(1000000).default(0),
      mechanicsCount: z.number().int().min(0).max(1000000).default(0),
      customersCount: z.number().int().min(0).max(1000000).default(0),
      qualifiedCount: z.number().int().min(0).max(1000000).default(0),
      consentedCount: z.number().int().min(0).max(1000000).default(0),
      campaignsCount: z.number().int().min(0).max(100000).default(0),
      openConversations: z.number().int().min(0).max(100000).default(0),
      needsAttention: z.number().int().min(0).max(100000).default(0),
      leadsSample: z
        .array(
          z.object({
            id: z.string().max(128),
            name: z.string().max(160),
            kind: z.enum(['Mechanic', 'Customer']),
            specialty: z.string().max(160),
            city: z.string().max(120),
            status: z.string().max(60),
            permissionStatus: z.string().max(40),
          }),
        )
        .max(100)
        .default([]),
    })
    .optional(),
})

const discoverySchema = z.object({
  kind: z.enum(['Mechanic', 'Customer']),
  category: z.string().max(160).default(''),
  city: z.string().max(120).default('Abuja'),
  state: z.string().max(120).default('Federal Capital Territory'),
  country: z.string().max(120).default('Nigeria'),
  name: z.string().max(160).default(''),
  keywords: z.string().max(240).default(''),
  mode: z.enum(['maps', 'search', 'places']).default('maps'),
})

const agentRunSchema = z.object({
  agentName: z.string().min(1).max(120),
  instructions: z.string().max(4000).default(''),
  prompt: z.string().min(1).max(3000),
  knowledgeSnippets: z
    .array(
      z.object({
        title: z.string().max(200),
        topic: z.string().max(120),
        content: z.string().max(4000),
      }),
    )
    .max(8)
    .default([]),
})

const integrationTestSchema = z.object({
  provider: z.string().min(1).max(100),
})

const whatsappSendSchema = z.object({
  to: z.string().regex(/^\+[1-9]\d{7,14}$/),
  text: z.string().min(1).max(4000),
  consentConfirmed: z.literal(true),
})

async function createApp() {
  const app = express()
  app.set('trust proxy', true)

  const allowedOrigins = [
    process.env.APP_URL?.trim() || '',
    ...(process.env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()),
  ].filter(Boolean)
  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : false,
      credentials: true,
    }),
  )

  app.use(
    express.json({
      limit: '2mb',
      verify: (req: AuthedRequest, _res, buf) => {
        req.rawBody = buf
      },
    }),
  )

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      projectId: firebaseConfig.projectId,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    })
  })

  // Official Meta WhatsApp Cloud API Webhook Verification
  app.get('/api/webhooks/whatsapp', (req, res) => {
    const mode = String(req.query['hub.mode'] || '')
    const token = String(req.query['hub.verify_token'] || '')
    const challenge = String(req.query['hub.challenge'] || '')
    const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim() || ''

    if (!expected) {
      res.status(503).send('WHATSAPP_VERIFY_TOKEN is not configured.')
      return
    }
    const tokenBuf = Buffer.from(token)
    const expectedBuf = Buffer.from(expected)
    const match = tokenBuf.length === expectedBuf.length && crypto.timingSafeEqual(tokenBuf, expectedBuf)
    if (mode === 'subscribe' && match) {
      res.status(200).send(challenge)
      return
    }
    res.status(403).send('Forbidden')
  })

  app.post('/api/webhooks/whatsapp', (req: AuthedRequest, res) => {
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || ''
    if (!appSecret) {
      res.status(503).json({ error: 'WHATSAPP_APP_SECRET is not configured.' })
      return
    }
    const signature = String(req.headers['x-hub-signature-256'] || '')
    const raw = req.rawBody ?? Buffer.from('')
    const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(raw).digest('hex')}`
    const sigBuf = Buffer.from(signature)
    const expBuf = Buffer.from(expected)
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(403).json({ error: 'Invalid webhook signature.' })
      return
    }
    // Acknowledge verified Meta webhook event.
    // Note: persisting inbound webhooks automatically without user browser session
    // requires a user-owned Firebase project with IAM granted to the backend service account.
    res.status(200).json({ received: true })
  })

  app.get('/api/integrations/status', requireAuth, (_req, res) => {
    res.json({ integrations: integrationSnapshot() })
  })

  app.post('/api/integrations/test', requireAuth, async (req, res) => {
    const parsed = integrationTestSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid provider name.' })
      return
    }
    const { provider } = parsed.data
    try {
      if (provider === 'Firebase') {
        res.json({
          provider,
          connected: true,
          message: `Firebase Auth token verified against project ${firebaseConfig.projectId}.`,
        })
        return
      }
      if (provider === 'Google Gemini' || provider === 'Google Search grounding') {
        const ai = getGeminiClient()
        if (!ai) {
          res.status(503).json({
            provider,
            connected: false,
            error: 'GEMINI_API_KEY is not configured in server secrets.',
          })
          return
        }
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: 'Reply with OK.',
          generation_config: { thinking_level: 'minimal' },
          store: false,
        })
        res.json({
          provider,
          connected: Boolean(interaction.output_text),
          message: 'Gemini Interactions API responded successfully.',
        })
        return
      }
      if (provider === 'WhatsApp Business') {
        const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim()
        const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
        if (!token || !phoneId) {
          res.status(503).json({
            provider,
            connected: false,
            error: 'WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are required on the server.',
          })
          return
        }
        const resp = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}?fields=display_phone_number,verified_name`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!resp.ok) {
          res.status(resp.status).json({
            provider,
            connected: false,
            error: `Meta Graph API returned HTTP ${resp.status}.`,
          })
          return
        }
        const data = (await resp.json()) as { display_phone_number?: string; verified_name?: string }
        res.json({
          provider,
          connected: true,
          message: `Connected: ${data.verified_name || data.display_phone_number || phoneId}`,
        })
        return
      }
      if (provider === 'Google Maps / Places') {
        const placesKey = process.env.GOOGLE_PLACES_API_KEY?.trim()
        if (!placesKey) {
          res.status(503).json({
            provider,
            connected: false,
            error: 'GOOGLE_PLACES_API_KEY is not set. Lead Discovery can still use Gemini Maps grounding when GEMINI_API_KEY is configured.',
          })
          return
        }
        const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': placesKey,
            'X-Goog-FieldMask': 'places.displayName',
          },
          body: JSON.stringify({ textQuery: 'mechanic Abuja Nigeria', maxResultCount: 1 }),
        })
        if (!resp.ok) {
          res.status(resp.status).json({
            provider,
            connected: false,
            error: `Google Places API returned HTTP ${resp.status}.`,
          })
          return
        }
        res.json({ provider, connected: true, message: 'Google Places API (New) responded successfully.' })
        return
      }
      if (provider === 'n8n') {
        const webhookUrl = process.env.N8N_WEBHOOK_URL?.trim()
        if (!webhookUrl) {
          res.status(503).json({
            provider,
            connected: false,
            error: 'N8N_WEBHOOK_URL is not configured in server secrets.',
          })
          return
        }
        if (!isSafeExternalUrl(webhookUrl)) {
          res.status(400).json({
            provider,
            connected: false,
            error: 'N8N_WEBHOOK_URL must be a public HTTP(S) URL.',
          })
          return
        }
        const resp = await fetch(webhookUrl, { method: 'HEAD' })
        res.json({
          provider,
          connected: resp.status < 500,
          message: `Endpoint reachable (HTTP ${resp.status}).`,
        })
        return
      }
      res.status(503).json({
        provider,
        connected: false,
        error: `${provider} credentials are not configured on the backend.`,
      })
    } catch (err) {
      res.status(500).json({
        provider,
        connected: false,
        error: err instanceof Error ? err.message : 'Connection test failed.',
      })
    }
  })

  // Official Meta WhatsApp Business Cloud API Outbound Message Endpoint
  app.post('/api/messages/whatsapp/send', requireAuth, async (req, res) => {
    const parsed = whatsappSendSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: 'Valid E.164 phone number, message text, and explicit consentConfirmed: true are required.',
      })
      return
    }
    const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim()
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
    if (!token || !phoneId) {
      res.status(503).json({
        error: 'WhatsApp Cloud API is not configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in server secrets.',
      })
      return
    }
    try {
      const resp = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: parsed.data.to.replace(/^\+/, ''),
          type: 'text',
          text: { body: parsed.data.text },
        }),
      })
      const payload = (await resp.json()) as { messages?: { id?: string }[]; error?: { message?: string } }
      if (!resp.ok) {
        res.status(resp.status).json({
          error: payload.error?.message || `WhatsApp API failed with HTTP ${resp.status}.`,
        })
        return
      }
      res.json({
        providerMessageId: payload.messages?.[0]?.id || '',
        status: 'sent',
      })
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send WhatsApp message.' })
    }
  })

  // Gemini AI Command Centre with Function Calling
  app.post('/api/ai/command', requireAuth, async (req, res) => {
    const parsed = commandSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI command request.' })
      return
    }
    const ai = getGeminiClient()
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server secrets. Configure it in Settings > Secrets to activate the AI Command Centre.',
      })
      return
    }

    const ctx = parsed.data.context ?? {
      leadsCount: 0,
      mechanicsCount: 0,
      customersCount: 0,
      qualifiedCount: 0,
      consentedCount: 0,
      campaignsCount: 0,
      openConversations: 0,
      needsAttention: 0,
      leadsSample: [],
    }

    const tools = [
      {
        type: 'function' as const,
        name: 'searchProspects',
        description: 'Search the signed-in user CRM prospect records by keyword, pipeline kind, or status.',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Keyword such as city, specialty, or name.' },
            kind: { type: 'string', enum: ['Mechanic', 'Customer', 'All'] },
            status: { type: 'string', description: 'Optional CRM stage filter.' },
          },
          required: ['query'],
        },
      },
      {
        type: 'function' as const,
        name: 'getAnalyticsSummary',
        description: 'Return real acquisition metrics computed from the user Firestore database.',
        parameters: { type: 'object', properties: {} },
      },
      {
        type: 'function' as const,
        name: 'getIntegrationStatus',
        description: 'Check which external providers are configured on the backend without exposing secrets.',
        parameters: { type: 'object', properties: {} },
      },
      {
        type: 'function' as const,
        name: 'prepareCampaignDraft',
        description: 'Prepare a campaign draft for administrator review. Never sends messages automatically.',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            audience: { type: 'string', enum: ['Mechanic', 'Customer'] },
            location: { type: 'string' },
            channel: { type: 'string', enum: ['WhatsApp', 'Gmail', 'WhatsApp and Gmail'] },
            message: { type: 'string' },
          },
          required: ['name', 'audience', 'location', 'channel', 'message'],
        },
      },
    ]

    const systemInstruction =
      'You are the AutoTech ResQ Growth OS AI Command Centre assistant. Use the provided tools to inspect real workspace counts, prospects, integration status, or stage campaign drafts. Never fabricate numbers, phone numbers, prices, commissions, or connection statuses. Remind administrators that bulk campaign launches and external messages always require explicit consent and administrator approval.'

    try {
      const interaction1 = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: parsed.data.prompt,
        tools,
        store: false,
      })

      const functionCalls = (interaction1.steps ?? []).filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> => step.type === 'function_call',
      )

      const toolAudit: Array<{ name: string; arguments: unknown; result: unknown }> = []
      let suggestedDraft: Record<string, unknown> | null = null
      let reply = interaction1.output_text || ''

      if (functionCalls.length > 0) {
        const resultSteps = functionCalls.map((call) => {
          const args = (call.arguments || {}) as Record<string, unknown>
          let output: unknown = { error: `Unknown tool ${call.name}` }

          if (call.name === 'searchProspects') {
            const q = String(args.query || '').toLowerCase()
            const kind = String(args.kind || 'All')
            const status = String(args.status || '').toLowerCase()
            const matches = ctx.leadsSample.filter((l) => {
              if (kind !== 'All' && l.kind !== kind) return false
              if (status && !l.status.toLowerCase().includes(status)) return false
              if (!q) return true
              return `${l.name} ${l.specialty} ${l.city} ${l.status}`.toLowerCase().includes(q)
            })
            output = { totalInWorkspace: ctx.leadsCount, matchedInRecentSample: matches.length, matches: matches.slice(0, 15) }
          } else if (call.name === 'getAnalyticsSummary') {
            output = {
              totalProspects: ctx.leadsCount,
              mechanics: ctx.mechanicsCount,
              customers: ctx.customersCount,
              qualified: ctx.qualifiedCount,
              withValidPermission: ctx.consentedCount,
              campaigns: ctx.campaignsCount,
              openConversations: ctx.openConversations,
              awaitingHumanAttention: ctx.needsAttention,
            }
          } else if (call.name === 'getIntegrationStatus') {
            output = integrationSnapshot()
          } else if (call.name === 'prepareCampaignDraft') {
            suggestedDraft = {
              name: String(args.name || 'Untitled campaign'),
              audience: args.audience === 'Customer' ? 'Customer' : 'Mechanic',
              location: String(args.location || 'Abuja'),
              channel:
                args.channel === 'Gmail' || args.channel === 'WhatsApp and Gmail'
                  ? args.channel
                  : 'WhatsApp',
              message: String(args.message || ''),
            }
            output = {
              status: 'draft_prepared',
              note: 'Draft staged for administrator review. No messages sent.',
              draft: suggestedDraft,
            }
          }

          toolAudit.push({ name: call.name, arguments: args, result: output })
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          }
        })

        const interaction2 = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: [
            { type: 'user_input', content: [{ type: 'text', text: parsed.data.prompt }] },
            ...(interaction1.steps ?? []),
            ...resultSteps,
          ],
          tools,
          store: false,
        })
        reply = interaction2.output_text || reply || 'Completed requested tool actions.'
      }

      res.json({
        reply,
        toolCalls: toolAudit,
        suggestedDraft,
        model: 'gemini-helium',
        estimatedUsage: {
          requests: functionCalls.length > 0 ? 2 : 1,
          inputTokens: Math.ceil((parsed.data.prompt.length + systemInstruction.length) / 4),
          outputTokens: Math.ceil(reply.length / 4),
        },
      })
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gemini AI Command Centre request failed.',
      })
    }
  })

  // Specialized Agent Execution (Knowledge-Base Grounded)
  app.post('/api/ai/agent', requireAuth, async (req, res) => {
    const parsed = agentRunSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid agent request.' })
      return
    }
    const ai = getGeminiClient()
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server secrets.',
      })
      return
    }

    const kbBlock = parsed.data.knowledgeSnippets.length
      ? `\n\nApproved AutoTech ResQ Knowledge Base excerpts:\n${parsed.data.knowledgeSnippets
          .map((s) => `[${s.topic}] ${s.title}:\n${s.content}`)
          .join('\n\n')}`
      : '\n\nNo knowledge base excerpts were provided. Do not invent prices, commission rates, payment terms, or registration requirements.'

    const systemInstruction = `You are "${parsed.data.agentName}" inside AutoTech ResQ Growth OS.\n${parsed.data.instructions}${kbBlock}\nAlways clearly distinguish verified facts from suggestions. Never invent contact details or policy terms.`

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: parsed.data.prompt,
        store: false,
      })
      const reply = interaction.output_text || ''
      res.json({
        reply,
        model: 'gemini-helium',
        estimatedUsage: {
          requests: 1,
          inputTokens: Math.ceil((parsed.data.prompt.length + systemInstruction.length) / 4),
          outputTokens: Math.ceil(reply.length / 4),
        },
      })
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'AI agent execution failed.',
      })
    }
  })

  // Lead Discovery Engine (Real Google Places API or Gemini Search/Maps Grounding)
  app.post('/api/discovery/search', requireAuth, async (req, res) => {
    const parsed = discoverySchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid discovery search parameters.' })
      return
    }
    const { kind, category, city, state, country, name, keywords, mode } = parsed.data
    const queryText = [
      name || category || (kind === 'Mechanic' ? 'automobile mechanics and roadside repair workshops' : 'fleet operators and transport companies'),
      keywords,
      city,
      state,
      country,
    ]
      .filter(Boolean)
      .join(' ')

    try {
      // Option 1: Direct Google Places API (New) if requested & configured
      if (mode === 'places') {
        const placesKey = process.env.GOOGLE_PLACES_API_KEY?.trim()
        if (!placesKey) {
          res.status(503).json({
            error: 'GOOGLE_PLACES_API_KEY is not configured. Switch search source to Google Maps grounding or Google Search grounding (powered by Gemini).',
          })
          return
        }
        const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': placesKey,
            'X-Goog-FieldMask':
              'places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.types',
          },
          body: JSON.stringify({ textQuery: queryText, maxResultCount: 15 }),
        })
        if (!resp.ok) {
          res.status(resp.status).json({ error: `Google Places API failed with HTTP ${resp.status}.` })
          return
        }
        const data = (await resp.json()) as {
          places?: Array<{
            id?: string
            displayName?: { text?: string }
            formattedAddress?: string
            internationalPhoneNumber?: string
            nationalPhoneNumber?: string
            websiteUri?: string
            googleMapsUri?: string
          }>
        }
        const results = (data.places || []).map((p) => ({
          business: p.displayName?.text || '',
          phone: p.internationalPhoneNumber || p.nationalPhoneNumber || '',
          address: p.formattedAddress || '',
          website: p.websiteUri || '',
          sourceUrl: p.googleMapsUri || '',
          source: 'Google Places API',
        }))
        res.json({
          provider: 'places',
          summary: `Found ${results.length} real business listings from Google Places API for "${queryText}".`,
          sources: results.filter((r) => r.sourceUrl).map((r) => ({ title: r.business, url: r.sourceUrl })),
          places: results,
          estimatedUsage: { requests: 1, inputTokens: 0, outputTokens: 0 },
        })
        return
      }

      // Option 2 & 3: Gemini Grounding (Maps or Search — never combined, never JSON response_format)
      const ai = getGeminiClient()
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in server secrets.',
        })
        return
      }

      const isAbuja = city.toLowerCase().includes('abuja')
      const tools =
        mode === 'maps'
          ? [
              {
                type: 'google_maps' as const,
                ...(isAbuja ? { latitude: 9.0765, longitude: 7.3986 } : {}),
              },
            ]
          : [{ type: 'google_search' as const }]

      const prompt = `Find real, publicly listed businesses matching: ${queryText}. List each business name, address/area, and any publicly cited contact details or website. Do NOT invent phone numbers, emails, or businesses that are not verified by the tool output.`

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        tools,
        store: false,
      })

      const sourcesByUrl = new Map<string, { title: string; url: string }>()
      for (const step of interaction.steps ?? []) {
        if (step.type === 'google_maps_result') {
          for (const entry of step.result ?? []) {
            for (const place of entry.places ?? []) {
              if (place.url && !sourcesByUrl.has(place.url)) {
                sourcesByUrl.set(place.url, { title: place.name || place.url, url: place.url })
              }
            }
          }
        } else if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if ((ann.type === 'place_citation' || ann.type === 'url_citation') && ann.url && !sourcesByUrl.has(ann.url)) {
                  const title = 'name' in ann && ann.name ? ann.name : 'title' in ann && ann.title ? ann.title : ann.url
                  sourcesByUrl.set(ann.url, { title, url: ann.url })
                }
              }
            }
          }
        }
      }

      const summary = interaction.output_text || ''
      const sources = Array.from(sourcesByUrl.values())
      res.json({
        provider: mode,
        summary,
        sources,
        places: sources.map((s) => ({
          business: s.title,
          phone: '',
          address: [city, state, country].filter(Boolean).join(', '),
          website: mode === 'search' ? s.url : '',
          sourceUrl: s.url,
          source: mode === 'maps' ? 'Gemini Maps Grounding' : 'Gemini Search Grounding',
        })),
        estimatedUsage: {
          requests: 1,
          inputTokens: Math.ceil(prompt.length / 4),
          outputTokens: Math.ceil(summary.length / 4),
        },
      })
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Lead discovery request failed.',
      })
    }
  })

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    })
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client')
        if (!result) return next()
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in this environment */',
        )
        res.type('application/javascript').send(patched)
      } catch (err) {
        next(err)
      }
    })
    app.use(vite.middlewares)
  } else {
    const distDir = path.join(__dirname, 'dist')
    const indexHtml = path.join(distDir, 'index.html')
    if (!fs.existsSync(indexHtml)) {
      console.error('Production build not found at dist/index.html. Run "npm run build" before starting.')
      process.exit(1)
    }
    app.use(express.static(distDir))
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(indexHtml)
    })
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AutoTech ResQ Growth OS running on http://0.0.0.0:${PORT}`)
  })
}

createApp().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
