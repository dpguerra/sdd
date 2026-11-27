# Extension SDK

## Module template contract

Generated module fixtures use canonical Domain, Application, Infrastructure and
Presentation boundaries. The SDK exposes provider-neutral platform capabilities and
must not expose Core-private state or infrastructure clients.

## Standalone use

SDK consumers build against typed canonical contracts, propagate tenant/correlation/
trace context, and cannot impersonate another tenant or module's private persistence.
