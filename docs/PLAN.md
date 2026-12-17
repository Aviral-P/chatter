# Implementation Plan

**Repository:** `Aviral-P/chatter`  
**Branch audited:** `feature/audio-video-calling`  
**Baseline commit:** `84a558f26b58899e5615bc76becdf30d04fd51fd`  
**Status:** Proposal — waiting for owner approval. No product code or database changes are included in this plan commit.

## Working rules

- Follow the production specification in the supplied `Chat App: Production Engineering Specification`.
- Work in the listed phase order. Do not jump to voice/video calls, AI features, payments or feed features before the foundation is accepted.
- One requirement group per task/PR-sized change. Keep existing React + TypeScript + Vite + Supabase stack unless a documented ADR demonstrates it blocks a requirement.
- Before every schema change, inspect the live schema and deployed RPCs/policies. Never run destructive SQL or a broad bootstrap script against production.
- No new dependency, paid service, destructive migration or protocol/library licence commitment without explicit approval.
- A requirement becomes DONE only after end-to-end implementation and a passing test actually run.
- After each task, report changes, exact verification, remaining gaps and any migration/deployment action.
- Keep secrets, message bodies, tokens and cryptographic material out of logs.

## Phase 1 — Foundation

**Goal:** Establish trustworthy architecture, schema ownership, auth boundaries, authorization tests and CI before expanding features.

### 1.1 Reconcile current deployment and schema
- Inventory all tracked branches and identify the release branch.
- Compare `supabase/schema.sql` with the live Supabase schema, functions, triggers, policies, publication membership and Storage policies.
- Specifically reconcile the RPCs referenced by `src/App.tsx` (group management, disappearing messages, read/view receipts) that are absent from the tracked bootstrap SQL.
- Record Vercel projects/environments and Supabase Auth/Storage/Realtime settings without exposing secrets.
- Output: schema/deployment reconciliation notes and a safe migration baseline.

### 1.2 Architecture and ADRs
- Create `docs/ARCHITECTURE.md`: modular monolith boundaries (auth, users, messaging, media, stories, notifications, moderation), current Supabase-managed topology, trust boundaries and data flows.
- Create ADRs for current transport, database/source of truth, delivery guarantees and E2EE protocol decision process.
- State initial capacity assumptions and likely first bottleneck.
- Keep the current stack initially; document trade-offs before proposing separate gateway/worker infrastructure.

### 1.3 Schema and migration foundation
- Establish versioned, ordered migrations with expand/backfill/contract conventions.
- Add/verify database constraints and indexes for current invariants.
- Define the migration policy for local, staging and production.
- Do not yet introduce a destructive rewrite of the existing message model.

### 1.4 Authentication/session review
- Verify Supabase Auth password hashing/session settings and document what is provider-managed vs app-managed.
- Threat-model browser token persistence and decide whether a BFF/HttpOnly-cookie architecture is required.
- Add account-enumeration and username-normalization protections.
- Define device/session inventory and revocation design.
- Add tests for auth and session edge cases before claiming AUTH requirements done.

### 1.5 Authorization and CI
- Build a cross-account authorization matrix: user B attempts to access A's conversations, messages, media, statuses, memberships and call records.
- Add real-Postgres integration tests for RLS/RPC/storage policies.
- Extend CI to run formatting/lint, TypeScript/build, tests and dependency/secret scans.
- Add a minimal local test setup and safe development seed data.
- Output: passing baseline test suite and CI gate.

**Exit criteria:** ARC-7, core SEC-1 coverage, DB migration workflow and DEV-2 are materially improved; production schema is reconciled; no critical authorization bypass remains in tested paths.

## Phase 2 — Reliable 1:1 chat

### 2.1 Message identity and ordering
- Add client-generated `client_message_id` and unique sender-device/idempotency constraint.
- Add a concurrency-safe per-conversation sequence allocator and `seq` index.
- Make server sequence the authoritative order; retain UTC timestamps for display/audit only.

### 2.2 Delivery state machine
- Define pending, sent, delivered, read and failed transitions.
- Implement application-level per-device delivery ACKs; a successful Realtime/socket publish is not a delivery receipt.
- Make transitions monotonic and idempotent.

### 2.3 Sync and offline queue
- Add durable client-side storage for messages/drafts/outgoing queue (evaluate IndexedDB without adding dependencies prematurely).
- Retry pending messages in order after reconnect/restart.
- Sync from per-conversation sequence cursor and detect/fill gaps.
- Ensure server/Postgres remains source of truth.

### 2.4 Read receipts, pagination and UX correctness
- Replace timestamp-only read watermark with last-read sequence per member/device as appropriate.
- Use cursor pagination on `seq`; preserve scroll position and avoid OFFSET.
- Add date separators, unread divider, grouped bubbles, IME-safe composer, draft persistence and conditional autoscroll/new-message affordance.
- Add duplicate-send, lost-ACK, offline/reconnect and two-client tests.

