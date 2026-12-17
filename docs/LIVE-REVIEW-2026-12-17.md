# Live deployment and Supabase security review

**Checked:** 2026-12-17  
**Repository:** `Aviral-P/chatter`  
**Code branch:** `feature/audio-video-calling`  
**Supabase project:** `chatter` (`dwkmiilbnovqngqwolap`, ap-south-1, Postgres 17)  
**Review mode:** read-only live inventory plus repository-only migration/documentation commits. No live database, Auth, Storage, Realtime, deployment, or application runtime changes were made.

## Executive result

**RLS hardening required; message-view read grant mismatch; cleanup secret exposure requires rotation**

The live Supabase catalog reports **RLS disabled on `public.message_view_recipients`**. Supabase's advisory flags this as critical. A separate privilege check found that `anon`, `authenticated`, and `service_role` have **no SELECT, INSERT, UPDATE, or DELETE table privileges** on this table; only `postgres` has those privileges. Therefore, direct client-role access was not demonstrated. RLS is still required as defense-in-depth and to prevent accidental future exposure if grants change.

The application does not directly query this table. It accesses the disappearing-message lifecycle through `SECURITY DEFINER` routines (`mark_message_viewed`, `mark_conversation_left`, `set_disappearing_mode`) and triggers, all observed as owned by `postgres`. These routines validate `auth.uid()` and conversation membership before acting. Trigger functions maintain the recipient snapshot. This supports a least-privilege design with **RLS enabled, no client policies, and no client table grants**; owner-executed definer routines continue to operate because `FORCE ROW LEVEL SECURITY` is false.

A separate client-read-path check found that `src/App.tsx` directly selects `message_id,expires_at` from `public.message_views` for the signed-in user in both initial and paginated message loads. The live table has an RLS SELECT policy restricting rows to `user_id = auth.uid()`, but the observed table grants do not include `SELECT` for `authenticated`. RLS policies do not grant SQL privileges. A repository-only migration `supabase/migrations/20261217_grant_own_message_views_select.sql` therefore grants `SELECT` to `authenticated` (and revokes all from `anon`) while retaining the existing own-row policy. This migration is **not applied live** and must be validated against isolated staging before any rollout.

A dedicated migration has been added to the feature branch: `supabase/migrations/20261217_lock_down_message_view_recipients.sql`. It enables RLS and explicitly revokes client-role privileges. **It has not been applied to the live database.** It must wait for the documented backup and isolated restore gate, then be tested on disposable staging first.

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

The tracked `supabase/schema.sql` does not define `message_view_recipients`, `message_views`, `conversation_disappearing_settings`, or the disappearing-message RPC/trigger functions found in the live database. The application calls `mark_message_viewed`, `mark_conversation_left`, and `set_disappearing_mode`, but these definitions are not reproducible from the current checked-in bootstrap schema. Catalog inspection also found the `apply_shorter_retention_immediately` trigger function and trigger, plus scheduled cleanup jobs for statuses, messages, and media. The cron job invoking the media-cleanup Edge Function contains a credential in its stored command; the value is intentionally omitted from this repository. Treat that credential as exposed and rotate it, then update the scheduled job through a controlled process. No secret or cron command has been copied into repository migrations.

A first ordered migration has now been added: `supabase/migrations/20261217_disappearing_messages.sql`. It reconstructs the three tables, indexes, RLS policies, user-facing RPCs, expiry predicate, trigger functions/triggers, and message cleanup routine from catalog definitions. It assumes the existing base `supabase/schema.sql` has already been applied. A following migration grants authenticated users SELECT on their own `message_views` rows while preserving the existing RLS predicate; the final migration in the sequence locks down recipient snapshots. This is a reconstructed migration set, not yet a verified clean-install path: no isolated database restore/build has been run, and cron schedules plus Edge Function configuration remain intentionally out-of-band.

This means a fresh Supabase project created only from the current `supabase/schema.sql` will not reproduce the live disappearing-message feature. Before calling the schema/migration foundation complete, capture the complete live definitions as ordered, versioned migrations, reconcile the bootstrap path, and test a clean database build plus upgrade path in isolated staging. Do not copy live user data or secrets into migrations.

## Required next steps — in order

1. **Resolve and verify the message-view client grant.** Test the new authenticated SELECT grant together with the existing `user_id = auth.uid()` RLS policy on disposable staging. Do not broaden to other operations or expose recipient snapshots.
2. **Rotate the exposed cleanup credential.** Issue a new secret, update the Edge Function's configured secret and the `pg_cron` job command in a coordinated operation, verify successful cleanup, and revoke the old value. Do not print the value in logs, SQL output, docs, or commits.
3. **Apply and verify RLS hardening.** Test the no-policy/no-client-grant recipient-snapshot design on disposable staging. Apply the checked-in migration only after the production backup + isolated restore gate passes.
4. **Complete Supabase security review.** Finish function-by-function SECURITY DEFINER review (fixed search_path, explicit auth checks, argument validation, owner/grants), grants, triggers, publication membership, Realtime private-channel policies and every Storage policy. The reconstructed functions retain the live `search_path=public` setting for fidelity; review and harden it in a separate tested change rather than silently changing behavior during schema capture.
5. **Resolve Vercel ownership.** Identify which Vercel team/account owns the two Chatter URLs and which deployment is production. Until then, call-feature exposure and rollback status remain unverified.
6. **Back up and rehearse restore.** Follow the zero-cost DB + Storage export/restore process in `docs/PLAN.md`. Do not make schema/policy changes until a full isolated restore rehearsal passes.
7. **Implement and verify in isolated staging only.** No production tests, migrations, seeds, destructive SQL, or policy experiments.

## Verification boundary

This review included read-only catalog/privilege/function/cron inspection and repository-only migration additions. The SQL files have been inspected for ordering and content but have not been executed against PostgreSQL; SQL syntax, dependency order, grants, RLS behavior and clean-install equivalence remain unverified until isolated restore testing. It did not run application tests, two-account tests, migrations, seeds, production HTTP probes, or production deployment changes. No requirement is marked DONE by this review.
