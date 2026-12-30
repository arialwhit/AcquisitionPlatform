export type Kind = 'Mechanic' | 'Customer'
export type Lead = { id: string; name: string; business: string; phone: string; email: string; city: string; specialty: string; kind: Kind; status: string; notes: string; tags: string; owner: string; created: string }
export type Campaign = { id: string; name: string; objective: string; audience: Kind; location: string; source: string; segment: string; channel: string; message: string; attachment: string; followup: string; start: string; limit: string; schedule: string; agent: string; approval: string }
export const mechanicStages = ['New','Discovered','Qualified','Permission confirmed','Campaign eligible','Contacted','Interested','Onboarding','Registered','Verification pending','Verified','Activated']
export const customerStages = ['New','Qualified','Permission confirmed','Contacted','Interested','App registration','First service request','Active customer']
export const exceptions = ['Not interested','Unresponsive','Invalid contact','Duplicate','Opted out','Needs human assistance']
export const stagesFor = (kind: Kind) => [...(kind === 'Mechanic' ? mechanicStages : customerStages), ...exceptions]
export const normalizePhone = (input: string) => {
  const value = input.replace(/[\s().-]/g,'').replace(/^00/,'+')
  if (/^0[789]\d{9}$/.test(value)) return '+234' + value.slice(1)
  if (/^[789]\d{9}$/.test(value)) return '+234' + value
  if (/^234[789]\d{9}$/.test(value)) return '+' + value
  if (value.startsWith('+234')) return /^\+234[789]\d{9}$/.test(value) ? value : ''
  return /^\+[1-9]\d{7,14}$/.test(value) ? value : ''
}
export const leadFields = {name:'Full name', business:'Business name', phone:'Phone', email:'Email', city:'City', specialty:'Specialty', notes:'Internal notes', tags:'Tags', owner:'Assigned to'}
export type LeadField = keyof typeof leadFields
export const leadKeys = Object.keys(leadFields) as LeadField[]
export const blankLead = (kind: Kind): Lead => ({id:crypto.randomUUID(),name:'',business:'',phone:'',email:'',city:'',specialty:'',notes:'',tags:'',owner:'',kind,status:'New',created:new Date().toISOString()})
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false
  const finish = () => { row.push(cell); if(row.some(value=>value.trim())) rows.push(row); row=[];cell='' }
  text = text.replace(/^\uFEFF/,'')
  for(let i=0;i<text.length;i++){
    const char=text[i]
    if(char==='"' && quoted && text[i+1]==='"'){cell+='"';i++}
    else if(char==='"' && (quoted || !cell)) quoted=!quoted
    else if(!quoted && char===','){row.push(cell);cell=''}
    else if(!quoted && (char==='\n'||char==='\r')){finish();if(char==='\r'&&text[i+1]==='\n')i++}
    else cell+=char
  }
  if(quoted) throw new Error('A CSV field has an unclosed quote.')
  finish()
  return rows
}
export function validateLead(lead: Lead, contacts: Lead[]) {
  if(!lead.name.trim() && !lead.business.trim()) return 'Add a name or business name.'
  if(!lead.phone.trim() && !lead.email.trim()) return 'Add a phone number or email.'
  if(lead.phone && !normalizePhone(lead.phone)) return 'Invalid phone number.'
  if(lead.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) return 'Invalid email address.'
  if(lead.phone && contacts.some(x=>x.id!==lead.id && x.phone===normalizePhone(lead.phone))) return 'Duplicate phone number; review before merging.'
  if(lead.email && contacts.some(x=>x.id!==lead.id && x.email.toLowerCase()===lead.email.toLowerCase())) return 'Possible duplicate email; review before merging.'
  return ''
}
export const csvCell = (value: string) => `"${(/^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value).replaceAll('"','""')}"`
export function download(name: string, data: string, type: string) {
  const url=URL.createObjectURL(new Blob([data],{type})); const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export const providers = [
  ['WhatsApp Business','Official Meta Cloud API','Messaging'],['Gmail','Google OAuth and Gmail API','Messaging'],
  ['Google Gemini','Model access and function calling','AI'],['Google Maps / Places','Business and location discovery','Discovery'],
  ['Google Search grounding','Source-backed prospect research','Discovery'],['Firebase','AutoTech ResQ application events','Platform'],
  ['n8n','Workflow execution and scheduling','Automation'],['CRM integrations','External CRM connectors','Platform'],
]
export const agents = [
  ['Lead Research Agent','Discover prospects and verify public business sources.'],['Data Management Agent','Normalize contact details and flag duplicates.'],
  ['Qualification Agent','Assess relevance and explain lead scores.'],['Campaign Agent','Prepare outreach copy and audience previews.'],
  ['WhatsApp Conversation Agent','Handle eligible conversations and escalate to a person.'],['Email Agent','Draft replies and maintain email context.'],
  ['Mechanic Onboarding Agent','Guide providers through registration and verification.'],['Customer Support Agent','Answer service enquiries and escalate issues.'],
  ['Follow-up Agent','Identify follow-ups while respecting consent and service windows.'],['Analytics Agent','Summarize acquisition and conversion trends.'],
]
