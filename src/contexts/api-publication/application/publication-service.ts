import {
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
} from '../../../shared/application/security/request-context';
import {
  GatewayRoutePublication,
  createRoutePublication,
  transitionRoutePublication,
} from '../domain/gateway-route-publication';
import {
  GatewayManagementPort,
  GatewayRouteTarget,
} from './ports/gateway-management';
import {
  CanonicalApiDeclaration,
  ExposureGateEvidence,
  PublishableOperation,
  RoutePublicationMetadata,
  validateCanonicalDeclaration,
  validateRoutePublicationMetadata,
} from './validate-api-declaration';

export interface RoutePublicationStore {
  save(route: GatewayRoutePublication): Promise<void>;
  get(id: string): Promise<GatewayRoutePublication | null>;
}

export interface PublicationDependencies {
  readonly authorization: AuthorizationPort;
  readonly gateway: GatewayManagementPort;
  readonly store: RoutePublicationStore;
  readonly clock: { now(): string };
}

export interface PublicationRequest {
  readonly id: string;
  readonly moduleId: string;
  readonly moduleInstallationId: string;
  readonly canonicalDeclaration: CanonicalApiDeclaration;
  readonly operations: readonly PublishableOperation[];
  readonly operationId: string;
  readonly routePublicationMetadataId: string;
  readonly gateEvidence: ExposureGateEvidence;
  readonly configuration: Readonly<Record<string, unknown>>;
  readonly routeMetadata: RoutePublicationMetadata;
  readonly capabilityAvailable: boolean;
}

function requirePlatformOperator(context: RequestContext): void {
  if (context.scope.kind !== 'platform') {
    throw new AuthorizationError(
      'API publication requires platform operator authority.',
    );
  }
  if (
    !context.principal.principalId.trim() ||
    !context.principal.sessionId.trim() ||
    !context.correlationId.trim()
  ) {
    throw new AuthorizationError(
      'API publication requires valid authorization context.',
    );
  }
}

export async function registerPublication(
  context: RequestContext,
  request: PublicationRequest,
  dependencies: PublicationDependencies,
): Promise<GatewayRoutePublication> {
  requirePlatformOperator(context);
  await requireAuthorization(
    dependencies.authorization,
    context,
    'registerGatewayRoute',
  );
  if (!request.capabilityAvailable) {
    throw new AuthorizationError('Capability is unavailable.');
  }
  validateRoutePublicationMetadata(request.routeMetadata);
  if (
    request.routeMetadata.contractVersion !==
    request.canonicalDeclaration.contractVersion
  ) {
    throw new ValidationError(
      'Route publication contract version does not match the declaration.',
    );
  }
  const failures = validateCanonicalDeclaration(
    request.canonicalDeclaration,
    request.operations,
    request.gateEvidence,
  );
  if (failures.length > 0) {
    throw new ValidationError(
      `Publication gates failed: ${failures.join(', ')}`,
    );
  }
  const operation = request.operations.find(
    (item) =>
      item.canonicalApiDeclarationId === request.canonicalDeclaration.id &&
      item.operationName === request.operationId,
  );
  if (operation === undefined) {
    throw new ValidationError('Publishable operation is missing.');
  }
  const now = dependencies.clock.now();
  let route = createRoutePublication({
    id: request.id,
    moduleId: request.moduleId,
    moduleInstallationId: request.moduleInstallationId,
    canonicalApiDeclarationId: request.canonicalDeclaration.id,
    publishableOperationId: operation.id,
    supportedContractVersion: request.canonicalDeclaration.contractVersion,
    routePublicationMetadataId: request.routePublicationMetadataId,
    correlationId: context.correlationId,
    now,
  });
  route = transitionRoutePublication(route, 'validating', now);
  route = transitionRoutePublication(route, 'activating', now);

  const target: GatewayRouteTarget = {
    moduleId: request.moduleId,
    operationId: operation.operationName,
    contractVersion: request.canonicalDeclaration.contractVersion,
    validatedConfiguration: request.configuration,
  };
  const response = await dependencies.gateway.register(target);
  if (response.outcome === 'unavailable') {
    route = transitionRoutePublication(route, 'incomplete', now, {
      controlPlaneStatus: 'unavailable',
      dataPlaneStatus: 'active',
      discrepancyReason:
        response.discrepancyReason ?? 'Gateway control plane unavailable',
    });
  } else if (response.outcome === 'failed') {
    route = transitionRoutePublication(route, 'incomplete', now, {
      controlPlaneStatus: 'available',
      dataPlaneStatus: 'withdrawn',
      discrepancyReason:
        response.discrepancyReason ?? 'Gateway activation failed',
    });
  } else {
    route = transitionRoutePublication(route, 'active', now, {
      validationEvidence: ['contract', 'architecture', 'security', 'tenant'],
      lastValidatedConfiguration:
        response.lastValidatedConfiguration ?? request.configuration,
      lastValidatedAt: now,
      dataPlaneStatus: 'active',
      controlPlaneStatus: 'available',
      discrepancyReason: null,
    });
  }
  await dependencies.store.save(route);
  return route;
}