**Exit criteria:** two real accounts can message online/offline, retry without duplicates, reconnect without gaps, and see correct monotonic receipts on multiple devices.

## Phase 3 — E2EE and multi-device

### 3.1 Threat model and protocol decision
- Write `docs/THREAT_MODEL.md`.
- Compare audited Signal/MLS options, official support, platform coverage and licence constraints.
- Present an ADR and obtain approval before selecting a dependency/protocol.

### 3.2 Device identity and key lifecycle
- Generate device keys client-side; private keys never reach server/logs.
- Design device registration, prekey publication/atomic claim/replenishment and revocation.
- Encrypt messages for each recipient device and sender's other devices.

### 3.3 Ratchet and recovery
- Implement protocol state transactions and bounded skipped-key storage.
- Test duplicates, out-of-order delivery, crashes mid-decrypt and key exhaustion.
- Define new-device history transfer and opt-in encrypted backups.
- Add safety-number/QR verification and key-change warnings.
- Design group key rotation before treating group chat as E2EE.

**Exit criteria:** protocol review and adversarial tests pass; UI makes E2EE limitations and new-device history behaviour clear.

## Phase 4 — Encrypted media and push

- Encrypt media client-side using per-file random keys; place keys and ciphertext hashes only inside encrypted messages.
- Strip EXIF/GPS before encryption.
- Implement private storage upload/download authorization, short-lived scoped upload/download URLs, resumability, progress/cancel and orphan cleanup.
- Add push token lifecycle; payloads contain no plaintext message content; fetch/decrypt on device.
- Test unauthorized media access, token invalidation/logout and upload/download failure recovery.

**Exit criteria:** media and notifications do not expose plaintext or bypass conversation/device authorization.

## Phase 5 — Groups

- Reconcile and move all group operations to server-authoritative RPC/API logic.
- Enforce owner/admin/member roles for add/remove/rename/settings.
- Enforce no pre-join history for new members and immediate access removal.
- Handle last-admin leaving, concurrent admin actions, and removal during send.
- Add random, expiring, revocable, rate-limited invite links and privacy settings.
- Enforce group-size limit server-side and load test it.
- With E2EE, rotate group keys on membership changes.

**Exit criteria:** group invariants are enforced by the server and tested under concurrency.

## Phase 6 — Disappearing messages, snaps, stories

- Specify expiry semantics for each message mode and enforce server-side for online/offline devices.
- Add purge jobs and media/cache cleanup.
- Implement view-once as atomic per-recipient claim; failed download must not consume it.
- Delete snap blobs after all recipients view or expiry.
- Keep story expiry query-time authoritative and purge later.
- Re-check audience/block/friendship at read time; restrict viewer lists to author.
- Be explicit that screenshots/second-camera capture cannot be fully prevented on web.

**Exit criteria:** multi-device race tests prove one-time viewing and expiry semantics.

## Phase 7 — Safety, privacy controls, account deletion

- Implement block enforcement across messages, calls, stories, presence and profile updates.
- Add privacy controls for last seen, online, profile, read receipts, story audience and discoverability.
- Add stranger message requests and no media auto-download for unknown senders.
- Add report-user/message flows and least-privilege moderation tools.
- Implement account deletion and data export; document retention, backups and copies already delivered to other devices.
- Add anti-spam/rate limiting and append-only moderation audit logs.
- Build legal hooks only with human legal review; do not label the app compliant.

**Exit criteria:** safety and privacy rules are enforced server-side and have cross-account tests.

## Phase 8 — Hardening

- Add structured redacted logs, request IDs, metrics, tracing and alerts.
- Add timeouts, idempotent retries, dead-letter handling and graceful degradation.
- Add health/readiness and graceful shutdown for any server processes.
- Run k6 load tests including mass reconnect; publish bottlenecks and measured latency.
- Configure backups and perform a restore drill; state RPO/RTO.
- Complete dependency/secret scanning, security runbook and external security review.
- Revisit partitioning/archive only after real measurements.

**Exit criteria:** operational evidence supports the stated capacity and recovery goals.

## Deferred work

Voice/video calling, TURN infrastructure, payments, public discovery feeds and AI features remain deferred until Phases 1–8 are sufficiently solid, matching section 18 of the specification. The existing calling branch is preserved; this plan does not delete it. Calling will be re-evaluated after foundational delivery and authorization/sync guarantees.

## First proposed task after approval

Start with **Phase 1.1 — Reconcile current deployment and schema**. It is a read-only investigation first, especially important because several client RPC calls are not present in the tracked SQL bootstrap and the live Supabase project may contain manually applied migrations.

## Approval gate

No implementation work beyond this audit/plan documentation should start until the owner approves this plan.
