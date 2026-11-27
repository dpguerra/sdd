CREATE SCHEMA IF NOT EXISTS tenant;

CREATE TABLE IF NOT EXISTS tenant.tenants (
  id text PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL,
  slug_comparison_key text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('active', 'suspended')),
  parent_tenant_id text NULL REFERENCES tenant.tenants(id),
  isolation_root text NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  version integer NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tenant.delegated_administration_grants (
  id text PRIMARY KEY,
  child_tenant_id text NOT NULL REFERENCES tenant.tenants(id),
  parent_tenant_id text NOT NULL REFERENCES tenant.tenants(id),
  allowed_operations text[] NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL,
  revoked_by text NULL,
  revoked_at timestamptz NULL,
  revocation_reason text NULL,
  CHECK (parent_tenant_id <> child_tenant_id)
);

CREATE TABLE IF NOT EXISTS tenant.child_provisioning_requests (
  request_id text PRIMARY KEY,
  parent_tenant_id text NOT NULL REFERENCES tenant.tenants(id),
  requester_user_id text NOT NULL,
  proposed_name text NOT NULL,
  proposed_slug text NOT NULL,
  idempotency_key text NOT NULL,
  idempotency_fingerprint text NOT NULL,
  status text NOT NULL CHECK (status IN ('received', 'closed')),
  creation_authorized boolean NOT NULL DEFAULT false CHECK (creation_authorized = false),
  closure_outcome text NULL CHECK (closure_outcome IN ('not_approved', 'withdrawn', 'fulfilled')),
  submitted_at timestamptz NOT NULL,
  closed_at timestamptz NULL,
  closed_by text NULL,
  created_tenant_id text NULL REFERENCES tenant.tenants(id),
  creation_operation text NULL,
  creation_authority text NULL,
  creation_evidence_reference text NULL,
  governing_authority_reference text NULL,
  correlation_id text NOT NULL,
  trace_id text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  classification text NOT NULL,
  audit_reference text NOT NULL,
  UNIQUE (requester_user_id, parent_tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS tenant.idempotency_records (
  principal_id text NOT NULL,
  scope_id text NOT NULL,
  operation text NOT NULL,
  idempotency_key text NOT NULL,
  request_fingerprint text NOT NULL,
  response_payload jsonb NOT NULL,
  in_progress boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,
  PRIMARY KEY (principal_id, scope_id, operation, idempotency_key)
);
