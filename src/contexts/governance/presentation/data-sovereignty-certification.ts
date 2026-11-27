import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { PersistenceCertificationFinding } from '../application/data-sovereignty-certification';

export interface DataSovereigntyCertificationPresentation {
  readonly moduleId: string;
  readonly certified: boolean;
  readonly available: boolean;
  readonly findings: readonly {
    readonly boundary: 'private-persistence';
    readonly source: string;
    readonly remediation: string;
  }[];
}

export function presentDataSovereigntyCertification(
  moduleId: string,
  findings: readonly PersistenceCertificationFinding[],
): DataSovereigntyCertificationPresentation {
  if (!moduleId.trim()) {
    throw new ValidationError('Module id is required.');
  }
  const safeFindings = Object.freeze(
    findings.map((finding) =>
      Object.freeze({
        boundary: finding.boundary,
        source: finding.source,
        remediation: finding.remediation,
      }),
    ),
  );
  const certified = safeFindings.length === 0;
  return Object.freeze({
    moduleId,
    certified,
    available: certified,
    findings: safeFindings,
  });
}
