import { DomainError } from '../../../shared/domain/domain-error';

export class RoutePublicationError extends DomainError {
  constructor(message: string) {
    super(message, 'ROUTE_PUBLICATION_VIOLATION');
  }
}

export type RoutePublicationStatus =
  | 'draft'
  | 'validating'
  | 'rejected'
  | 'activating'
  | 'active'
  | 'updating'
  | 'disabling'
  | 'disabled'
  | 'withdrawing'
  | 'withdrawn'
  | 'suspending'
  | 'suspended'
  | 'incomplete';

export interface GatewayRoutePublication {
  readonly id: string;
  readonly moduleId: string;
  readonly moduleInstallationId: string;
  readonly canonicalApiDeclarationId: string;
  readonly publishableOperationId: string;
  readonly supportedContractVersion: string;
  readonly routePublicationMetadataId: string;
  readonly status: RoutePublicationStatus;
  readonly validationEvidence: readonly string[];
  readonly lastValidatedConfiguration: Readonly<Record<string, unknown>> | null;
  readonly lastValidatedAt: string | null;
  readonly dataPlaneStatus: 'active' | 'paused' | 'withdrawn' | 'unknown';
  readonly controlPlaneStatus: 'available' | 'unavailable';
  readonly discrepancyReason: string | null;
  readonly correlationId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export function createRoutePublication(input: {
  readonly id: string;
  readonly moduleId: string;
  readonly moduleInstallationId: string;
  readonly canonicalApiDeclarationId: string;
  readonly publishableOperationId: string;
  readonly supportedContractVersion: string;
  readonly routePublicationMetadataId: string;
  readonly correlationId: string;
  readonly now: string;
}): GatewayRoutePublication {
  for (const [name, value] of Object.entries(input)) {
    if (
      name !== 'now' &&
      (typeof value !== 'string' || value.trim().length === 0)
    ) {
      throw new RoutePublicationError(`${name} is required.`);
    }
  }
  if (!Number.isFinite(Date.parse(input.now))) {
    throw new RoutePublicationError('Valid timestamps are required.');
  }
  return Object.freeze({
    ...input,
    status: 'draft',
    validationEvidence: Object.freeze([]),
    lastValidatedConfiguration: null,
    lastValidatedAt: null,
    dataPlaneStatus: 'unknown',
    controlPlaneStatus: 'available',
    discrepancyReason: null,
    createdAt: input.now,
    updatedAt: input.now,
  });
}

export function transitionRoutePublication(
  route: GatewayRoutePublication,
  status: RoutePublicationStatus,
  now: string,
  updates: {
    readonly validationEvidence?: readonly string[];
    readonly lastValidatedConfiguration?: Readonly<Record<string, unknown>>;
    readonly lastValidatedAt?: string;
    readonly dataPlaneStatus?: GatewayRoutePublication['dataPlaneStatus'];
    readonly controlPlaneStatus?: GatewayRoutePublication['controlPlaneStatus'];
    readonly discrepancyReason?: string | null;
  } = {},
): GatewayRoutePublication {
  if (!Number.isFinite(Date.parse(now))) {
    throw new RoutePublicationError('Valid timestamps are required.');
  }
  const allowed: Partial<
    Record<RoutePublicationStatus, readonly RoutePublicationStatus[]>
  > = {
    draft: ['validating', 'rejected'],
    validating: ['rejected', 'activating'],
    activating: ['active', 'incomplete'],
    active: ['updating', 'disabling', 'withdrawing', 'suspending'],
    updating: ['active', 'incomplete'],
    disabling: ['disabled', 'incomplete'],
    withdrawing: ['withdrawn', 'incomplete'],
    suspending: ['suspended', 'incomplete'],
    suspended: ['withdrawn'],
  };
  if (!allowed[route.status]?.includes(status)) {
    throw new RoutePublicationError(
      `Route transition ${route.status} -> ${status} is not allowed.`,
    );
  }
  return Object.freeze({
    ...route,
    status,
    validationEvidence: updates.validationEvidence
      ? Object.freeze([...updates.validationEvidence])
      : route.validationEvidence,
    lastValidatedConfiguration:
      updates.lastValidatedConfiguration ?? route.lastValidatedConfiguration,
    lastValidatedAt: updates.lastValidatedAt ?? route.lastValidatedAt,
    dataPlaneStatus: updates.dataPlaneStatus ?? route.dataPlaneStatus,
    controlPlaneStatus: updates.controlPlaneStatus ?? route.controlPlaneStatus,
    discrepancyReason:
      updates.discrepancyReason === undefined
        ? route.discrepancyReason
        : updates.discrepancyReason,
    updatedAt: now,
  });
}
