# AutoTech ResQ Growth OS — Security Specification

## 1. Data Invariants

1. **Identity & Privilege Separation**: A newly registered user can only create `/users/{uid}` with `role == 'viewer'` (except the bootstrapped admin email `onajitepeter3@gmail.com` when `email_verified == true`). Only existing admins can create `/admins/{uid}` or promote user roles.
2. **PII Isolation**: User email and phone are stored in `/users/{uid}/private/info`, accessible only to the owning user or an admin.
3. **Owner Scoping & Admin Escape Hatch**: Every workspace collection (`acquisition_leads`, `campaigns`, `conversations`, `contact_consents`, `suppression_list`, `ai_agents`, `agent_runs`, `automation_workflows`, `knowledge_documents`, `integrations`, `api_usage`, `approvals`, `audit_logs`, `imports`, `exports`) requires `ownerId == request.auth.uid` on create, enforces `ownerId` immutability on update, and restricts `list`/`get` to `isAdmin() || resource.data.ownerId == request.auth.uid`.
4. **Master Gate for Subcollections**: Messages under `/conversations/{conversationId}/messages/{messageId}` check the parent conversation document via `get()` before granting access.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on update.
6. **Strict Schema Enforcement**: Every write calls an `isValid*` helper checking `hasAll`, `hasOnly`, data types, and explicit `.size()` boundaries.
7. **Consent & Secret Separation**: No secret API keys, Meta tokens, or OAuth refresh tokens are stored in Firestore client-accessible collections. Only server-side environment variables hold provider secrets.
8. **Audit Log Immutability**: `/audit_logs/{logId}` documents cannot be updated or deleted by client SDKs.

## 2. "Dirty Dozen" Attack Payloads (Must All Return PERMISSION_DENIED)

1. Self-assigned admin: `POST /users/attacker { uid: "attacker", displayName: "Eve", role: "admin", createdAt: NOW, updatedAt: NOW }`
2. Unverified email spoof: `POST /users/spoof` with `email: "onajitepeter3@gmail.com"` and `email_verified: false`
3. Shadow ghost field on lead: `POST /acquisition_leads/l1 { ...validLead, isSuperVerified: true }`
4. Owner spoofing on lead: `POST /acquisition_leads/l2 { ...validLead, ownerId: "other-uid" }`
5. Oversized poisoned ID: `PUT /acquisition_leads/<200-char-id>`
6. Client-forged timestamp: `POST /campaigns/c1 { ...validCampaign, createdAt: "2020-01-01T00:00:00Z" }`
7. Value poisoning on update: `PATCH /campaigns/c1 { status: 999999, updatedAt: NOW }`
8. Terminal audit log tampering: `DELETE /audit_logs/log1`
9. Cross-user PII read: `GET /users/victim/private/info` as non-admin `attacker`
10. Cross-user lead listing: `LIST /acquisition_leads` without `where('ownerId', '==', uid)` as non-admin
11. Orphaned conversation message: `POST /conversations/nonexistent/messages/m1 { ... }`
12. Role escalation via profile update: `PATCH /users/attacker { role: "admin", updatedAt: NOW }`
