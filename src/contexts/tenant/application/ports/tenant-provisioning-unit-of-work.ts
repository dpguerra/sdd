import type {
  ProvisioningResult,
  TenantProvisioningCommand,
} from '../tenant-lifecycle';
import type { Tenant } from '../../domain/tenant';

export interface TenantProvisioningEffects {
  recordCreation(command: TenantProvisioningCommand, tenant: Tenant): Promise<void>;
}

export interface TenantProvisioningUnitOfWork {
  provision(command: TenantProvisioningCommand): Promise<ProvisioningResult>;
}
