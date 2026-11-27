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

The module or governing deployment policy declares backup, restore, export,
archive, deletion, upgrade and uninstall behavior. Production copy protection,
key management and AES-256 implementation remain gated on G-PERSIST-005 and
G-PERSIST-006. This document does not claim production encryption or recovery
certification until those gates close.

## Rejection rules

Certification rejects cross-schema access, foreign repositories, shared
authoritative tables, foreign migrations, privileged cross-module runtime
credentials and persistence models leaked into public contracts.
