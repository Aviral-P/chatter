# Repository Audit

**Audited:** 2026-12-17  
**Repository:** `Aviral-P/chatter`  
**Branch audited:** `feature/audio-video-calling`  
**Audited commit:** `84a558f26b58899e5615bc76becdf30d04fd51fd`  
**Scope:** Tracked repository tree and source/schema/configuration files. No production Supabase dashboard configuration, Vercel settings, secret-scanning history, or live two-account behaviour was assumed. No test suite was found or run during this audit.

## Status definitions

- **DONE** — implemented end-to-end and covered by a passing test actually run.
- **PARTIAL** — some implementation exists, but it is incomplete, unverified, or lacks required tests/evidence.
- **MISSING** — no implementation/evidence found.
- **N/A** — explicitly outside the current phase or not applicable. N/A is not a pass.

> No requirement is marked DONE because this audit did not run an automated or two-client test suite. Evidence below identifies repository implementation, not production verification.

## Summary

| Area | Assessment |
|---|---|
| Architecture and design | PARTIAL — single Vite/React client with Supabase backend; no architecture/ADR docs or worker/outbox architecture |
| Identity and sessions | PARTIAL — Supabase email/password auth and persistent browser session; device/session controls and several safeguards absent |
| E2EE | MISSING — app explicitly states it is not E2EE |
| Messaging correctness | PARTIAL — core realtime messaging and several UX features exist; no sequence numbers, idempotency, durable offline queue or tested sync |
| Realtime | PARTIAL — Supabase Realtime used for messages, typing/presence and call signaling; no dedicated gateway or protocol hardening evidence |
| Groups | PARTIAL — group creation/member management exists; historical visibility and concurrency guarantees need review |
| Media | PARTIAL — private buckets and signed URLs exist; validation, preprocessing, resumability and malware controls incomplete |
| Snaps/stories | PARTIAL — 24-hour statuses exist; atomic view-once snap lifecycle is not implemented |
| Notifications | MISSING — no push notification implementation found |
| Privacy and abuse | MISSING/PARTIAL — some membership RLS exists; block/report, settings, deletion/export workflows incomplete |
| Security | PARTIAL — RLS and some storage policies exist; broad automated authorization/security coverage absent |
| Database | PARTIAL — SQL schema, constraints and indexes exist; important messaging invariants/migrations/backups absent |
| Client UX | PARTIAL — responsive UI, themes, receipts and pagination exist; local-first, virtualization and several states/behaviours absent |
| Operations | MISSING/PARTIAL — Vercel health route/deploy and CI build exist; metrics, load tests, worker lifecycle and recovery absent |
| Testing | MISSING — no unit, integration, E2E or security test files/config found |
| Delivery | PARTIAL — setup instructions and build workflow exist; CI does not demonstrate full quality/security gates |
| Legal hooks | MISSING — no documented consent, grievance, retention or incident-response workflows |

## Calling deployment status and immediate safety gate

**Repository evidence as of 2026-12-17:**
- `main` does **not** contain `src/CallManager.tsx`, `src/calling.css`, or the call SQL files.
- `feature/audio-video-calling` does contain those files, including `src/CallManager.tsx` and `supabase/calls.sql`.
- The latest feature-branch commit at the time of this update is `c54567df677734ef590d5ae40f76e81d11ae2682`. Previous Vercel deployment attempts for the calling branch were reported as blocked by deployment rate limits. This is not proof of the current production deployment target or the exact code currently served to every user.

**Conclusion:** Calling is implemented on the feature branch. Whether it is live for any user cannot be conclusively established from repository files alone. There is no verified evidence that calling is live in the production `main` deployment, but a Vercel preview or manually configured production deployment may exist. Do not describe calling as globally disabled or globally live until Vercel's Production and Preview deployment targets and the live app are checked.