export async function withdrawPublication(
  context: RequestContext,
  routeId: string,
  dependencies: PublicationDependencies,
): Promise<GatewayRoutePublication> {
  requirePlatformOperator(context);
  await requireAuthorization(
    dependencies.authorization,
    context,
    'withdrawGatewayRoute',
  );
  const existing = await dependencies.store.get(routeId);
  if (existing === null) {
    throw new ValidationError('Route publication was not found.');
  }
  const now = dependencies.clock.now();
  let route = transitionRoutePublication(existing, 'withdrawing', now);
  const target: GatewayRouteTarget = {
    moduleId: existing.moduleId,
    operationId: existing.publishableOperationId,
    contractVersion: existing.supportedContractVersion,
    validatedConfiguration:
      existing.lastValidatedConfiguration ?? Object.freeze({}),
  };
  const response = await dependencies.gateway.withdraw(target);
  if (response.outcome === 'unavailable') {
    route = transitionRoutePublication(route, 'incomplete', now, {
      controlPlaneStatus: 'unavailable',
      dataPlaneStatus: 'active',
      discrepancyReason:
        response.discrepancyReason ?? 'Gateway withdrawal is incomplete',
    });
  } else if (response.outcome === 'failed') {
    route = transitionRoutePublication(route, 'incomplete', now, {
      controlPlaneStatus: 'available',
      dataPlaneStatus: 'active',
      discrepancyReason:
        response.discrepancyReason ?? 'Gateway withdrawal failed',
    });
  } else {
    route = transitionRoutePublication(route, 'withdrawn', now, {
      dataPlaneStatus: 'withdrawn',
      controlPlaneStatus: 'available',
      discrepancyReason: null,
    });
  }
  await dependencies.store.save(route);
  return route;
}

export async function updatePublication(
  context: RequestContext,
  routeId: string,
  configuration: Readonly<Record<string, unknown>>,
  dependencies: PublicationDependencies,
): Promise<GatewayRoutePublication> {
  requirePlatformOperator(context);
  await requireAuthorization(
    dependencies.authorization,
    context,
    'updateGatewayRoute',
  );
  const existing = await dependencies.store.get(routeId);
  if (existing === null) {
    throw new ValidationError('Route publication was not found.');
  }
  const now = dependencies.clock.now();
  let route = transitionRoutePublication(existing, 'updating', now);
  const target: GatewayRouteTarget = {
    moduleId: existing.moduleId,
    operationId: existing.publishableOperationId,
    contractVersion: existing.supportedContractVersion,
    validatedConfiguration: configuration,
  };
  const response = await dependencies.gateway.update(target);
  if (response.outcome === 'unavailable') {
    route = transitionRoutePublication(route, 'incomplete', now, {
      controlPlaneStatus: 'unavailable',
      discrepancyReason:
        response.discrepancyReason ?? 'Gateway update is paused',
    });
  } else if (response.outcome === 'failed') {
    route = transitionRoutePublication(route, 'incomplete', now, {
      controlPlaneStatus: 'available',
      discrepancyReason: response.discrepancyReason ?? 'Gateway update failed',
    });
  } else {
    route = transitionRoutePublication(route, 'active', now, {
      lastValidatedConfiguration:
        response.lastValidatedConfiguration ?? configuration,
      lastValidatedAt: now,
      dataPlaneStatus: 'active',
      controlPlaneStatus: 'available',
      discrepancyReason: null,
    });
  }
  await dependencies.store.save(route);
  return route;
}

export async function disablePublication(
  context: RequestContext,
  routeId: string,
  dependencies: PublicationDependencies,
): Promise<GatewayRoutePublication> {
  requirePlatformOperator(context);
  await requireAuthorization(
    dependencies.authorization,
    context,
    'disableGatewayRoute',
  );
  const existing = await dependencies.store.get(routeId);
  if (existing === null) {
    throw new ValidationError('Route publication was not found.');
  }
  const now = dependencies.clock.now();
  let route = transitionRoutePublication(existing, 'disabling', now);
  const target: GatewayRouteTarget = {
    moduleId: existing.moduleId,
    operationId: existing.publishableOperationId,
    contractVersion: existing.supportedContractVersion,
    validatedConfiguration:
      existing.lastValidatedConfiguration ?? Object.freeze({}),
  };
  const response = await dependencies.gateway.disable(target);
  if (response.outcome === 'unavailable') {
    route = transitionRoutePublication(route, 'incomplete', now, {
      controlPlaneStatus: 'unavailable',
      dataPlaneStatus: 'active',
      discrepancyReason:
        response.discrepancyReason ?? 'Gateway disablement is incomplete',
    });
  } else if (response.outcome === 'failed') {
    route = transitionRoutePublication(route, 'incomplete', now, {
      controlPlaneStatus: 'available',
      dataPlaneStatus: 'active',
      discrepancyReason:
        response.discrepancyReason ?? 'Gateway disablement failed',
    });
  } else {
    route = transitionRoutePublication(route, 'disabled', now, {
      dataPlaneStatus: 'withdrawn',
      controlPlaneStatus: 'available',
      discrepancyReason: null,
    });
  }
  await dependencies.store.save(route);
  return route;
}

export async function revalidateApplicationCapability(
  route: GatewayRoutePublication,
  capabilityAvailable: boolean,
  hasValidAuthorizationContext: boolean,
  now: string,
): Promise<GatewayRoutePublication> {
  if (!capabilityAvailable || !hasValidAuthorizationContext) {
    let suspended = transitionRoutePublication(route, 'suspending', now, {
      dataPlaneStatus: 'withdrawn',
      discrepancyReason:
        'Capability or application authorization context is unavailable',
    });
    suspended = transitionRoutePublication(suspended, 'suspended', now, {
      dataPlaneStatus: 'withdrawn',
      discrepancyReason:
        'Capability or application authorization context is unavailable',
    });
    return suspended;
  }
  return route;
}
