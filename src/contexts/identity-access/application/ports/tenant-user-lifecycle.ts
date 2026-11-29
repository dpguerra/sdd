export interface TenantUserView {
  readonly id: string;
  readonly tenantId: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly string[];
  readonly status: 'active' | 'deactivated';
  readonly createdAt: string;
  readonly lastLoginAt: string | null;
  readonly version: number;
}

export interface TenantUserLifecyclePort {
  read(tenantId: string, userId: string): Promise<TenantUserView | null>;
  deactivate(input: {
    readonly tenantId: string;
    readonly userId: string;
    readonly expectedVersion: number;
    readonly now: string;
  }): Promise<
    | { readonly outcome: 'updated'; readonly user: TenantUserView }
    | { readonly outcome: 'not_found' }
    | { readonly outcome: 'precondition_failed' }
  >;
}