**Mandatory first Phase 1.1 action:** inspect Vercel's production branch and active deployments, then check the actual deployed client. If any publicly accessible deployment exposes calling before the call flow has passed authorization and two-account tests, disable its call entry points / global call manager or roll that deployment back. Do not rely on hidden UI controls as authorization. If calling is intentionally kept accessible, first verify participant-only call-row RLS, private per-call Realtime channels and policies, caller/callee authorization, expiry/cleanup, abuse limits and media permissions. No code change is authorized by this audit-only update.

## Requirement-by-requirement findings

### 1. Architecture and design documents

| ID | Status | Evidence / gap |
|---|---|---|
| ARC-1 | PARTIAL | `src/App.tsx`, `src/CallManager.tsx`, `src/lib/supabase.ts`; app is a single frontend with Supabase-managed backend modules, but no explicit modular domain boundaries or architecture doc. |
| ARC-2 | MISSING | No separately operated HTTP API, WebSocket gateway or background worker processes in the repository. |
| ARC-3 | PARTIAL | PostgreSQL/Supabase is used for persistent data; ephemeral presence/typing use Realtime. No Redis architecture or documented loss/recovery guarantees. |
| ARC-4 | PARTIAL | `supabase/schema.sql` defines Storage buckets for media; no S3-compatible abstraction or operational storage policy documentation. |
| ARC-5 | MISSING | No stateless gateway deployment or multi-node routing design. |
| ARC-6 | MISSING | No transactional outbox table or worker publishing flow. |
| ARC-7 | MISSING | No `docs/ARCHITECTURE.md` or ADRs found. |
| ARC-8 | MISSING | No capacity assumptions, workload model or bottleneck analysis. |

### 2. Identity, authentication, sessions

| ID | Status | Evidence / gap |
|---|---|---|
| AUTH-1 | PARTIAL | `src/App.tsx` uses Supabase email/password auth. Password hashing parameters are managed outside this repo and were not verified. |
| AUTH-2 | MISSING | No application-managed short-lived access/rotating refresh-token family or hashed refresh-token store. |
| AUTH-3 | PARTIAL | Supabase client enables automatic refresh in `src/lib/supabase.ts`; concurrent refresh behaviour is not tested. |
| AUTH-4 | PARTIAL | Supabase client persists sessions in browser storage by default; no HttpOnly cookie/BFF or CSRF implementation in this repo. |
| AUTH-5 | MISSING | No OTP flow, attempt controls or SMS pumping protections. |
| AUTH-6 | PARTIAL | `search_profiles` RPC and auth UI exist; enumeration resistance and timing behaviour are not demonstrated. |
| AUTH-7 | MISSING | No sessions/devices screen or per-device revocation flow. |
| AUTH-8 | MISSING | No two-step verification, recovery codes or new-device alerts in app code. |
| AUTH-9 | MISSING | No account recovery/phone recycling design; current identity is email-based. |
| AUTH-10 | PARTIAL | Username is lowercased and restricted to ASCII alphanumeric/underscore in UI/trigger; no Unicode normalization, reserved names or homoglyph protection. |

### 3. End-to-end encryption

| ID | Status | Evidence / gap |
|---|---|---|
| E2E-1 | MISSING | No Signal/MLS protocol decision, audited library or ADR. |
| E2E-2 | MISSING | No client key generation or private-key lifecycle. |
| E2E-3 | MISSING | No per-device identities or recipient-device envelopes. |
| E2E-4 | MISSING | No prekey infrastructure. |
| E2E-5 | MISSING | No ratchet state or cryptographic processing. |
| E2E-6 | MISSING | Media is uploaded as ordinary Storage objects; no client-side encryption. |
| E2E-7 | MISSING | No safety-number/QR verification or identity-change warning. |
| E2E-8 | MISSING | No new-device history policy. |
| E2E-9 | MISSING | No encrypted backup/recovery-key workflow. |
| E2E-10 | MISSING | Group key rotation is not implemented. |
| E2E-11 | MISSING | Search, previews, push and moderation are not designed around E2EE. |
| E2E-12 | MISSING | No `docs/THREAT_MODEL.md`. README correctly disclaims E2EE. |

### 4. Messaging correctness

