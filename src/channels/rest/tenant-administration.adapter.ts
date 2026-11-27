import { ValidationError } from '../../shared/application/errors/error-hierarchy';

export const TENANT_ADMINISTRATION_OPERATIONS = [
  'createTenant',
  'getTenant',
  'updateTenant',
  'setTenantSuspension',
  'bootstrapTenantAdministrator',
  'listTenantConfigurations',
  'getTenantConfiguration',
  'putTenantConfiguration',
  'listDelegatedAdminGrants',
  'createDelegatedAdminGrant',
  'revokeDelegatedAdminGrant',
] as const;

export type TenantAdministrationOperation =
  (typeof TENANT_ADMINISTRATION_OPERATIONS)[number];

export function mapTenantAdministrationOperation(
  operationId: string,
): TenantAdministrationOperation {
  if (
    !TENANT_ADMINISTRATION_OPERATIONS.some(
      (operation) => operation === operationId,
    )
  ) {
    throw new ValidationError(
      'Operation is not a contracted tenant administration capability.',
    );
  }
  return operationId as TenantAdministrationOperation;
}
