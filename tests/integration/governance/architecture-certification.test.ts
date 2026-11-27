import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  certifyArchitecture,
  certifySourceText,
} from '../../../src/contexts/governance/application/architecture-certification';
import { createArchitectureCertificationReport } from '../../../src/contexts/governance/application/architecture-certification-report';

describe('independent architecture certification', () => {
  it('returns machine-readable findings with source locations', () => {
    const findings = certifySourceText(
      'src/contexts/example/domain/model.ts',
      "import { PrismaClient } from '@prisma/client';",
    );
    const report = createArchitectureCertificationReport(findings);
    expect(report.passed).toBe(false);
    expect(report.ciBlocked).toBe(true);
    expect(report.findings[0]).toMatchObject({
      source: 'src/contexts/example/domain/model.ts',
      boundary: 'domain',
      prohibitedSpecifier: '@prisma/client',
    });
  });

  it('certifies the whole source tree independently of coverage', () => {
    const result = certifyArchitecture(resolve('src'));
    expect(result.passed).toBe(true);
    expect(
      createArchitectureCertificationReport(result.findings).ciBlocked,
    ).toBe(false);
  });

  it('CI references architecture certification as an independent gate', () => {
    const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
    expect(workflow).toContain('architecture-certification');
  });
});