| ID | Status | Evidence / gap |
|---|---|---|
| MSG-1 | MISSING | `messages` has server UUID but no client-generated idempotency key or unique sender-device/client-message constraint. |
| MSG-2 | MISSING | `messages` has no per-conversation monotonic sequence. Current ordering relies on timestamps. |
| MSG-3 | PARTIAL | UI has sent/read receipt indicators and last-read timestamps; no durable state machine including pending/failed/delivered states. |
| MSG-4 | PARTIAL | Supabase Realtime delivers change notifications; no explicit per-device application delivery ACK protocol. |
| MSG-5 | PARTIAL | Message reload/realtime subscription exists; no sequence cursor/gap detection or guaranteed reconnect catch-up. |
| MSG-6 | MISSING | No durable IndexedDB/device offline send queue. |
| MSG-7 | PARTIAL | `conversation_members.last_read_at` and unread-count RPC exist; requirement asks last-read sequence watermarks and cross-device consistency. |
| MSG-8 | PARTIAL | `src/App.tsx` has older-message loading and scroll preservation; query uses timestamp/range-style paging rather than a sequence cursor; verify no OFFSET and stable tie-breaking. |
| MSG-9 | PARTIAL | Edit/delete-for-everyone exists in `src/App.tsx`; no time limits or event-based mutation history. |
| MSG-10 | PARTIAL | Replies, reactions, forwarding and pinning exist; mentions and per-chat persisted drafts are not evidenced, and idempotent reaction semantics need tests. |
| MSG-11 | PARTIAL | Disappearing mode RPCs and view tracking are referenced in `src/App.tsx`; schema snapshot does not define the referenced functions or server purge job, so deployed migration/behaviour must be reconciled. |

### 5. Real-time layer

| ID | Status | Evidence / gap |
|---|---|---|
| RT-1 | PARTIAL | Supabase Realtime client is used; no custom WebSocket handshake/origin validation implementation in repo. |
| RT-2 | PARTIAL | RLS and membership helper functions exist in `supabase/schema.sql`; per-event authorization and block checks are incomplete. |
| RT-3 | PARTIAL | Supabase client manages connections; no app-level heartbeat/reconnect-jitter/dead-connection test evidence. |
| RT-4 | MISSING | No central event schema validation, payload limits, per-user event rate limits or slow-consumer backpressure. |
| RT-5 | PARTIAL | Typing/presence are broadcast events; privacy controls and explicit TTL guarantees are absent. |
| RT-6 | MISSING | No versioned event protocol or graceful gateway draining design. |

### 6. Groups

| ID | Status | Evidence / gap |
|---|---|---|
| GRP-1 | PARTIAL | Group admin/member RPCs are called in `src/App.tsx`; schema snapshot contains basic roles/policies but does not include all referenced RPC definitions. Verify deployed functions and authorization tests. |
| GRP-2 | PARTIAL | Membership rows include `joined_at`; message read policy checks current membership and may expose earlier history to newly added members. No explicit joined-at message visibility rule. |
| GRP-3 | MISSING | No tests/guards found for last-admin exit, concurrent admin actions or removal racing with send. |
| GRP-4 | MISSING | No invite links, expiry/revocation or add-me privacy controls. |
| GRP-5 | PARTIAL | UI indicates a 100-member cap; server-side cap and load test evidence not found in schema snapshot. |

### 7. Media

| ID | Status | Evidence / gap |
|---|---|---|
| MED-1 | PARTIAL | Private `chat-media` and `status-media` buckets and scoped upload policies exist; client upload path is direct and not short-lived pre-signed upload with storage-enforced size limits. |
| MED-2 | PARTIAL | Private bucket SELECT policies check conversation/status membership; app creates signed URLs. Tests for every media access path are absent. |
| MED-3 | MISSING | No EXIF/GPS stripping or client-side media preprocessing. |
| MED-4 | PARTIAL | UI checks some MIME types and uses private buckets; no comprehensive content sniff/re-encode, malware scan, SVG/HTML policy, nosniff or safe disposition evidence. |
| MED-5 | PARTIAL | Attachment preview exists; no demonstrated compression, progress/cancel, resumable uploads or blur placeholders. |
| MED-6 | MISSING | No orphan cleanup, expiry purge or per-user quotas. |
| MED-7 | MISSING | No link-preview implementation/SSRF-safe fetcher found. |

