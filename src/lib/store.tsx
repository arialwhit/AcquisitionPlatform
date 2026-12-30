import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { useAuth } from './auth'
import { db, handleFirestoreError, OperationType } from './firebase'
import {
  clip,
  slugId,
  tsToIso,
  type FirestoreAgentConfig,
  type FirestoreAgentRun,
  type FirestoreApiUsage,
  type FirestoreApproval,
  type FirestoreAuditLog,
  type FirestoreCampaign,
  type FirestoreConversation,
  type FirestoreDataJob,
  type FirestoreKnowledgeDoc,
  type FirestoreLead,
  type FirestoreMessage,
  type FirestoreWorkflow,
} from './data'

export interface StoreValue {
  leads: FirestoreLead[]
  campaigns: FirestoreCampaign[]
  conversations: FirestoreConversation[]
  agentConfigs: Record<string, FirestoreAgentConfig>
  agentRuns: FirestoreAgentRun[]
  workflows: FirestoreWorkflow[]
  docs: FirestoreKnowledgeDoc[]
  apiUsage: FirestoreApiUsage[]
  approvals: FirestoreApproval[]
  auditLogs: FirestoreAuditLog[]
  dataJobs: FirestoreDataJob[]
  loadingData: boolean
  notice: string
  toast: (text: string) => void
  dark: boolean
  setDark: (v: boolean) => void
  refreshWorkspace: () => Promise<void>
  saveLead: (lead: Partial<FirestoreLead> & { id?: string; kind: 'Mechanic' | 'Customer' }) => Promise<string>
  deleteLead: (id: string) => Promise<void>
  batchImportLeads: (items: Array<Partial<FirestoreLead> & { kind: 'Mechanic' | 'Customer' }>, filename: string, format: string, rejectedCount: number) => Promise<void>
  recordConsent: (leadId: string, channel: 'whatsapp' | 'email' | 'both', status: 'granted' | 'denied' | 'opted_out', evidence: string) => Promise<void>
  saveCampaign: (campaign: Partial<FirestoreCampaign> & { id?: string; name: string; audience: 'Mechanic' | 'Customer'; channel: 'WhatsApp' | 'Gmail' | 'WhatsApp and Gmail' }) => Promise<string>
  requestCampaignApproval: (campaign: FirestoreCampaign) => Promise<void>
  decideApproval: (approval: FirestoreApproval, decision: 'approved' | 'rejected') => Promise<void>
  createConversation: (input: { leadId?: string; contactName: string; contactHandle?: string; pipeline: 'Mechanic' | 'Customer'; channel: 'WhatsApp' | 'Gmail' }) => Promise<string>
  updateConversation: (id: string, patch: Partial<Pick<FirestoreConversation, 'status' | 'handlingMode' | 'assignedTo' | 'lastMessage' | 'unreadCount' | 'aiSummary'>>) => Promise<void>
  addMessage: (conversationId: string, msg: Omit<FirestoreMessage, 'id' | 'ownerId' | 'createdAt'>) => Promise<string>
  saveWorkflow: (input: { id?: string; name: string; status?: 'draft' | 'active' | 'paused'; nodesJson: string; edgesJson: string; nodeCount: number }) => Promise<string>
  deleteWorkflow: (id: string) => Promise<void>
  saveKnowledgeDoc: (input: { title: string; topic: string; content: string; sourceName: string; size: number }) => Promise<void>
  deleteKnowledgeDoc: (id: string) => Promise<void>
  saveAgentConfig: (input: { name: string; description: string; instructions: string; model: string; toolsDescription: string; enabled: boolean }) => Promise<void>
  recordAgentRun: (input: { agentName: string; prompt: string; response: string; toolsUsed: string; model: string; status: 'completed' | 'failed' | 'pending_approval' }) => Promise<void>
  recordApiUsage: (input: { provider: 'gemini' | 'places' | 'search' | 'whatsapp' | 'gmail'; model: string; requests: number; inputTokens: number; outputTokens: number; failed: boolean; estimated: boolean }) => Promise<void>
  recordExportJob: (format: string, count: number) => Promise<void>
  logAudit: (category: FirestoreAuditLog['category'], text: string) => Promise<void>
}

