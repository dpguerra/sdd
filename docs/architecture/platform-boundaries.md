# Platform Core Architecture Boundaries

## Component overview

The Platform Core is a modular monolith with explicit bounded contexts.
Canonical Application capabilities own business operations; Presentation
adapters route governed requests; Infrastructure adapters implement inward-owned
ports.

## Bounded contexts

- Tenant and identity/access
- Audit
- Configuration
- Module catalog and lifecycle
- Event Bus
- API publication
- Governance and standards
- Notification
- Documentation portal

## Authority boundaries

Domain and Application do not import concrete infrastructure. Module-owned
contracts and private state remain isolated. Gateway and provider choices do not
authorize business operations.

## Deferred decisions

- G-GATEWAY-001: concrete Gateway product/topology
- G-PERSIST-005: key custody and encryption mechanism
- G-PERSIST-006: backup/restore/recovery evidence
- G-OBS-001: collector/exporter/storage/alerting backend
- G-DEPLOY-001: deployment-specific capacity profile
- G-RESILIENCE-001: deployment recovery procedures
- G-NOTIF-001–005: provider, engine, tracking and numeric policy choices