### 8. Snaps and stories

| ID | Status | Evidence / gap |
|---|---|---|
| SNP-1 | MISSING | No view-once snap claim table/RPC or atomic per-recipient claim. |
| SNP-2 | MISSING | No snap download failure semantics. |
| SNP-3 | MISSING | No per-recipient blob lifecycle/cache purge. |
| SNP-4 | MISSING | No screenshot limitation notice or platform-specific handling. |
| SNP-5 | PARTIAL | `status_updates.expires_at` and query-time expiry filter exist; no verified scheduled purge job. |
| SNP-6 | PARTIAL | Status read policy checks friendship and expiry; viewer list is queried by author in UI, but block/removal access revocation is not implemented. |
| SNP-7 | N/A | No streak feature found; only applicable if streaks are added. |

### 9. Notifications

| ID | Status | Evidence / gap |
|---|---|---|
| NOT-1 | MISSING | No push notification pipeline or encrypted payload design. |
| NOT-2 | MISSING | No device push-token registration/removal. |
| NOT-3 | MISSING | No per-chat mute, hidden previews or multi-device dedupe. |
| NOT-4 | MISSING | No notification permission flow. |

### 10. Privacy, safety, abuse

| ID | Status | Evidence / gap |
|---|---|---|
| PRV-1 | MISSING | Friendship status includes a `blocked` value, but no block workflow or cross-feature enforcement. |
| PRV-2 | MISSING | No privacy settings for presence, read receipts, profile visibility, story audience or discoverability. |
| PRV-3 | MISSING | No stranger message requests or media restrictions for unknown senders. |
| PRV-4 | MISSING | No report-user/message workflow. |
| PRV-5 | MISSING | No actual account deletion or data export workflow. |
| PRV-6 | PARTIAL | User search is username/email based; no consent-based contact discovery found. |
| PRV-7 | MISSING | No anti-spam/rate-limit controls. |
| PRV-8 | MISSING | No moderation/admin panel or append-only audit log. |
| PRV-9 | MISSING | No data retention inventory/policy. |

### 11. Application and infrastructure security

| ID | Status | Evidence / gap |
|---|---|---|
| SEC-1 | PARTIAL | RLS policies and membership helper functions exist in `supabase/schema.sql`; no automated cross-account object-authorization tests. |
| SEC-2 | PARTIAL | React forms and SQL parameters/RPCs are used; validation is mostly client-side and no comprehensive server schema validation inventory. |
| SEC-3 | PARTIAL | Vercel/HTTPS assumed by deployment; no CSP/HSTS/CORS policy or security-header configuration found. |
| SEC-4 | PARTIAL | `.env.example` contains placeholders and frontend uses anon key; no secret-history scan or rotation evidence. |
| SEC-5 | MISSING | No auth/search/send/upload/invite rate limits in tracked source/schema. |
| SEC-6 | PARTIAL | No obvious content logging requirement documented; no structured logging/redaction test. |
| SEC-7 | PARTIAL | `package-lock.json` pins a dependency graph and GitHub Actions build exists; no dependency/secret scanning workflow. |
| SEC-8 | PARTIAL | Supabase RLS and Storage policies exist; no dedicated least-privilege DB role or network exposure evidence. |
| SEC-9 | MISSING | No `SECURITY.md` or incident runbook. |

### 12. Database

