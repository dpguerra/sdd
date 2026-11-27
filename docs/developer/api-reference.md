# Platform API Reference

## Canonical Application capabilities

Use canonical Application capabilities rather than infrastructure or portal-specific
authorization. API contracts are versioned and tenant-aware.

- [Identity and RBAC](../developer/api-reference.md#identity-and-rbac)
- [Tenant context](../developer/api-reference.md#tenant-context)
- [Module scaffolding](../developer/api-reference.md)
- [Event publishing](../developer/event-bus.md)

## Identity and RBAC

Developer credentials authorize only developer and extension tooling. Tenant business
operations require a separately authenticated tenant identity and applicable RBAC.

## Tenant context

Every tenant-scoped operation derives and validates its authoritative tenant context.
Cross-tenant identifiers and caller-selected tenant contexts are denied.
