import type { Kind } from '../workspace'

export type PermissionStatus = 'unknown' | 'granted' | 'denied' | 'opted_out'
export type Confidence = 'verified' | 'inferred' | 'manual' | 'imported'

export interface FirestoreLead {
  id: string
  ownerId: string
  kind: Kind
  status: string
  name: string
  business: string
  phone: string
  whatsapp: string
  email: string
  city: string
  state: string
  address: string
  specialty: string
  website: string
  source: string
  sourceUrl: string
  confidence: Confidence
  permissionStatus: PermissionStatus
  permissionEvidence: string
  notes: string
  tags: string
  assignedTo: string
  vehicleMake: string
  vehicleModel: string
  vehicleYear: string
  experienceYears: string
  createdAt?: string
  updatedAt?: string
}

export interface FirestoreCampaign {
  id: string
  ownerId: string
  name: string
  objective: string
  audience: Kind
  location: string
  source: string
  segment: string
  channel: 'WhatsApp' | 'Gmail' | 'WhatsApp and Gmail'
  message: string
  attachment: string
  followup: string
  start: string
  limit: string
  schedule: string
  agent: string
  status: 'Draft' | 'Awaiting approval' | 'Approved' | 'Scheduled' | 'Running' | 'Paused' | 'Completed' | 'Cancelled' | 'Failed'
  approvedBy?: string
  createdAt?: string
  updatedAt?: string
}

export interface FirestoreConversation {
  id: string
  ownerId: string
  leadId: string
  contactName: string
  contactHandle: string
  pipeline: Kind
  channel: 'WhatsApp' | 'Gmail'
  status: 'open' | 'pending' | 'needs_attention' | 'resolved'
  handlingMode: 'ai' | 'human'
  assignedTo: string
  lastMessage: string
  unreadCount: number
  aiSummary: string
  createdAt?: string
  updatedAt?: string
}

export interface FirestoreMessage {
  id: string
  ownerId: string
  direction: 'inbound' | 'outbound' | 'note'
  sender: string
  content: string
  deliveryStatus: 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'draft' | 'note'
  providerMessageId?: string
  failureReason?: string
  createdAt?: string
}

export interface FirestoreAgentConfig {
  id: string
  ownerId: string
  name: string
  description: string
  instructions: string
  model: string
  toolsDescription: string
  enabled: boolean
  updatedAt?: string
}

export interface FirestoreAgentRun {
  id: string
  ownerId: string
  agentName: string
  prompt: string
  response: string
  toolsUsed: string
  model: string
  status: 'completed' | 'failed' | 'pending_approval'
  createdAt?: string
}

export interface FirestoreWorkflow {
  id: string
  ownerId: string
  name: string
  status: 'draft' | 'active' | 'paused'
  nodesJson: string
  edgesJson: string
  nodeCount: number
  createdAt?: string
  updatedAt?: string
}

export interface FirestoreKnowledgeDoc {
  id: string
  ownerId: string
  title: string
  topic: string
  content: string
  sourceName: string
  size: number
  createdAt?: string
  updatedAt?: string
}

export interface FirestoreApiUsage {
  id: string
  ownerId: string
  provider: 'gemini' | 'places' | 'search' | 'whatsapp' | 'gmail'
  model: string
  requests: number
  inputTokens: number
  outputTokens: number
  failed: boolean
  estimated: boolean
  createdAt?: string
}

export interface FirestoreApproval {
  id: string
  ownerId: string
  kind: 'campaign_launch' | 'sequence_activation' | 'limit_change' | 'template_approval' | 'agent_external' | 'data_export'
  targetId: string
  summary: string
  status: 'pending' | 'approved' | 'rejected'
  decidedBy?: string
  createdAt?: string
  updatedAt?: string
}

export interface FirestoreAuditLog {
  id: string
  ownerId: string
  category: 'crm' | 'import' | 'export' | 'campaign' | 'ai' | 'workflow' | 'inbox' | 'approval' | 'auth' | 'integration'
  text: string
  createdAt?: string
}

export interface FirestoreDataJob {
  id: string
  ownerId: string
  kind: 'import' | 'export'
  format: string
  filename: string
  acceptedCount: number
  rejectedCount: number
  createdAt?: string
}

export function tsToIso(value: unknown): string {
  if (!value) return new Date().toISOString()
  if (typeof value === 'string') return value
  if (typeof value === 'object' && 'toDate' in value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString()
  }
  return new Date().toISOString()
}

export function clip(value: string | undefined, max: number): string {
  return String(value ?? '').slice(0, max)
}

export function slugId(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120)
  return cleaned || `item-${Date.now()}`
}
