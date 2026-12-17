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
- ₹0 additional spend is a hard constraint: prefer free/open-source and self-hostable options. Verify free-tier quotas and limitations; no paid service, upgrade, usage-based API, hosting, TURN relay, monitoring tool or protocol/library licence commitment without explicit approval. If a requirement cannot be delivered safely for free, document the blocker and best free alternative before proceeding.
- Never run tests, seeds, migrations or destructive SQL against production. Use local Supabase or a separate disposable staging project with synthetic data only.
- A production backup and a successful restore rehearsal are mandatory before the first production migration. A database-only backup is not sufficient if Storage objects are in scope.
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
- Determine whether calling is live on any Vercel Production or Preview deployment. If exposed, disable/rollback it until its security gate passes.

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


### 1.6 Security requirements SEC-2 through SEC-6
- **SEC-2 — input and output validation:** inventory every client-to-database/RPC/Storage boundary; validate shape, length, type, ownership and allowed transitions server-side. Treat client validation as UX only. Add negative tests for malformed and cross-tenant input.
- **SEC-3 — transport and browser security:** verify HTTPS on all deployments; add and test an appropriate Content-Security-Policy, HSTS, frame/content-type/referrer/permissions headers, and explicit CORS/redirect allowlists. Avoid unsafe inline script exceptions where possible.
- **SEC-4 — secret handling:** scan the full reachable Git history and current files for Supabase service_role, database passwords, JWT signing secrets and provider credentials. Confirm only the publishable/anon key is shipped to the browser. If a privileged key was ever committed, rotate it; deleting the file alone is insufficient.
- **SEC-5 — abuse controls:** add server-side rate limits and quotas for sign-in/recovery, profile search, friend requests, message sends, uploads, status creation, group invites and call setup. Prefer free PostgreSQL-based counters/limits or existing free-tier controls before introducing paid infrastructure.
- **SEC-6 — logging:** define structured, redacted logs. Never log message content, access/refresh tokens, signed media URLs, private keys or sensitive profile data. Add tests/checks for redaction and safe error responses.

### 1.7 Supabase security review (mandatory gate)
- Enumerate every public table, view, function, trigger, publication and Storage bucket in the live project; compare it with tracked SQL and record drift.
- Verify RLS is enabled on every exposed table. For each table, inspect every policy by role and operation (SELECT/INSERT/UPDATE/DELETE), including USING and WITH CHECK. A table being RLS-enabled is not sufficient if its policies are overly broad.
- Enumerate every Storage bucket, including buckets not represented in the repo. Confirm private-by-default for chat/status/call data, object-path ownership checks on writes, membership checks on reads, and no unintended public bucket or broad storage.objects policy.
- Review every SECURITY DEFINER function: set a fixed safe search_path (prefer SET search_path = '' and schema-qualify referenced objects); explicitly check auth.uid() is non-null and matches the acting user; validate all supplied IDs/roles/ownership; grant EXECUTE only to required roles; prevent caller-controlled object shadowing. Record function owner and whether elevated privileges are necessary.
- Verify all Realtime topics carrying user or call data are private, with matching realtime.messages authorization policies for subscription and send. Do not treat a client-generated topic name as authorization. Check participant/tenant identity inside policies. Public channels are allowed only for explicitly non-sensitive events with a documented rationale.
- Search current files and full Git history for service_role keys and other secrets. Confirm no service_role key is referenced by Vite/client code, exposed in VITE_*, committed, or included in deployment build output. If exposure is found or suspected, stop, rotate/revoke the key, review logs, and assess incident scope before continuing.
- Produce a table-by-table, bucket-by-bucket and function-by-function review with test evidence. No production tests: use a local isolated Supabase stack or a separate disposable staging project with synthetic accounts and data.

### 1.8 Production backup and restore gate — before the first migration
- Before any migration, schema mutation, policy change or data backfill, take a verified production backup using the available free/export mechanism for the current Supabase plan (database dump plus separate Storage object inventory/data backup where applicable).
- Store backup artifacts outside the production project with restricted access; never commit them or place secrets in the repository.
- Restore the backup into a separate local or disposable staging Supabase environment. Verify schema, row counts/checksums for critical tables, object counts/representative media retrieval, functions, triggers, policies and Realtime publication configuration.
- Record backup timestamp, method, restore target, verification evidence, known omissions, and achievable RPO/RTO.
- If the current free plan does not provide automated backups/PITR, use a documented free manual export/pg_dump plus Storage export process. If reliable Storage export or restore cannot be achieved for free, disclose that blocker and stop before migration; do not imply a database-only dump protects uploaded media.
- No tests, migrations, destructive SQL, policy experiments or seed data against production. Production is read-only during Phase 1.1; all tests run against local/disposable staging with synthetic data only.
- Migration approval requires a successful restore rehearsal first. A backup file existing without a tested restore is not a pass.

**Exit criteria:** ARC-7, SEC-1–SEC-6 review, Supabase table/bucket/function/Realtime audit, secret-history review, backup-and-restore rehearsal, DB migration workflow and DEV-2 are materially improved; production schema is reconciled; no critical authorization bypass remains in isolated tests.


## Phase 2 — Reliable 1:1 chat

**Mandatory prerequisite:** before Phase 2 implementation begins, complete and review `docs/ADR-001-message-device-schema-for-e2ee.md`. Phase 2's message identity, sequence and delivery schema must be compatible with the approved device/envelope model. Do not implement a message schema that assumes plaintext-only message bodies or one account equals one device.

### 2.1 Message identity and ordering
- Follow the approved schema compatibility constraints in ADR-001. Keep message transport metadata separate from encrypted payload bytes/envelopes; do not store plaintext-dependent search/index assumptions in core message identity.
- Make sender identity device-aware while retaining stable account/conversation membership references.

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

The schema direction is constrained by ADR-001, which must be accepted before Phase 2. Phase 3 chooses and implements a reviewed protocol; the ADR does not itself claim E2EE.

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

## Calling status and release gate

Calling code is present on `feature/audio-video-calling`; it is absent from the inspected `main` tree. The repository alone cannot prove which Vercel deployment is currently serving which branch, so calling's production availability is **unverified**, not confirmed live and not confirmed globally disabled. Phase 1.1 must inspect Vercel Production and Preview deployments. If any public deployment currently exposes calling, disable the call entry points/global call manager or roll that deployment back until participant-only authorization, private Realtime channels, call lifecycle/expiry, abuse controls and two-account tests pass. Do not expose it based only on UI hiding.

## Deferred work

Voice/video calling, TURN infrastructure, payments, public discovery feeds and AI features remain deferred until Phases 1–8 are sufficiently solid, matching section 18 of the specification. The existing calling branch is preserved; this plan does not delete it. Calling will be re-evaluated after foundational delivery and authorization/sync guarantees.

## First proposed task after approval

Start with **Phase 1.1 — Reconcile current deployment and schema**. It is a read-only investigation first, especially important because several client RPC calls are not present in the tracked SQL bootstrap and the live Supabase project may contain manually applied migrations.

## Approval gate

No implementation work beyond this audit/plan documentation should start until the owner approves this plan.