| ID | Status | Evidence / gap |
|---|---|---|
| DB-1 | PARTIAL | `supabase/schema.sql` has profiles, friendships, conversations, members, messages, reactions, pins, hidden messages, statuses/views and Storage buckets; devices, sessions, prekeys, envelopes, receipts and outbox absent. |
| DB-2 | PARTIAL | Foreign keys, unique/check constraints and RLS exist; several business invariants are not enforced at DB level. |
| DB-3 | PARTIAL | Some indexes exist for messages/status/reactions; no `(conversation_id, seq)` index or EXPLAIN/N+1 evidence. |
| DB-4 | MISSING | SQL is a bootstrap schema; no ordered/versioned migration history or expand/backfill/contract workflow found. |
| DB-5 | MISSING | No concurrency-safe conversation sequence allocator; UTC timestamps are used. |
| DB-6 | MISSING | No backup schedule, restore drill or RPO/RTO documentation. |
| DB-7 | N/A | No measurements justify partitioning/archive yet; revisit after telemetry. |

### 13. Client and UX

| ID | Status | Evidence / gap |
|---|---|---|
| UX-1 | MISSING | No local device database or durable offline-first cache/queue. |
| UX-2 | PARTIAL | Loading, empty and error/toast states exist in `src/App.tsx`; offline and permission-denied state coverage is incomplete. |
| UX-3 | PARTIAL | Composer and voice recording exist; draft persistence, IME composition handling, textarea growth and keyboard-safe mobile positioning are not demonstrated. |
| UX-4 | PARTIAL | Message list uses DOM rendering and IntersectionObserver; no virtualization or conditional autoscroll/new-message affordance. |
| UX-5 | PARTIAL | Local time labels and message grouping basics exist; date separators, unread divider and comprehensive RTL/URL wrapping need implementation/tests. |
| UX-6 | PARTIAL | Supabase session persistence and realtime exist; no multi-tab/device consistency tests or socket coordination. |
| UX-7 | PARTIAL | Some labels/ARIA exist; no keyboard/screen-reader/contrast/font-scale/reduced-motion audit. |
| UX-8 | PARTIAL | Light/dark theme toggle exists; token consistency and safe-area coverage need audit. |
| UX-9 | PARTIAL | Microphone permission errors and stream stop exist for voice recording; call camera/mic interruption/release behaviour is not verified. |
| UX-10 | PARTIAL | Some destructive actions use confirmation; confirmation/undo coverage is inconsistent. |

### 14. Reliability, performance, observability

| ID | Status | Evidence / gap |
|---|---|---|
| OPS-1 | MISSING | No external-call timeout/retry policy or dead-letter worker. |
| OPS-2 | PARTIAL | Vercel deployment and a health endpoint are referenced in project history; readiness and graceful shutdown are not evidenced in tracked client source. |
| OPS-3 | MISSING | No structured telemetry, metrics, tracing or alert configuration. |
| OPS-4 | MISSING | No measured latency SLO results. |
| OPS-5 | MISSING | No k6/load test or mass reconnect results. |
| OPS-6 | PARTIAL | UI has some error handling; no tested graceful degradation for storage, realtime or push outage. |

### 15. Testing

| ID | Status | Evidence / gap |
|---|---|---|
| TST-1 | MISSING | No unit/domain or integration test files/config found. |
| TST-2 | MISSING | No two-client E2E tests. |
| TST-3 | MISSING | No duplicate-send, lost-ACK, restart, token-expiry, concurrent snap or block/send failure tests. |
| TST-4 | MISSING | No SEC-1 authorization test matrix or test proving database contains no plaintext. |
| TST-5 | MISSING | No slow-network, clock-skew, large-history, low-storage or old-client tests. |

### 16. Delivery

| ID | Status | Evidence / gap |
|---|---|---|
| DEV-1 | PARTIAL | `README.md`, `.env.example`, `npm run dev` and `npm run build` exist; no seed script or one-command full backend setup. |
| DEV-2 | PARTIAL | `.github/workflows/build.yml` exists; audit found build workflow but no lint, test, type/security scan gates beyond build's TypeScript compilation. |
| DEV-3 | MISSING | No staging/production separation, containerized deployment or rollback runbook. |

### 17. Legal checklist

