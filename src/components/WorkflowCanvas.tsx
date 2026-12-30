import { useCallback, useEffect, useState } from 'react'
import {
  addEdge,
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react'
import { btn, buttonIcon, card, field, primary } from './ui'

export const WORKFLOW_NODE_TYPES = [
  'Start trigger',
  'New lead discovered',
  'New lead imported',
  'Contact qualified',
  'Consent confirmed',
  'Campaign approved',
  'WhatsApp message received',
  'Gmail message received',
  'Message delivered',
  'Message failed',
  'Lead interested',
  'Lead registered',
  'Mechanic verified',
  'Delay',
  'Condition',
  'AI agent',
  'Send WhatsApp template',
  'Send eligible WhatsApp reply',
  'Send email',
  'Update CRM record',
  'Assign administrator',
  'Create follow-up',
  'Request human approval',
  'Export report',
  'End workflow',
]

export const WORKFLOW_TEMPLATES: Record<string, string[]> = {
  'Mechanic acquisition': [
    'New lead discovered',
    'Contact qualified',
    'Consent confirmed',
    'Request human approval',
    'Send WhatsApp template',
    'AI agent',
    'Lead registered',
    'Mechanic verified',
    'Update CRM record',
    'End workflow',
  ],
  'Customer acquisition': [
    'New lead imported',
    'Consent confirmed',
    'Request human approval',
    'Send email',
    'AI agent',
    'Lead registered',
    'End workflow',
  ],
  'Mechanic follow-up': [
    'Lead interested',
    'Consent confirmed',
    'Condition',
    'Create follow-up',
    'Update CRM record',
    'End workflow',
  ],
  'Inbound conversation': [
    'WhatsApp message received',
    'AI agent',
    'Condition',
    'Send eligible WhatsApp reply',
    'Update CRM record',
    'End workflow',
  ],
  'Registration conversion': [
    'Lead registered',
    'Update CRM record',
    'Assign administrator',
    'Mechanic verified',
    'End workflow',
  ],
}

export function buildTemplateGraph(titles: string[]): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = titles.map((label, i) => ({
    id: `n-${i + 1}`,
    position: { x: 80 + (i % 3) * 260, y: 60 + Math.floor(i / 3) * 120 },
    data: { label },
    style: {
      background: 'var(--surface)',
      color: 'var(--ink)',
      border: '1.5px solid var(--rule)',
      borderRadius: 10,
      padding: '10px 14px',
      fontSize: 13,
      fontWeight: 700,
      minWidth: 185,
    },
  }))
  const edges: Edge[] = titles.slice(1).map((_, i) => ({
    id: `e-${i + 1}-${i + 2}`,
    source: `n-${i + 1}`,
    target: `n-${i + 2}`,
    animated: true,
    style: { stroke: '#e88a2c', strokeWidth: 2 },
  }))
  return { nodes, edges }
}

export function WorkflowCanvasEditor({
  initialName,
  initialNodes,
  initialEdges,
  onClose,
  onSave,
}: {
  initialName: string
  initialNodes: Node[]
  initialEdges: Edge[]
  onClose: () => void
  onSave: (name: string, nodes: Node[], edges: Edge[]) => Promise<void>
}) {
  const [name, setName] = useState(initialName)
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges)
  const [selectedType, setSelectedType] = useState(WORKFLOW_NODE_TYPES[0])
  const [checkMsg, setCheckMsg] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setNodes(initialNodes)
    setEdges(initialEdges)
    setName(initialName)
  }, [initialName, initialNodes, initialEdges, setNodes, setEdges])

  const onConnect = useCallback(
    (conn: Connection) =>
      setEdges((eds) =>
        addEdge({ ...conn, animated: true, style: { stroke: '#e88a2c', strokeWidth: 2 } }, eds),
      ),
    [setEdges],
  )

  function addNode() {
    if (nodes.length >= 60) return
    const id = `n-${Date.now()}`
    setNodes((ns) => [
      ...ns,
      {
        id,
        position: { x: 100 + (ns.length % 4) * 60, y: 100 + ns.length * 40 },
        data: { label: selectedType },
        style: {
          background: 'var(--surface)',
          color: 'var(--ink)',
          border: '1.5px solid var(--rule)',
          borderRadius: 10,
          padding: '10px 14px',
          fontSize: 13,
          fontWeight: 700,
          minWidth: 185,
        },
      },
    ])
    setCheckMsg('')
  }

  function validateStructure() {
    if (!nodes.length) {
      setCheckMsg('Add at least one trigger node.')
      return
    }
    const adj = new Map<string, string[]>()
    edges.forEach((e) => {
      const list = adj.get(e.source) ?? []
      list.push(e.target)
      adj.set(e.source, list)
    })
    const seen = new Set<string>()
    const path = new Set<string>()
    let cycle = false
    const visit = (id: string) => {
      if (path.has(id)) {
        cycle = true
        return
      }
      if (seen.has(id)) return
      seen.add(id)
      path.add(id)
      for (const next of adj.get(id) ?? []) visit(next)
      path.delete(id)
    }
    visit(nodes[0].id)
    if (cycle) setCheckMsg('A connection creates a cycle. Remove the loop before activating.')
    else if (seen.size !== nodes.length) {
      setCheckMsg(`${nodes.length - seen.size} node(s) cannot be reached from the starting node.`)
    } else {
      setCheckMsg('Valid DAG structure. All nodes are reachable from the trigger node.')
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
      <section className={`${card} overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-rule p-3">
          <button className={buttonIcon} onClick={onClose} aria-label="Close editor">
            <ArrowLeft size={18} />
          </button>
          <input
            aria-label="Workflow name"
            className={`${field} min-w-0 grow basis-40`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className={btn} onClick={validateStructure}>
            Validate structure
          </button>
          <button
            className={primary}
            disabled={!name.trim() || saving}
            onClick={async () => {
              setSaving(true)
              try {
                await onSave(name.trim(), nodes, edges)
              } finally {
                setSaving(false)
              }
            }}
          >
            <Save size={16} /> {saving ? 'Saving…' : 'Save to Firestore'}
          </button>
        </div>
        {checkMsg && (
          <p role="status" className="border-b border-rule bg-soft px-4 py-2.5 text-sm font-medium">
            {checkMsg}
          </p>
        )}
        <div className="h-[520px] w-full bg-canvas">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            fitView
          >
            <Background gap={18} size={1} />
            <Controls />
            <MiniMap />
          </ReactFlow>
        </div>
      </section>

      <aside className={`${card} space-y-3 self-start p-4`}>
        <h2 className="font-extrabold">Node library</h2>
        <select
          aria-label="Node type"
          className={field}
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
        >
          {WORKFLOW_NODE_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button className={`${btn} w-full`} onClick={addNode} disabled={nodes.length >= 60}>
          <Plus size={16} /> Add node
        </button>
        <p className="text-xs leading-relaxed text-muted">
          Drag nodes to reposition and drag from a bottom handle to another node’s top handle to connect.
        </p>
        <div className="border-t border-rule pt-3">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-muted">
            <span>Nodes ({nodes.length})</span>
            <button
              className="inline-flex items-center gap-1 text-red-600 hover:underline dark:text-red-400"
              onClick={() => {
                setNodes([])
                setEdges([])
              }}
            >
              <Trash2 size={13} /> Clear
            </button>
          </div>
          <p className="mt-1 text-xs text-muted">{edges.length} connection(s)</p>
        </div>
      </aside>
    </div>
  )
}
