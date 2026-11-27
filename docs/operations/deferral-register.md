# Decision Gate and Release Deferral Register

## G-PERSIST-003

- Owner: Platform Runtime / state owner
- Evidence: Reviewed transient-data inventory plus key/scope/lifecycle contract; collision, cross-tenant, invalid-context, expiration, invalidation, recovery and multi-instance tests.
- Stopping condition: A deployment uses Redis or another transient store for a governed data category.
- Exact blocked work: Any physical transient-state adapter.

## G-PERSIST-005

- Owner: Security / key-management authority
- Evidence: Security-reviewed data/key-flow and threat model; protected representations; authorized key use, rotation, revocation, recovery; audit; inspection of primary and copied data.
- Stopping condition: A deployment selects key custody and an encryption mechanism.
- Exact blocked work: T138 AES-256 evidence; T150 applicable AES-256 evidence; US15-10 production evidence.

## G-PERSIST-006

- Owner: Deployment Operations with each data owner
- Evidence: Named deployment, measurable objectives, procedure, test type/date, measured outcome, accepted gaps.
- Stopping condition: A deployment with documented recovery objectives.
- Exact blocked work: T136; T150 backup/restore/export/archive and recovery; US15-5.

## G-DEPLOY-001

- Owner: Deployment / platform operations owner
- Evidence: Approved workload, concurrency, throughput, latency, availability, saturation and recovery profile with methodology, environment and measured results.
- Stopping condition: A deployment profile approved by its owner.
- Exact blocked work: T136; T140 capacity/performance acceptance, including US4-25 and US5-10.

## G-RESILIENCE-001

- Owner: SRE / Operations
- Evidence: Failure and dependency scenarios tested against the approved profile, with discrepancies, owners and remediation.
- Stopping condition: An approved profile from G-DEPLOY-001.
- Exact blocked work: T136; T141 recovery scenarios; T150 recovery work.

## G-OBS-001

- Owner: Platform Core observability owner
- Evidence: End-to-end propagation and access-control tests across Gateway, Application, Infrastructure and events; redaction and tenant controls reviewed; deployment observability policy approved.
- Stopping condition: A deployment selects collectors, exporters, storage and alerting.
- Exact blocked work: Backend/exporter-specific parts of T133–T136; T142 architecture documentation of the chosen backend.

## G-GATEWAY-001

- Owner: Platform Core Architecture
- Evidence: ADR comparing products against contract/OpenAPI, declarative configuration, authentication and traffic controls, observability, availability, lifecycle automation, upgrades, data/control planes; route lifecycle, outage and stale-route denial tests pass.
- Stopping condition: ADR accepted.
- Exact blocked work: Concrete Gateway adapter; external route activation in T139 and T151.

Kong remains a stated preference, not a decision.

## I4

- Owner: Platform Core Architecture
- Evidence: Report identifying whether an FR or SC requires SDK registry publication.
- Stopping condition: An FR or deployment obligation requires registry publication.
- Exact blocked work: Registry publication only.
