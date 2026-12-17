# ADR-001: Message and device schema must be E2EE-ready

- **Status:** Proposed constraint for Phase 2; protocol selection deferred to Phase 3.
- **Date:** 2026-12-17
- **Context:** Chatter currently has account-based profiles, conversations and messages. The current messages row stores plaintext content and media references, has a server UUID and timestamp, and has no client idempotency key, per-conversation sequence or device identity. If Phase 2 hardens this schema around one account/one plaintext body, Phase 3 E2EE and multi-device support would require a disruptive rewrite.
- **Decision:** Phase 2 may add reliable message identity/order/delivery fields, but it must preserve a clean separation between:
  1. stable account/conversation membership and authorization;
  2. registered sender/recipient device identities;
  3. immutable message envelope/payload metadata; and
  4. transport/delivery state (sequence, idempotency, ACKs and timestamps).

## Schema constraints for Phase 2

- Keep messages.id as a stable server identifier, but add a client-generated idempotency identifier scoped to the sending device/account and enforce uniqueness in the database.
- Add a monotonic per-conversation sequence independent of wall-clock timestamps. Do not use timestamps as the authoritative ordering or gap-detection key.
- Introduce a sender-device reference that can be nullable during a controlled migration of legacy messages; do not equate an account with a single device.
- Model the message body as a versioned payload/envelope boundary. Existing plaintext messages can be represented as a legacy payload version during migration; new encrypted payloads must not require a plaintext content column to be populated.
- Keep recipient-device delivery/receipt state separate from the immutable message payload. A message may have multiple recipient devices and multiple delivery acknowledgements.
- Keep media object metadata separate from encryption keys. Future encrypted media keys must travel inside the encrypted message envelope, never as plaintext database columns or Storage metadata.
- Do not add plaintext full-text search, server-side previews, content-based moderation, or indexing assumptions that would prevent opaque ciphertext payloads.
- Preserve account-level RLS membership checks while adding device ownership/active-device checks for device-scoped operations.
- Use expand/backfill/contract migrations. Existing messages remain readable during migration; no destructive column conversion or table rewrite is allowed without a verified backup and restore rehearsal.

## Phase 3 decisions still open

This ADR does not select Signal, MLS or a specific library. Phase 3 must compare actively maintained, audited, browser-compatible and licence-compatible implementations, including free/open-source options, and produce a separate protocol ADR. Key storage, device revocation, prekeys, ratchet state, group key changes, history transfer and recovery remain unresolved until that review.

## Consequences

- Phase 2 can deliver reliable ordering, idempotency and receipts without binding the schema to plaintext-only messages.
- The design introduces some schema complexity before encryption ships; that is intentional to avoid a later destructive rewrite.
- E2EE cannot be claimed until Phase 3 implementation, threat modelling and adversarial tests pass.
- This ADR is a design constraint, not authorization to run a migration. Production backup and verified restore are prerequisites for any migration.

## Free-cost constraint

Prefer existing PostgreSQL/Supabase capabilities and free/open-source client storage/libraries. No paid device service, hosted key service or paid crypto SDK may be introduced without explicit owner approval. If the selected audited protocol cannot be used safely within the ₹0 budget, document that limitation and present the best free alternative before implementation.