| ID | Status | Evidence / gap |
|---|---|---|
| LAW-1 | MISSING | No consent/withdrawal/erasure/breach/grievance hooks or under-18 policy found. Legal status requires qualified human review. |
| LAW-2 | MISSING | No published terms/grievance officer or takedown-response workflow. Human legal review required. |
| LAW-3 | MISSING | No CERT-In incident workflow or 180-day log-retention policy. Human legal/security review required. |
| LAW-4 | PARTIAL | Email-based identity avoids hard-coding phone number as the sole identity; no replaceable identity-provider abstraction or current regulatory assessment. |

### 18. Build order

| ID | Status | Evidence / gap |
|---|---|---|
| Phase 1 — Foundation | PARTIAL | Existing React/Supabase foundation and RLS schema exist; architecture, schema hardening, auth/session controls, authorization tests and complete CI are outstanding. |
| Phase 2 — Reliable 1:1 chat | PARTIAL | Core DM/realtime features exist; sequencing, idempotency, offline queue, cursor sync and application ACKs are missing. |
| Phase 3 — E2EE and multi-device | MISSING | No threat model or E2EE implementation. |
| Phase 4 — Encrypted media and push | MISSING | No encrypted media or push pipeline. |
| Phase 5 — Groups | PARTIAL | Group UX and RPC calls exist; authoritative server implementation and edge-case tests need reconciliation. |
| Phase 6 — Disappearing messages, snaps, stories | PARTIAL | Disappearing/status features are present in client/schema fragments; server functions/jobs and view-once snaps are not verified. |
| Phase 7 — Safety, privacy controls, account deletion | MISSING | Core block/report/privacy/deletion features absent. |
| Phase 8 — Hardening | MISSING | No load, observability, restore drill or external security review evidence. |

## Important audit caveats

1. The repo contains two branches. This audit targets `feature/audio-video-calling`, the branch used for recent call work. `main` does not contain `src/CallManager.tsx` or the call SQL files.
2. The call implementation is not assessed as a core requirement because section 18 explicitly places voice/video calls out of scope until the foundation is solid. The feature branch does contain `src/CallManager.tsx`, `src/calling.css`, `supabase/calls.sql` and `supabase/call-inbox-broadcast.sql`; it has not been certified by two-account tests.
3. `src/App.tsx` references several Supabase RPCs for groups and disappearing messages that are not defined in the tracked `supabase/schema.sql` snapshot. Confirm whether they exist as manually applied dashboard SQL before any schema migration.
4. The tracked schema is a bootstrap script with `CREATE TABLE IF NOT EXISTS` and policy creation, not a versioned migration history. Re-running it against a populated production project may not safely evolve the schema.
5. No source-level or E2E tests were found; no build was run as part of this audit. Therefore no DONE claims are made.


## Unfinished requirement → implementation phase map

This map covers every requirement ID above. IDs marked N/A remain out of scope unless the product later adopts that feature. A status remains PARTIAL/MISSING until its acceptance evidence is produced; assigning a phase does not mark it complete.

