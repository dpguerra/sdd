# Module data sovereignty

Each module owns its logical persistence boundary, migrations and normal runtime
identity. The physical topology may use a separate schema or database only when
access, migration ownership and extraction boundaries are enforceable.

## Authoritative state and projections

An authoritative module records the owner and migration identity. A projection
is always derived, tenant-aware and idempotent. Duplicate, out-of-order,
incompatible-version, missing-tenant, stale and rebuild behavior must be
documented per module.

## Lifecycle and copies

The module or governing deployment policy declares backup, restore, retention,
export, archive, deletion, upgrade, uninstall and disaster recovery behavior.
Lifecycle declarations list each operation, or use
`operation:not-applicable:reason` when it does not apply. Certification
requires evidence for persisted copies and returns SHA-256 reference digests
rather than exposing submitted evidence references. These checks do not prove
the authenticity or completeness of the supplied evidence.
Copy evidence must also declare retention governance and access controls;
missing declarations fail certification.

Production copy protection,
key management and AES-256 implementation remain gated on G-PERSIST-005 and
G-PERSIST-006. This document does not claim production encryption or recovery
certification until those gates close.

## Rejection rules

Certification rejects cross-schema access, foreign repositories, shared
authoritative tables, foreign migrations, privileged cross-module runtime
credentials and persistence models leaked into public contracts. Persistence
declarations include published contract snapshots and versions; changed
content with an unchanged version is rejected.

## Audit storage

The PostgreSQL audit boundary records its insertion time, denies updates and
early deletion, and prevents truncation. The declared minimum retention is
seven years; the audit runtime role may read and append records but cannot
update or delete them. Storage enforcement does not establish that every
critical operation emits an audit record. Existing installations must apply
`migrations/audit/002-audit-retention.sql` after the original audit migration.
