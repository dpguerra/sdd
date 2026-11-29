export interface TenantTokenPrincipal {
  readonly principalId: string;
  readonly sessionId: string;
  readonly tenantId: string;
  readonly roles: readonly string[];
}

export interface TenantTokenVerifierPort {
  verify(authorization: string | undefined): Promise<TenantTokenPrincipal>;
}
