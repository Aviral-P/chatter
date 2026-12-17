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


## ₹0 operating envelope and official service limits

**Checked:** 2026-12-17. Limits below are the values published on the linked official pages on this date; providers can change them. The budget is ₹0 total incremental spend. No paid upgrade, usage-based overage, auto-top-up, custom domain purchase, or paid add-on may be enabled for Chatter. Free-tier restriction, pausing and lack of SLA must be treated as real availability risks.

### Service-by-service free-tier and billing register

| Service / purpose | Free allowance / limit checked 2026-12-17 | What happens at/after limit | Can it bill automatically? | Plan decision / official source |
|---|---|---|---|---|
| Supabase Postgres | 500 MB per project; shared compute; 50,000 MAU on Free | Free-plan excess can trigger Fair Use restrictions, including read-only database or API restrictions. | **No Free-plan overage billing.** A paid upgrade is a separate action. | Internal warning at 400 MB; stop nonessential writes at 450 MB. [Pricing](https://supabase.com/pricing) · [Billing FAQ](https://supabase.com/docs/guides/platform/billing-faq) |
| Supabase Storage | 1 GB stored; maximum file upload size 50 MB on Free | Free quota excess can trigger a notice/grace period and restrict uploads/downloads (HTTP 402) until usage falls or quota resets. | **No Free-plan overage billing.** | App target 800 MB; global upload stop at 900 MB. [Pricing](https://supabase.com/pricing) · [Storage usage](https://supabase.com/docs/guides/platform/manage-your-usage/storage-size) |
| Supabase egress (DB, Auth, Storage, Functions) | 5 GB uncached + 5 GB cached per organization/month, shared across projects/services | Warning/grace period, then API restrictions (HTTP 402) may apply until reset or usage is reduced. | **No Free-plan egress overage billing.** | Alert at 3 GB estimated total; restrict nonessential media at 4 GB. [Egress guide](https://supabase.com/docs/guides/platform/manage-your-usage/egress) · [Over-quota behaviour](https://supabase.com/kb/faqs/platform/exceed-egress-quota) |
| Supabase Realtime | 200 concurrent connections; 100 messages/sec; 100 channel joins/sec; 2 million messages/month on Free | Connection/channel/rate-limit errors or refused subscriptions. | **No Free-plan Realtime overage billing.** | Bound channels and sessions; exponential reconnect backoff; degrade gracefully at capacity. [Realtime limits](https://supabase.com/docs/guides/realtime/limits) · [Realtime pricing](https://supabase.com/docs/guides/realtime/pricing) |
| Supabase Auth built-in email | 2 emails/hour/project; only pre-authorized team addresses; best-effort, no SLA | Non-team recipients fail; rate limit returns 429. Not suitable for public signup/reset. | **No automatic email overage billing.** | Use custom SMTP below; built-in sender is development-only. [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits) |
| Supabase Free project / backup | Projects can pause after 7 days of low activity; no automatic backups/PITR; two active Free projects per organization | Project must be restored/unpaused; no provider-managed point-in-time recovery. | **No automatic charge to unpause.** Paid backup features are excluded. | Manual database + Storage backup and restore rehearsal required. This is not an uptime SLA. [Pausing](https://supabase.com/docs/guides/platform/free-project-pausing) · [Backups](https://supabase.com/docs/guides/platform/backups) · [Pricing](https://supabase.com/pricing) |
| Vercel Hobby hosting | Free personal-use tier. Published included usage includes 1M Function Invocations, 100 GB-Hours Function Duration and 4 CPU-hours; build/deployment limits also apply. | Most exceeded Hobby usage is unavailable until the relevant quota window resets; builds/deployments can be blocked. | No usage-based overage by default; paid upgrade is an explicit plan change. | Suitable only for personal/non-commercial project use. Commercial/monetized Chatter on Hobby is **BLOCKED (cost/terms)**. [Hobby plan](https://vercel.com/docs/plans/hobby) · [Limits](https://vercel.com/docs/limits) |
| GitHub repository / Actions | Public repositories' standard GitHub-hosted runner usage is free; private repositories have included minutes and storage quotas (GitHub Free currently lists 2,000 minutes/month). | Workflow minutes/storage can be exhausted; jobs may be blocked until quota resets or plan changes. | Public standard runner usage does not bill; do not enable private-repo paid overage or larger paid runners. | Keep standard runners and cancel redundant workflows. [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |
| Resend transactional email | Free: 3,000 emails/month, 100/day, 1 sending domain, 1 webhook endpoint; 30-day data retention. SMTP relay supported. | Requests beyond included allowance are rejected/limited until reset or upgrade; no paid overage is authorized. | Free plan is $0; no upgrade or paid usage is authorized. | Use only for signup confirmation and password reset. [Pricing](https://resend.com/pricing) · [SMTP](https://resend.com/docs/send-with-smtp) |
| Cloudflare Realtime TURN (optional, not approved) | 1,000 GB/month free for Cloudflare Realtime TURN; then $0.05/GB outbound. STUN is free/unlimited but is not a relay. | Beyond free allowance, TURN traffic is billable; expired credentials disconnect allocations. | **Yes.** Usage beyond the allowance can appear on Cloudflare bill. | Keep managed TURN disabled until billing settings and a hard no-spend ceiling are verified. Otherwise mark it **BLOCKED (cost)**. [TURN FAQ](https://developers.cloudflare.com/realtime/turn/faq/) · [TURN pricing](https://developers.cloudflare.com/realtime/sfu/platform/pricing/) |
| Custom domain | Vercel project subdomain included; branded domain registration/renewal is not free. | Domain expires unless renewed. | **Yes**, registrar renewals cost money. | Use the supplied Vercel hostname. Custom domain is **BLOCKED (cost)** unless owner separately funds it. [Vercel Hobby](https://vercel.com/docs/plans/hobby) |

**Corrections and caveats**
- Supabase Free currently lists 5 GB uncached plus 5 GB cached egress, not simply 5 GB total. The quota is shared across the organization and services.
- Realtime's 200 concurrent connections is not its only limit; message rate, join rate and monthly messages matter too.
- Free-plan overages do not automatically charge a card, but may interrupt service through Fair Use restrictions.
- Cloudflare TURN's allowance is not a blanket guarantee that any TURN architecture is free. Beyond 1,000 GB it is billable.
- Vercel Hobby is for personal, non-commercial use. If Chatter becomes commercial, a compliant free alternative must be verified or launch marked BLOCKED (cost).
- Re-check every official source before each release and record the new checked date if limits change.

### Email signup and password reset at ₹0

1. Keep Supabase Auth email/password and free OAuth providers. Do not add SMS OTP; SMS is **BLOCKED (cost)** because delivery is chargeable.
2. Configure Supabase Auth custom SMTP with Resend Free after verifying a sender domain and confirming SMTP relay availability on the account. Resend's published free allowance is 3,000 messages/month and 100/day, with one domain.
3. Use Supabase built-in SMTP only for local/team testing: it sends only to team-authorized addresses and is limited to 2 messages/hour.
4. Reserve a daily budget, initially 70 transactional auth emails/day, leaving headroom below the provider's 100/day cap. Enforce per-account and per-IP resend cooldowns and a global daily circuit breaker.
5. Keep SMTP/API credentials server-side in Supabase Auth configuration/secret storage. Never expose them in Vite variables or browser code.
6. At quota exhaustion, show a retry-later error and leave the account unconfirmed. Never disable email confirmation to evade the limit.
7. **BLOCKED (cost):** guaranteed delivery above 3,000/month or 100/day, paid sender domain, dedicated IP, or SLA-backed sending cannot be promised at ₹0.

### Database and Storage backup/restore at ₹0

Supabase Free does not include automatic backups. This is an owner-run process, not a managed service. Keep encrypted backups outside the production project, preferably on an owner-controlled encrypted disk plus a second independently controlled copy. Never commit backups or secrets.

**Database export**
- Install and pin Supabase CLI and PostgreSQL client tools locally.
- Use the direct database connection string from the Supabase dashboard; do not use a transaction-pooler connection for pg_dump.
- Create a logical dump, for example:
  ```bash
  pg_dump --format=custom --no-owner --no-acl \
    --file="chatter-db-$(date -u +%Y%m%dT%H%M%SZ).dump" \
    "$SUPABASE_DB_URL"
  ```
- Document whether roles/globals are separately required. Do not restore Supabase-managed platform roles blindly.
- Record timestamp, database version, tool versions, command and SHA-256 checksum; encrypt the artifact at rest.

**Storage export**
- A Postgres dump does not include uploaded object bytes. Export every bucket separately through the Storage API or S3-compatible interface using a server-side-only least-privilege credential.
- Export a manifest with bucket, object path, byte size, MIME type, cache-control, timestamps and relevant metadata. Download each object preserving bucket/path and verify byte count and SHA-256.
- Include private and public buckets, versions if enabled, and objects referenced by message/status rows. Reconcile manifest object count and bytes against storage.objects.
- Never place a service-role key in the client, command history, Git or manifest. Load credentials from protected local environment/secret storage and rotate if exposed.

**Restore rehearsal**
- Restore the database dump into a separate local Supabase stack or disposable staging project, never production. Reapply/verify schema, functions, triggers, grants, RLS, bucket definitions and Realtime publication settings from versioned SQL.
- Re-upload Storage objects to the isolated target, preserving path, content type and cache metadata. Verify counts/bytes and sample-download files for SHA-256 equality.
- Verify critical row counts, foreign keys, functions, policies, Auth references and message-to-media references. Run only synthetic-data tests against the restored target.
- Record restore duration, omissions and measured RPO/RTO. A backup is not accepted until this rehearsal passes.
- Schedule a local cron/launchd job at least daily for DB dump and Storage export; alert locally on failure. Keep at least 7 daily and 4 weekly encrypted generations if disk permits; periodically perform a full restore rehearsal.
- **BLOCKED (cost):** managed off-site backup storage with guaranteed durability, automatic Supabase backups/PITR, managed monitoring and a formal recovery SLA cannot be promised at ₹0. Local encrypted copies reduce risk but do not provide production-grade disaster-recovery guarantees.

### Application-level usage quotas and abuse controls

Provider quotas are organization-wide, not per-user. Chatter must impose stricter server-enforced account limits so one account cannot exhaust shared capacity. These are initial guardrails; tune only using measured usage and owner approval.

| Resource / action | Initial per-account limit | Global safety stop |
|---|---:|---:|
| Stored media | 100 MB active objects/account; 250 MB uploaded/account per rolling 30 days | Warn at 700 MB; stop new uploads at 800 MB; hard stop at 900 MB |
| Single upload | 10 MB image, 25 MB video, 10 MB audio/document | Reject before upload and recheck server-side; never exceed 50 MB Free bucket max |
| Upload frequency | 20 files/hour and 100 files/day | Rate-limit by account and IP; block repeated oversized/failed attempts |
| Estimated media egress | 500 MB/account/month | Warn at 3 GB organization estimate; at 4 GB disable nonessential previews/downloads |
| Message sends | 30/minute, 500/day/account | Global circuit breaker if DB/Realtime usage approaches 80% |
| Realtime channels | One authenticated socket per active tab/device where feasible; bounded channels/account | Stop new subscriptions and exponential-backoff before 200 concurrent connections |
| Call setup | 5 attempts/minute and 30/hour/account | Disable new calls if Realtime budget or optional TURN spend guard is reached |
| Signup/reset email | 3 resends/account/hour and 5/IP/hour; 70/day global budget | Stop before Resend 100/day limit; never bypass confirmation |
| Search / friend requests / invites | Bounded page sizes; 20 searches/minute; 20 requests/invites/day | Global rate limiter and abuse lockout |

**Enforcement requirements**
- Enforce quota checks in trusted SQL functions/RPCs, Storage policies or Edge Functions, with atomic reservation before upload. Client-side checks are UX only.
- Store per-account counters and rolling-window events in Postgres. Update counters transactionally on upload/delete/message creation; use idempotency keys to avoid double counting. Reconcile periodically against storage.objects and provider usage.
- Restrict MIME types and file sizes; randomize object names; verify actual content type/size server-side; use private buckets and short-lived signed URLs.
- Avoid permanent public media URLs, eager autoplay, repeated full-resolution downloads and unlimited preview generation. Use thumbnails and bounded pagination.
- Direct signed-URL downloads bypass application byte accounting after URL issuance. The per-account egress limit is therefore an estimated delivery budget, not an exact cap. Log URL issuance and expected object bytes, use short expiry and enforce the global circuit breaker from provider usage metrics.
- If exact per-user byte-level enforcement is a release requirement, route media through a metered proxy and verify its free compute/egress quota. Otherwise mark exact enforcement **BLOCKED (cost/technical limitation)**; do not claim exact enforcement.
- Quotas fail closed for uploads and nonessential media when usage cannot be read.

### Cost-blocked requirements register

Any capability that cannot be delivered safely and sustainably within ₹0 must be recorded as **BLOCKED (cost)**. Do not relabel it DONE, lower acceptance criteria without approval, or quietly substitute an unreliable implementation.

| Requirement / capability | Status under ₹0 | Reason / allowed response |
|---|---|---|
| Guaranteed production uptime and no inactivity pause on Supabase Free | **BLOCKED (cost)** | Free projects can pause and have no uptime SLA. Accept only as a labelled personal/demo service. |
| Supabase managed automatic backups / PITR | **BLOCKED (cost)** | Not included on Free. Manual DB + Storage export and verified restore are the only approved path; do not claim managed backup/PITR. |
| Guaranteed off-site managed backup retention and disaster-recovery SLA | **BLOCKED (cost)** | Owner-run encrypted copies are possible, but managed durable backup/SLA is not. |
| SMS OTP / SMS recovery | **BLOCKED (cost)** | Per-message charges; use email or OAuth only. |
| Email above Resend Free limits or guaranteed delivery SLA | **BLOCKED (cost)** | Free allowance is 3,000/month and 100/day, without paid-tier SLA. |
| Managed Cloudflare TURN above 1,000 GB/month or without verified no-spend billing controls | **BLOCKED (cost)** | $0.05/GB after allowance can bill. Keep disabled unless strict spend protection is verified. |
| Guaranteed calls through every NAT/firewall without a free TURN relay | **BLOCKED (cost)** | Direct P2P/STUN cannot guarantee relay connectivity. Calls remain best-effort or disabled on networks requiring paid relay. |
| Vercel Hobby for commercial/monetized Chatter | **BLOCKED (cost/terms)** | Hobby is personal/non-commercial. A compliant commercial hosting path is not assumed free. |
| Purchased custom domain | **BLOCKED (cost)** | Registration and renewal cost money; use provider subdomain. |
| Exact per-user byte-level egress cap with direct Storage signed URLs | **BLOCKED (cost/technical limitation)** | App cannot observe exact bytes delivered after direct URL handoff. Metered proxy must be evaluated separately. |
| Dedicated IP, paid email sender, premium support, paid monitoring/log drains or paid security scanner | **BLOCKED (cost)** | Do not activate or imply availability under the zero-spend plan. |

### Release cost gate
- Verify no paid plan/add-on, auto-top-up or usage-based overage is enabled. Do not add a payment method solely to unlock a free-tier feature.
- Keep managed Cloudflare TURN disabled until billing controls and a hard no-spend ceiling are verified. A free allowance is not a hard spend cap.
- Re-check official quotas at each release and after provider pricing changes; maintain at least 20% headroom below provider caps.
- If a required acceptance criterion is in the cost-blocked register, release remains blocked unless the owner explicitly changes the budget constraint.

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