const StoreContext = createContext<StoreValue | null>(null)

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user, isAdmin, authReady } = useAuth()
  const [dark, setDark] = useState(false)
  const [notice, setNotice] = useState('')
  const [loadingData, setLoadingData] = useState(false)

  const [leads, setLeads] = useState<FirestoreLead[]>([])
  const [campaigns, setCampaigns] = useState<FirestoreCampaign[]>([])
  const [conversations, setConversations] = useState<FirestoreConversation[]>([])
  const [agentConfigs, setAgentConfigs] = useState<Record<string, FirestoreAgentConfig>>({})
  const [agentRuns, setAgentRuns] = useState<FirestoreAgentRun[]>([])
  const [workflows, setWorkflows] = useState<FirestoreWorkflow[]>([])
  const [docs, setDocs] = useState<FirestoreKnowledgeDoc[]>([])
  const [apiUsage, setApiUsage] = useState<FirestoreApiUsage[]>([])
  const [approvals, setApprovals] = useState<FirestoreApproval[]>([])
  const [auditLogs, setAuditLogs] = useState<FirestoreAuditLog[]>([])
  const [dataJobs, setDataJobs] = useState<FirestoreDataJob[]>([])

  const uid = user?.uid ?? ''
  const verified = Boolean(user?.emailVerified)

  const toast = useCallback((text: string) => setNotice(text), [])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 4200)
    return () => clearTimeout(t)
  }, [notice])

  const scopedQuery = useCallback(
    (colName: string, maxRows: number) => {
      const ref = collection(db, colName)
      return isAdmin
        ? query(ref, limit(maxRows))
        : query(ref, where('ownerId', '==', uid), limit(maxRows))
    },
    [isAdmin, uid],
  )

  const refreshWorkspace = useCallback(async () => {
    if (!authReady || !uid || !verified) return
    setLoadingData(true)
    try {
      const [
        leadsSnap,
        campsSnap,
        agentsSnap,
        runsSnap,
        wfSnap,
        kbSnap,
        usageSnap,
        importsSnap,
        exportsSnap,
      ] = await Promise.all([
        getDocs(scopedQuery('acquisition_leads', 250)),
        getDocs(scopedQuery('campaigns', 100)),
        getDocs(scopedQuery('ai_agents', 50)),
        getDocs(scopedQuery('agent_runs', 50)),
        getDocs(scopedQuery('automation_workflows', 50)),
        getDocs(scopedQuery('knowledge_documents', 80)),
        getDocs(scopedQuery('api_usage', 120)),
        getDocs(scopedQuery('imports', 40)),
        getDocs(scopedQuery('exports', 40)),
      ])

      const sortByDate = <T extends { createdAt?: string; updatedAt?: string }>(items: T[]) =>
        items.sort((a, b) => (b.createdAt || b.updatedAt || '').localeCompare(a.createdAt || a.updatedAt || ''))

      setLeads(
        sortByDate(
          leadsSnap.docs.map((d) => {
            const data = d.data()
            return { ...(data as Omit<FirestoreLead, 'id'>), id: d.id, createdAt: tsToIso(data.createdAt), updatedAt: tsToIso(data.updatedAt) }
          }),
        ),
      )
      setCampaigns(
        sortByDate(
          campsSnap.docs.map((d) => {
            const data = d.data()
            return { ...(data as Omit<FirestoreCampaign, 'id'>), id: d.id, createdAt: tsToIso(data.createdAt), updatedAt: tsToIso(data.updatedAt) }
          }),
        ),
      )
      const cfgMap: Record<string, FirestoreAgentConfig> = {}
      agentsSnap.docs.forEach((d) => {
        const data = d.data()
        const cfg = { ...(data as Omit<FirestoreAgentConfig, 'id'>), id: d.id, updatedAt: tsToIso(data.updatedAt) }
        cfgMap[cfg.name] = cfg
      })
      setAgentConfigs(cfgMap)
      setAgentRuns(
        sortByDate(
          runsSnap.docs.map((d) => {
            const data = d.data()
            return { ...(data as Omit<FirestoreAgentRun, 'id'>), id: d.id, createdAt: tsToIso(data.createdAt) }
          }),
        ),
      )
      setWorkflows(
        sortByDate(
          wfSnap.docs.map((d) => {
            const data = d.data()
            return { ...(data as Omit<FirestoreWorkflow, 'id'>), id: d.id, createdAt: tsToIso(data.createdAt), updatedAt: tsToIso(data.updatedAt) }
          }),
        ),
      )
      setDocs(
        sortByDate(
          kbSnap.docs.map((d) => {
            const data = d.data()
            return { ...(data as Omit<FirestoreKnowledgeDoc, 'id'>), id: d.id, createdAt: tsToIso(data.createdAt), updatedAt: tsToIso(data.updatedAt) }
          }),
        ),
      )
      setApiUsage(
        sortByDate(
          usageSnap.docs.map((d) => {
            const data = d.data()
            return { ...(data as Omit<FirestoreApiUsage, 'id'>), id: d.id, createdAt: tsToIso(data.createdAt) }
          }),
        ),
      )
      const allJobs: FirestoreDataJob[] = [
        ...importsSnap.docs.map((d) => {
          const data = d.data()
          return { ...(data as Omit<FirestoreDataJob, 'id'>), id: d.id, createdAt: tsToIso(data.createdAt) }
        }),
        ...exportsSnap.docs.map((d) => {
          const data = d.data()
          return { ...(data as Omit<FirestoreDataJob, 'id'>), id: d.id, createdAt: tsToIso(data.createdAt) }
        }),
      ]
      setDataJobs(sortByDate(allJobs))
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'workspace')
    } finally {
      setLoadingData(false)
    }
  }, [authReady, uid, verified, scopedQuery])

  useEffect(() => {
    if (!authReady || !uid || !verified) {
      setLeads([])
      setCampaigns([])
      setConversations([])
      setAgentConfigs({})
      setAgentRuns([])
      setWorkflows([])
      setDocs([])
      setApiUsage([])
      setApprovals([])
      setAuditLogs([])
      setDataJobs([])
      return
    }
    void refreshWorkspace()

    const unsubConv = onSnapshot(
      scopedQuery('conversations', 60),
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data()
            return {
              ...(data as Omit<FirestoreConversation, 'id'>),
              id: d.id,
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            }
          })
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
        setConversations(rows)
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations'),
    )

    const unsubApprovals = onSnapshot(
      scopedQuery('approvals', 40),
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data()
            return {
              ...(data as Omit<FirestoreApproval, 'id'>),
              id: d.id,
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            }
          })
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        setApprovals(rows)
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'approvals'),
    )

    const unsubLogs = onSnapshot(
      scopedQuery('audit_logs', 50),
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data()
            return {
              ...(data as Omit<FirestoreAuditLog, 'id'>),
              id: d.id,
              createdAt: tsToIso(data.createdAt),
            }
          })
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        setAuditLogs(rows)
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs'),
    )

    return () => {
      unsubConv()
      unsubApprovals()
      unsubLogs()
    }
  }, [authReady, uid, verified, scopedQuery, refreshWorkspace])

  const logAudit = useCallback(
    async (category: FirestoreAuditLog['category'], text: string) => {
      if (!uid || !verified) return
      const id = newId('log')
      try {
        await setDoc(doc(db, 'audit_logs', id), {
          ownerId: uid,
          category,
          text: clip(text, 500),
          createdAt: serverTimestamp(),
        })
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `audit_logs/${id}`)
      }
    },
    [uid, verified],
  )

  async function saveLead(lead: Partial<FirestoreLead> & { id?: string; kind: 'Mechanic' | 'Customer' }) {
    if (!uid || !verified) throw new Error('Please sign in with a verified email.')
    const isExisting = Boolean(lead.id && leads.some((l) => l.id === lead.id))
    const id = lead.id || newId('lead')
    const base = {
      kind: lead.kind,
      status: clip(lead.status || 'New', 60),
      name: clip(lead.name, 160),
      business: clip(lead.business, 200),
      phone: clip(lead.phone, 40),
      whatsapp: clip(lead.whatsapp, 40),
      email: clip(lead.email, 200),
      city: clip(lead.city, 120),
      state: clip(lead.state, 120),
      address: clip(lead.address, 300),
      specialty: clip(lead.specialty, 160),
      website: clip(lead.website, 300),
      source: clip(lead.source || 'Manual entry', 120),
      sourceUrl: clip(lead.sourceUrl, 400),
      confidence: lead.confidence ?? 'manual',
      permissionStatus: lead.permissionStatus ?? 'unknown',
      permissionEvidence: clip(lead.permissionEvidence, 500),
      notes: clip(lead.notes, 2000),
      tags: clip(lead.tags, 300),
      assignedTo: clip(lead.assignedTo, 120),
      vehicleMake: clip(lead.vehicleMake, 80),
      vehicleModel: clip(lead.vehicleModel, 80),
      vehicleYear: clip(lead.vehicleYear, 10),
      experienceYears: clip(lead.experienceYears, 20),
    }
    try {
      if (isExisting) {
        await updateDoc(doc(db, 'acquisition_leads', id), { ...base, updatedAt: serverTimestamp() })
      } else {
        await setDoc(doc(db, 'acquisition_leads', id), {
          ...base,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      }
      await logAudit('crm', `${isExisting ? 'Updated' : 'Added'} ${lead.kind} record: ${lead.name || lead.business || id}`)
      toast(`Contact ${isExisting ? 'updated' : 'saved'} in Firestore.`)
      await refreshWorkspace()
      return id
    } catch (err) {
      handleFirestoreError(err, isExisting ? OperationType.UPDATE : OperationType.CREATE, `acquisition_leads/${id}`)
    }
  }

  async function deleteLead(id: string) {
    try {
      await deleteDoc(doc(db, 'acquisition_leads', id))
      await logAudit('crm', `Deleted prospect record ${id}.`)
      toast('Contact deleted from Firestore.')
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `acquisition_leads/${id}`)
    }
  }

  async function batchImportLeads(
    items: Array<Partial<FirestoreLead> & { kind: 'Mechanic' | 'Customer' }>,
    filename: string,
    format: string,
    rejectedCount: number,
  ) {
    if (!uid || !verified) throw new Error('Please sign in with a verified email.')
    const chunkSize = 200
    try {
      for (let i = 0; i < items.length; i += chunkSize) {
        const batch = writeBatch(db)
        items.slice(i, i + chunkSize).forEach((item) => {
          const id = newId('lead')
          batch.set(doc(db, 'acquisition_leads', id), {
            ownerId: uid,
            kind: item.kind,
            status: clip(item.status || 'New', 60),
            name: clip(item.name, 160),
            business: clip(item.business, 200),
            phone: clip(item.phone, 40),
            whatsapp: clip(item.whatsapp, 40),
            email: clip(item.email, 200),
            city: clip(item.city, 120),
            state: clip(item.state, 120),
            address: clip(item.address, 300),
            specialty: clip(item.specialty, 160),
            website: clip(item.website, 300),
            source: clip(item.source || `Import: ${filename}`, 120),
            sourceUrl: clip(item.sourceUrl, 400),
            confidence: 'imported',
            permissionStatus: 'unknown',
            permissionEvidence: '',
            notes: clip(item.notes, 2000),
            tags: clip(item.tags, 300),
            assignedTo: clip(item.assignedTo, 120),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        })
        await batch.commit()
      }
      const jobId = newId('imp')
      await setDoc(doc(db, 'imports', jobId), {
        ownerId: uid,
        kind: 'import',
        format: clip(format, 20),
        filename: clip(filename, 200),
        acceptedCount: items.length,
        rejectedCount,
        createdAt: serverTimestamp(),
      })
      await logAudit('import', `Imported ${items.length} contacts from ${filename} (${rejectedCount} rejected).`)
      toast(`Imported ${items.length} contacts to Firestore.`)
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'acquisition_leads')
    }
  }

  async function recordConsent(
    leadId: string,
    channel: 'whatsapp' | 'email' | 'both',
    status: 'granted' | 'denied' | 'opted_out',
    evidence: string,
  ) {
    if (!uid || !verified) return
    const id = newId('cns')
    try {
      await setDoc(doc(db, 'contact_consents', id), {
        ownerId: uid,
        leadId,
        channel,
        status,
        evidence: clip(evidence, 500),
        createdAt: serverTimestamp(),
      })
      await updateDoc(doc(db, 'acquisition_leads', leadId), {
        permissionStatus: status,
        permissionEvidence: clip(evidence, 500),
        updatedAt: serverTimestamp(),
      })
      await logAudit('crm', `Recorded ${status} consent (${channel}) for lead ${leadId}.`)
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `contact_consents/${id}`)
    }
  }

  async function saveCampaign(
    campaign: Partial<FirestoreCampaign> & {
      id?: string
      name: string
      audience: 'Mechanic' | 'Customer'
      channel: 'WhatsApp' | 'Gmail' | 'WhatsApp and Gmail'
    },
  ) {
    if (!uid || !verified) throw new Error('Please sign in with a verified email.')
    const isExisting = Boolean(campaign.id && campaigns.some((c) => c.id === campaign.id))
    const id = campaign.id || newId('cmp')
    const base = {
      name: clip(campaign.name, 160),
      objective: clip(campaign.objective || 'Mechanic onboarding', 120),
      audience: campaign.audience,
      location: clip(campaign.location || 'Abuja', 120),
      source: clip(campaign.source, 120),
      segment: clip(campaign.segment || 'All contacts', 80),
      channel: campaign.channel,
      message: clip(campaign.message, 4000),
      attachment: clip(campaign.attachment, 500),
      followup: clip(campaign.followup, 2000),
      start: clip(campaign.start, 30),
      limit: clip(campaign.limit || '20', 12),
      schedule: clip(campaign.schedule, 200),
      agent: clip(campaign.agent || 'Unassigned', 120),
      status: campaign.status ?? 'Draft',
    }
    try {
      if (isExisting) {
        await updateDoc(doc(db, 'campaigns', id), { ...base, updatedAt: serverTimestamp() })
      } else {
        await setDoc(doc(db, 'campaigns', id), {
          ...base,
          ownerId: uid,
          status: 'Draft',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      }
      await logAudit('campaign', `${isExisting ? 'Updated' : 'Created'} campaign draft: ${base.name}`)
      toast('Campaign saved to Firestore.')
      await refreshWorkspace()
      return id
    } catch (err) {
      handleFirestoreError(err, isExisting ? OperationType.UPDATE : OperationType.CREATE, `campaigns/${id}`)
    }
  }

  async function requestCampaignApproval(campaign: FirestoreCampaign) {
    if (!uid || !verified) return
    const apprId = newId('apr')
    try {
      await updateDoc(doc(db, 'campaigns', campaign.id), {
        status: 'Awaiting approval',
        updatedAt: serverTimestamp(),
      })
      await setDoc(doc(db, 'approvals', apprId), {
        ownerId: uid,
        kind: 'campaign_launch',
        targetId: campaign.id,
        summary: clip(`Approve campaign "${campaign.name}" (${campaign.channel} · ${campaign.audience})`, 500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      await logAudit('approval', `Requested admin approval for campaign "${campaign.name}".`)
      toast('Approval request submitted.')
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `approvals/${apprId}`)
    }
  }

  async function decideApproval(approval: FirestoreApproval, decision: 'approved' | 'rejected') {
    if (!uid || !verified || !isAdmin) throw new Error('Administrator access required.')
    try {
      await updateDoc(doc(db, 'approvals', approval.id), {
        status: decision,
        decidedBy: uid,
        updatedAt: serverTimestamp(),
      })
      if (approval.kind === 'campaign_launch' && approval.targetId) {
        await updateDoc(doc(db, 'campaigns', approval.targetId), {
          status: decision === 'approved' ? 'Approved' : 'Draft',
          approvedBy: uid,
          updatedAt: serverTimestamp(),
        })
      }
      await logAudit('approval', `${decision === 'approved' ? 'Approved' : 'Rejected'}: ${approval.summary}`)
      toast(`Request ${decision}.`)
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `approvals/${approval.id}`)
    }
  }

  async function createConversation(input: {
    leadId?: string
    contactName: string
    contactHandle?: string
    pipeline: 'Mechanic' | 'Customer'
    channel: 'WhatsApp' | 'Gmail'
  }) {
    if (!uid || !verified) throw new Error('Please sign in with a verified email.')
    const id = newId('conv')
    try {
      await setDoc(doc(db, 'conversations', id), {
        ownerId: uid,
        leadId: clip(input.leadId, 128),
        contactName: clip(input.contactName, 160),
        contactHandle: clip(input.contactHandle, 200),
        pipeline: input.pipeline,
        channel: input.channel,
        status: 'open',
        handlingMode: 'human',
        assignedTo: uid,
        lastMessage: '',
        unreadCount: 0,
        aiSummary: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      await logAudit('inbox', `Opened ${input.channel} conversation with ${input.contactName}.`)
      return id
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${id}`)
    }
  }

  async function updateConversation(
    id: string,
    patch: Partial<
      Pick<
        FirestoreConversation,
        'status' | 'handlingMode' | 'assignedTo' | 'lastMessage' | 'unreadCount' | 'aiSummary'
      >
    >,
  ) {
    try {
      await updateDoc(doc(db, 'conversations', id), { ...patch, updatedAt: serverTimestamp() })
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${id}`)
    }
  }

  async function addMessage(
    conversationId: string,
    msg: Omit<FirestoreMessage, 'id' | 'ownerId' | 'createdAt'>,
  ) {
    if (!uid || !verified) throw new Error('Please sign in with a verified email.')
    const id = newId('msg')
    try {
      await setDoc(doc(db, 'conversations', conversationId, 'messages', id), {
        ownerId: uid,
        direction: msg.direction,
        sender: clip(msg.sender, 120),
        content: clip(msg.content, 4000),
        deliveryStatus: msg.deliveryStatus,
        providerMessageId: clip(msg.providerMessageId, 200),
        failureReason: clip(msg.failureReason, 500),
        createdAt: serverTimestamp(),
      })
      if (msg.direction !== 'note') {
        await updateDoc(doc(db, 'conversations', conversationId), {
          lastMessage: clip(msg.content, 500),
          updatedAt: serverTimestamp(),
        })
      }
      return id
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${conversationId}/messages/${id}`)
    }
  }

  async function saveWorkflow(input: {
    id?: string
    name: string
    status?: 'draft' | 'active' | 'paused'
    nodesJson: string
    edgesJson: string
    nodeCount: number
  }) {
    if (!uid || !verified) throw new Error('Please sign in with a verified email.')
    const isExisting = Boolean(input.id && workflows.some((w) => w.id === input.id))
    const id = input.id || newId('wf')
    try {
      if (isExisting) {
        await updateDoc(doc(db, 'automation_workflows', id), {
          name: clip(input.name, 160),
          status: input.status ?? 'draft',
          nodesJson: clip(input.nodesJson, 30000),
          edgesJson: clip(input.edgesJson, 15000),
          nodeCount: input.nodeCount,
          updatedAt: serverTimestamp(),
        })
      } else {
        await setDoc(doc(db, 'automation_workflows', id), {
          ownerId: uid,
          name: clip(input.name, 160),
          status: 'draft',
          nodesJson: clip(input.nodesJson, 30000),
          edgesJson: clip(input.edgesJson, 15000),
          nodeCount: input.nodeCount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      }
      await logAudit('workflow', `Saved workflow "${input.name}" (${input.nodeCount} nodes).`)
      toast('Workflow saved to Firestore.')
      await refreshWorkspace()
      return id
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `automation_workflows/${id}`)
    }
  }

  async function deleteWorkflow(id: string) {
    try {
      await deleteDoc(doc(db, 'automation_workflows', id))
      await logAudit('workflow', `Deleted workflow ${id}.`)
      toast('Workflow deleted.')
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `automation_workflows/${id}`)
    }
  }

  async function saveKnowledgeDoc(input: {
    title: string
    topic: string
    content: string
    sourceName: string
    size: number
  }) {
    if (!uid || !verified) throw new Error('Please sign in with a verified email.')
    const id = newId('kb')
    try {
      await setDoc(doc(db, 'knowledge_documents', id), {
        ownerId: uid,
        title: clip(input.title, 200),
        topic: clip(input.topic, 120),
        content: clip(input.content, 20000),
        sourceName: clip(input.sourceName, 200),
        size: input.size,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      await logAudit('ai', `Added knowledge document "${input.title}" (${input.topic}).`)
      toast('Knowledge document saved to Firestore.')
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `knowledge_documents/${id}`)
    }
  }

  async function deleteKnowledgeDoc(id: string) {
    try {
      await deleteDoc(doc(db, 'knowledge_documents', id))
      await logAudit('ai', `Removed knowledge document ${id}.`)
      toast('Knowledge document removed.')
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `knowledge_documents/${id}`)
    }
  }

  async function saveAgentConfig(input: {
    name: string
    description: string
    instructions: string
    model: string
    toolsDescription: string
    enabled: boolean
  }) {
    if (!uid || !verified) throw new Error('Please sign in with a verified email.')
    const id = slugId(`${uid.slice(0, 8)}-${input.name}`)
    const existing = agentConfigs[input.name]
    try {
      if (existing) {
        await updateDoc(doc(db, 'ai_agents', existing.id), {
          description: clip(input.description, 500),
          instructions: clip(input.instructions, 4000),
          model: clip(input.model || 'gemini-helium', 80),
          toolsDescription: clip(input.toolsDescription, 500),
          enabled: input.enabled,
          updatedAt: serverTimestamp(),
        })
      } else {
        await setDoc(doc(db, 'ai_agents', id), {
          ownerId: uid,
          name: clip(input.name, 120),
          description: clip(input.description, 500),
          instructions: clip(input.instructions, 4000),
          model: clip(input.model || 'gemini-helium', 80),
          toolsDescription: clip(input.toolsDescription, 500),
          enabled: input.enabled,
          updatedAt: serverTimestamp(),
        })
      }
      await logAudit('ai', `Saved configuration for ${input.name}.`)
      toast('Agent instructions saved to Firestore.')
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `ai_agents/${id}`)
    }
  }

  async function recordAgentRun(input: {
    agentName: string
    prompt: string
    response: string
    toolsUsed: string
    model: string
    status: 'completed' | 'failed' | 'pending_approval'
  }) {
    if (!uid || !verified) return
    const id = newId('run')
    try {
      await setDoc(doc(db, 'agent_runs', id), {
        ownerId: uid,
        agentName: clip(input.agentName, 120),
        prompt: clip(input.prompt, 2000),
        response: clip(input.response, 8000),
        toolsUsed: clip(input.toolsUsed, 1000),
        model: clip(input.model, 80),
        status: input.status,
        createdAt: serverTimestamp(),
      })
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `agent_runs/${id}`)
    }
  }

  async function recordApiUsage(input: {
    provider: 'gemini' | 'places' | 'search' | 'whatsapp' | 'gmail'
    model: string
    requests: number
    inputTokens: number
    outputTokens: number
    failed: boolean
    estimated: boolean
  }) {
    if (!uid || !verified) return
    const id = newId('use')
    try {
      await setDoc(doc(db, 'api_usage', id), {
        ownerId: uid,
        provider: input.provider,
        model: clip(input.model, 80),
        requests: input.requests,
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        failed: input.failed,
        estimated: input.estimated,
        createdAt: serverTimestamp(),
      })
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `api_usage/${id}`)
    }
  }

  async function recordExportJob(format: string, count: number) {
    if (!uid || !verified) return
    const id = newId('exp')
    try {
      await setDoc(doc(db, 'exports', id), {
        ownerId: uid,
        kind: 'export',
        format: clip(format, 20),
        filename: `autotech-contacts.${format.toLowerCase()}`,
        acceptedCount: count,
        rejectedCount: 0,
        createdAt: serverTimestamp(),
      })
      await logAudit('export', `Exported ${count} contacts as ${format}.`)
      await refreshWorkspace()
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `exports/${id}`)
    }
  }

  return (
    <StoreContext.Provider
      value={{
        leads,
        campaigns,
        conversations,
        agentConfigs,
        agentRuns,
        workflows,
        docs,
        apiUsage,
        approvals,
        auditLogs,
        dataJobs,
        loadingData,
        notice,
        toast,
        dark,
        setDark,
        refreshWorkspace,
        saveLead,
        deleteLead,
        batchImportLeads,
        recordConsent,
        saveCampaign,
        requestCampaignApproval,
        decideApproval,
        createConversation,
        updateConversation,
        addMessage,
        saveWorkflow,
        deleteWorkflow,
        saveKnowledgeDoc,
        deleteKnowledgeDoc,
        saveAgentConfig,
        recordAgentRun,
        recordApiUsage,
        recordExportJob,
        logAudit,
      }}
    >
      {children}
    </StoreContext.Provider>
  )
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}
