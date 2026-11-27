import { readFileSync, existsSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { load } from 'js-yaml';
import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface ContractValidationResult {
  readonly contractCount: number;
  readonly missing: readonly string[];
  readonly childProvisioningRoutes: readonly string[];
  readonly notificationRoutes: readonly string[];
  readonly passed: boolean;
}

export function validateFoundationContracts(
  openApiPath: string,
  integrationEventPath: string,
  jsonContractPaths: readonly string[],
): ContractValidationResult {
  const missing = jsonContractPaths.filter((path) => !existsSync(path));
  if (missing.length > 0) {
    return Object.freeze({
      contractCount: jsonContractPaths.length,
      missing: Object.freeze(missing),
      childProvisioningRoutes: Object.freeze([]),
      notificationRoutes: Object.freeze([]),
      passed: false,
    });
  }
  const openApiText = readFileSync(openApiPath, 'utf8');
  const openApi = load(openApiText) as {
    readonly paths?: Readonly<Record<string, unknown>>;
  };
  if (!openApi.paths) throw new ValidationError('OpenAPI paths are missing.');
  const childProvisioningRoutes = Object.keys(openApi.paths).filter((path) =>
    /child-provision|provisioning-request/i.test(path),
  );
  const notificationRoutes = Object.keys(openApi.paths).filter((path) =>
    /notification/i.test(path),
  );
  const eventDocument = load(readFileSync(integrationEventPath, 'utf8'));
  const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
  addFormats(ajv);
  if (typeof eventDocument !== 'object' || eventDocument === null) {
    throw new ValidationError('Integration event contract is invalid.');
  }
  for (const contractPath of jsonContractPaths) {
    const contract = JSON.parse(readFileSync(contractPath, 'utf8')) as object;
    ajv.validateSchema(contract);
  }
  const passed =
    childProvisioningRoutes.length === 0 &&
    notificationRoutes.length === 0 &&
    missing.length === 0;
  return Object.freeze({
    contractCount: jsonContractPaths.length + 2,
    missing: Object.freeze(missing),
    childProvisioningRoutes: Object.freeze(childProvisioningRoutes),
    notificationRoutes: Object.freeze(notificationRoutes),
    passed,
  });
}
