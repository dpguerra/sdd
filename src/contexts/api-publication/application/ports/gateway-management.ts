export interface GatewayRouteTarget {
  readonly moduleId: string;
  readonly operationId: string;
  readonly contractVersion: string;
  readonly validatedConfiguration: Readonly<Record<string, unknown>>;
}

export interface GatewayControlResponse {
  readonly outcome: 'accepted' | 'unavailable' | 'failed';
  readonly lastValidatedConfiguration?: Readonly<Record<string, unknown>>;
  readonly discrepancyReason?: string;
}

export interface GatewayManagementPort {
  register(route: GatewayRouteTarget): Promise<GatewayControlResponse>;
  update(route: GatewayRouteTarget): Promise<GatewayControlResponse>;
  disable(route: GatewayRouteTarget): Promise<GatewayControlResponse>;
  withdraw(route: GatewayRouteTarget): Promise<GatewayControlResponse>;
  revalidate(route: GatewayRouteTarget): Promise<GatewayControlResponse>;
}
