# Live deployment and Supabase security review

**Checked:** 2026-12-17  
**Repository:** `Aviral-P/chatter`  
**Code branch:** `feature/audio-video-calling`  
**Supabase project:** `chatter` (`dwkmiilbnovqngqwolap`, ap-south-1, Postgres 17)  
**Review mode:** read-only inventory only. No SQL, policy, Storage, Auth, Realtime, deployment, or application changes were made.

## Executive result

**RLS hardening required — no direct client table grants observed**

The live Supabase catalog reports **RLS disabled on `public.message_view_recipients`**. Supabase's database inventory flags this as critical: tables without RLS are exposed through the Supabase client roles (anon/authenticated). Do not expose this table through the client until access is designed and enforced.

The safe one-line RLS enablement is known, but it is **not sufficient to restore intended functionality**: enabling RLS without policies will block client access. No remediation SQL was applied. First inspect how the app uses this table and design least-privilege SELECT/INSERT/UPDATE/DELETE policies, then test them against a disposable local/staging project with synthetic users.

Suggested DDL for a reviewed migration only (NOT RUN):

```sql
ALTER TABLE public.message_view_recipients ENABLE ROW LEVEL SECURITY;
```

Do not run this alone in production as a quick fix. It can break view-once/message-view flows until correct policies and grants are implemented and tested.

## Repository and deployment inventory

- GitHub branch search returned `main` and `feature/audio-video-calling`.
- The feature branch contains `src/CallManager.tsx`, `src/calling.css`, and `supabase/calls.sql`; the audit records that these call features are not present on `main`.
- The Vercel account/team context available to this review is Hobby and lists only the linked `drawparty` Git project. Searching that team for `chatter` returned no project. Vercel deployment lookup by repository reported that no project is linked to this repository/commit, so the two known Chatter Vercel URLs could not be reconciled to a project using the connected account context.
- This is an access/scope limitation, not proof that those URLs are offline or that no Vercel project exists under another team/account. Do not deploy or promote anything until the project ownership and production alias are identified.

## Live database inventory

- Supabase project status: `ACTIVE_HEALTHY`; region `ap-south-1`; PostgreSQL 17.12.
- Public application tables observed: `profiles`, `friendships`, `conversations`, `conversation_members`, `messages`, `message_hidden`, `message_reactions`, `message_pins`, `message_media_cleanup_queue`, `conversation_disappearing_settings`, `message_views`, `message_view_recipients`, `status_updates`, `status_views`, and `calls`.
- RLS was enabled on all listed public application tables except `public.message_view_recipients`.
- Existing policies were inventoried for the public tables. RLS being enabled is not proof that each policy is correct; policy predicates, grants, RPC call paths and cross-account access still require a dedicated review and isolated authorization tests.
- Storage buckets observed:
  - `avatars`: public.
  - `chat-media`: private.
  - `status-media`: private.
- Existing Storage policies scope uploads to a first path segment matching `auth.uid()`; reads for chat/status media check message/conversation membership or friendship/status expiry. These policies still need adversarial cross-account tests.
- All three buckets currently report no bucket-level `file_size_limit` and no `allowed_mime_types` restriction. App-level validation alone is insufficient; add provider-enforced bucket limits and MIME restrictions only after reviewing current clients and a safe rollout.
- The tracked call SQL enables RLS on `public.calls`, scopes call rows to participants, and adds participant checks on `realtime.messages` for call topics. This inventory does not prove the deployed clients always join with private-channel configuration or that every Realtime authorization path is correct.

## Schema drift discovered

The tracked `supabase/schema.sql` does not define `message_view_recipients`, `message_views`, `conversation_disappearing_settings`, or the disappearing-message RPC/trigger functions found in the live database. The application calls `mark_message_viewed`, `mark_conversation_left`, and `set_disappearing_mode`, but these definitions are not reproducible from the current checked-in bootstrap schema.

This means a fresh Supabase project created only from the current `supabase/schema.sql` will not reproduce the live disappearing-message feature. Before calling the schema/migration foundation complete, capture the complete live definitions as ordered, versioned migrations, reconcile the bootstrap path, and test a clean database build plus upgrade path in isolated staging. Do not copy live user data or secrets into migrations.

## Required next steps — in order

1. **Resolve the RLS exposure.** Inspect every reference to `message_view_recipients` in the app, SQL and call/view-once flows. Specify minimum required operations and row ownership/recipient predicates. Create a versioned migration and negative/positive tests in local/disposable staging. No production change until the policies pass.
2. **Complete Supabase security review.** Finish function-by-function SECURITY DEFINER review (fixed search_path, explicit auth checks, argument validation, owner/grants), grants, triggers, publication membership, Realtime private-channel policies and every Storage policy. Record the evidence and remaining drift.
3. **Resolve Vercel ownership.** Identify which Vercel team/account owns the two Chatter URLs and which deployment is production. Until then, call-feature exposure and rollback status remain unverified.
4. **Back up and rehearse restore.** Follow the zero-cost DB + Storage export/restore process in `docs/PLAN.md`. Do not make schema/policy changes until a full isolated restore rehearsal passes.
5. **Implement and verify in isolated staging only.** No production tests, migrations, seeds, destructive SQL, or policy experiments.

## Verification boundary

This review included read-only catalog/privilege/function inspection and a repository-only migration addition. It did not run application tests, two-account tests, migrations, seeds, production HTTP probes, or production deployment changes. No requirement is marked DONE by this review.
