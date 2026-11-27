export interface ModuleTemplateInput {
  readonly moduleId: string;
  readonly moduleName: string;
  readonly standardsVersion: string;
  readonly manifestReference: string;
}

export interface ScaffoldFile {
  readonly relativePath: string;
  readonly content: string;
}

export interface ModuleTemplateRenderer {
  render(input: ModuleTemplateInput): readonly ScaffoldFile[];
}

export function moduleTemplate(
  input: ModuleTemplateInput,
): readonly ScaffoldFile[] {
  const base = `src/contexts/${input.moduleId}`;
  const eventContract = JSON.stringify(
    {
      event_id: '38ad7f3e-8342-4c54-9e8d-22ce532d2112',
      aggregate_id: `${input.moduleId}-placeholder`,
      tenant_id: 'tenant-placeholder',
      timestamp: '2026-11-27T00:00:00Z',
      event_type: `${input.moduleId}.PlaceholderChanged`,
      schema_version: '1.0.0',
      source_module: input.moduleId,
      data: {
        placeholder: true,
      },
      metadata: {
        correlation_id: 'correlation-placeholder',
      },
    },
    null,
    2,
  );
  const syncContract = JSON.stringify(
    {
      apis: [
        {
          contract: {
            reference: `urn:module:${input.moduleId}:contract:placeholder:v1`,
            version: '1.0.0',
          },
          operations: ['placeholder'],
          compatibility: {
            policy: 'additive',
            supportedVersions: ['1.0.0'],
          },
          authentication: {
            required: false,
          },
          authorization: {
            required: false,
          },
          tenant: {
            scope: 'none',
          },
          observability: {
            correlationId: true,
            traceContext: true,
          },
          publication: {
            exposure: 'tenant-scoped',
          },
        },
      ],
      operationalEndpoints: [],
      outboundRequirements: [],
    },
    null,
    2,
  );
  return [
    {
      relativePath: `${base}/domain/module.ts`,
      content: `export interface ${input.moduleName}Identity {\n  readonly id: string;\n}\n`,
    },
    {
      relativePath: `${base}/application/module-service.ts`,
      content: `export interface ${input.moduleName}ApplicationPort {}\n`,
    },
    {
      relativePath: `${base}/presentation/module-handler.ts`,
      content: `export interface ${input.moduleName}HandlerContract {}\n`,
    },
    {
      relativePath: `${base}/infrastructure/module-adapter.ts`,
      content: `export interface ${input.moduleName}OutboundAdapter {}\n`,
    },
    {
      relativePath: `${base}/application/ports/module-outbound.ts`,
      content: `export interface ${input.moduleName}OutboundPort {}\n`,
    },
    {
      relativePath: `${base}/manifest.json`,
      content: JSON.stringify(
        {
          id: input.moduleId,
          name: input.moduleName,
          standardsVersion: input.standardsVersion,
          manifestReference: input.manifestReference,
          capabilities: [],
          integrationEvents: [`contracts/integration-event-placeholder.json`],
          synchronousContracts: [
            `contracts/synchronous-contract-placeholder.json`,
          ],
          privateState: {
            owner: input.moduleId,
            persistencePort: 'application/ports/persistence.ts',
            migrations: 'migrations/001-init.sql',
            projections: 'application/projections/README.md',
          },
        },
        null,
        2,
      ),
    },
    {
      relativePath: `${base}/contracts/integration-event-placeholder.json`,
      content: eventContract,
    },
    {
      relativePath: `${base}/contracts/synchronous-contract-placeholder.json`,
      content: syncContract,
    },
    {
      relativePath: `${base}/contracts/README.md`,
      content: `# ${input.moduleName} contracts\n\nDeclare machine-readable governed contracts here.\n`,
    },
    {
      relativePath: `${base}/governance/module.yaml`,
      content: `moduleId: ${input.moduleId}\nstandardsVersion: ${input.standardsVersion}\nownership: module\n`,
    },
    {
      relativePath: `${base}/tests/module.test.ts`,
      content: `import { describe, it } from 'vitest';\n\ndescribe('${input.moduleName}', () => {\n  it.todo('implements generated module business behavior');\n  it.todo('implements owner-controlled private persistence and migrations');\n  it.todo('implements projection support where applicable');\n});\n`,
    },
    {
      relativePath: `${base}/README.md`,
      content: `# ${input.moduleName}\n\nGenerated context-first module scaffold.\n`,
    },
    {
      relativePath: `${base}/application/ports/persistence.ts`,
      content: `export interface ${input.moduleName}PersistencePort {\n  readonly owner: '${input.moduleId}';\n}\n`,
    },
    {
      relativePath: `${base}/migrations/001-init.sql`,
      content: `-- Owner: ${input.moduleId}\n-- Add owner-controlled migration statements for this module here.\n`,
    },
    {
      relativePath: `${base}/application/projections/README.md`,
      content: `# ${input.moduleName} projections\n\nProjection support is placeholder-only. Projections must remain consumer-owned, tenant-aware, idempotent, and derived; they must never become authoritative state.\n`,
    },
  ];
}