| Requirement IDs | Planned phase | Work / acceptance focus |
|---|---|---|
| ARC-1–ARC-8 | Phase 1 (ARC-8 capacity validation continues in Phase 8) | Architecture boundaries, ADRs, current Supabase topology, outbox/gateway decision, capacity assumptions. |
| AUTH-1–AUTH-10 | Phase 1 for current auth/session review and hardening; Phase 3 for device identity and cryptographic device lifecycle | Provider configuration, session threat model, enumeration, username normalization, device/session inventory and revocation. |
| E2E-1–E2E-12 | Phase 3; E2E media portions continue in Phase 4 | Protocol ADR, device keys, prekeys, ratchets, verification, encrypted backup, group key rotation, threat model. |
| MSG-1–MSG-11 | Phase 2; disappearing-message lifecycle portions continue in Phase 6 | Idempotency, sequence ordering, ACK state machine, durable offline queue, gap-free sync, read watermarks, pagination and mutation semantics. |
| RT-1–RT-6 | Phase 1 for authorization/security review; Phase 2 for messaging transport/reconnect semantics; Phase 8 for scale, backpressure and graceful operations | Supabase Realtime authorization, private channel policy, event validation/limits, reconnect and protocol versioning. |
| GRP-1–GRP-5 | Phase 5; E2EE group-key rotation in Phase 3 design and Phase 5 implementation | Server-authoritative roles, membership history boundaries, concurrency, invites and enforced size limits. |
| MED-1–MED-7 | Phase 1 for bucket/RLS audit; Phase 4 for encrypted media, uploads, validation and cleanup | Private Storage access, file safety, EXIF stripping, resumability, quotas, orphan cleanup and SSRF-safe previews. |
| SNP-1–SNP-7 | Phase 6 | Atomic view-once claims, failed-download semantics, blob lifecycle, expiry, screenshot limitations and story access. SNP-7 remains N/A unless streaks are introduced. |
| NOT-1–NOT-4 | Phase 4 | Free-tier-compatible push design, device tokens, privacy controls, encrypted/no-content notification payloads. |
| PRV-1–PRV-9 | Phase 7; rate limiting also Phase 1/8 where security-critical | Block enforcement, privacy settings, message requests, reporting, deletion/export, discovery consent, abuse controls, audit and retention. |
| SEC-1–SEC-9 | Phase 1 for SEC-1–SEC-6 and Supabase review; Phase 8 for ongoing supply-chain, incident and hardening work | RLS, input validation, security headers, secret hygiene, rate limits, redacted logs, dependency scans, least privilege and incident runbook. |
| DB-1–DB-7 | Phase 1 for migration/schema baseline and backups; Phase 2 for message sequencing; Phase 3 for device/key schema; Phase 8 for measured partitioning/archive | Schema inventory, constraints, indexes, migration discipline, sequence allocator, backup/restore, measured partition decisions. DB-7 remains N/A until metrics justify it. |
| UX-1–UX-10 | Phase 2 for messaging/offline UX; Phase 3 for multi-device identity UX; Phase 7 for privacy/accessibility controls; Phase 8 for reliability polish | IndexedDB, drafts, composer, virtualization, accessibility, themes, device coordination and destructive-action safety. |
| OPS-1–OPS-6 | Phase 1 for safe backup/migration operations; Phase 8 for reliability, telemetry, SLOs, load and outage handling | Timeouts/retries, readiness, metrics/tracing/alerts, latency measurement, load tests and graceful degradation. |
| TST-1–TST-5 | Phase 1 baseline and authorization tests; Phase 2 delivery/E2E tests; Phase 3 cryptographic tests; Phase 8 resilience/load tests | Unit/integration/E2E, RLS matrix, duplicate/lost-ACK, offline, crypto, clock-skew and load coverage. |
| DEV-1–DEV-3 | Phase 1 for reproducible local/test setup and CI; Phase 8 for release/staging/rollback operations | Setup/seed workflow, CI quality gates, staging isolation and rollback. |
| LAW-1–LAW-4 | Phase 7, with legal/security operational hooks in Phase 8 | Consent, erasure, grievance, incident/log retention and replaceable identity-provider assessment; qualified human legal review required. |

### Explicit placement of the cross-cutting groups requested in review

- **AUTH:** Phase 1 reviews Supabase Auth, browser session storage, enumeration and account protections. Device identity, per-device revocation and cryptographic key lifecycle are Phase 3.
- **MSG:** Phase 2 owns reliable 1:1 delivery, sequence numbers, idempotency, ACKs, offline queue, sync and read watermarks. Expiry/view-once semantics move to Phase 6.
- **RT:** Phase 1 audits Realtime authorization and private-channel policies. Phase 2 hardens message event/reconnect semantics. Phase 8 handles scale, backpressure, observability and graceful shutdown.
- **OPS:** Phase 1 establishes safe backups, restore verification and migration operations. Phase 8 implements monitoring, SLOs, load/reconnect tests, retries, failure recovery and operational runbooks.
