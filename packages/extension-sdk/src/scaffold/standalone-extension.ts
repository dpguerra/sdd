export interface StandaloneExtensionInput {
  readonly moduleId: string;
  readonly contractVersion: string;
}

export interface StandaloneExtensionFile {
  readonly relativePath: string;
  readonly content: string;
}

export interface GovernedSdkApiAdapter {
  readonly invoke: (
    contractVersion: string,
    operationId: string,
    tenantId: string,
  ) => string;
}

export interface GovernedSdkEventAdapter {
  readonly publish: (
    tenantId: string,
    correlationId: string,
    traceId: string,
  ) => Readonly<{
    tenantId: string;
    correlationId: string;
    traceId: string;
  }>;
}

export function createGovernedSdkApiAdapter(
  moduleId: string,
  contractVersion: string,
): GovernedSdkApiAdapter {
  if (!/^[a-z][a-z0-9-]*$/.test(moduleId)) {
    throw new Error('Adapter module ID is invalid.');
  }
  if (!/^\d+\.\d+\.\d+$/.test(contractVersion)) {
    throw new Error('Adapter contract version is invalid.');
  }
  return Object.freeze({
    invoke: (
      requestedVersion: string,
      operationId: string,
      tenantId: string,
    ): string => {
      if (requestedVersion !== contractVersion) {
        throw new Error('Unsupported canonical API contract version.');
      }
      if (!operationId.trim() || !tenantId.trim()) {
        throw new Error('Canonical API operation context is invalid.');
      }
      return `${moduleId}.${operationId}@${contractVersion}:${tenantId}`;
    },
  });
}

export function createGovernedSdkEventAdapter(
  moduleId: string,
  contractVersion: string,
): GovernedSdkEventAdapter {
  if (!/^[a-z][a-z0-9-]*$/.test(moduleId)) {
    throw new Error('Event adapter module ID is invalid.');
  }
  if (!/^\d+\.\d+\.\d+$/.test(contractVersion)) {
    throw new Error('Event adapter contract version is invalid.');
  }
  return Object.freeze({
    publish: (
      tenantId: string,
      correlationId: string,
      traceId: string,
    ) => {
      if (
        !tenantId.trim() ||
        !correlationId.trim() ||
        !traceId.trim()
      ) {
        throw new Error('Governed Event context is incomplete.');
      }
      return Object.freeze({ tenantId, correlationId, traceId });
    },
  });
}

export function renderStandaloneExtensionScaffold(
  input: StandaloneExtensionInput,
): readonly StandaloneExtensionFile[] {
  if (!/^[a-z][a-z0-9-]*$/.test(input.moduleId)) {
    throw new Error('Standalone extension module ID is invalid.');
  }
  if (!/^\d+\.\d+\.\d+$/.test(input.contractVersion)) {
    throw new Error('Standalone extension contract version is invalid.');
  }
  return Object.freeze([
    Object.freeze({
      relativePath: 'package.json',
      content: JSON.stringify({
        name: `@partner/${input.moduleId}`,
        version: input.contractVersion,
        private: true,
        type: 'module',
      }, null, 2),
    }),
    Object.freeze({
      relativePath: 'src/index.ts',
      content:
`import { createSdkContext, createIntegrationEventEnvelope } from '@foundation/extension-sdk';

export function initializeExtension() {
  return createSdkContext({
    tenantId: 'tenant-placeholder',
    correlationId: 'correlation-placeholder',
    traceId: 'trace-placeholder',
  });
}

export function publishCompatibleEvent() {
  const context = initializeExtension();
  return createIntegrationEventEnvelope(
    context,
    {
      eventType: '${input.moduleId}.Changed',
      schemaVersion: '${input.contractVersion}',
      sourceModuleId: '${input.moduleId}',
    },
    {},
  );
}
`,
    }),
  ]);
}
