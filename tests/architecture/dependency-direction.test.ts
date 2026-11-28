import { describe, expect, it } from 'vitest';
import {
  certifySourceText,
  certifyArchitecture,
} from '../../src/contexts/governance/application/architecture-certification';

describe('US13 dependency inversion certification', () => {
  it('accepts inward application ports and pure domain collaborators', () => {
    expect(
      certifySourceText(
        'src/contexts/example/domain/domain-model.ts',
        'export interface Money { readonly cents: number }\n',
      ),
    ).toEqual([]);
    expect(
      certifySourceText(
        'src/contexts/example/application/use-case.ts',
        "import { Money } from '../domain/domain-model';\nexport interface Repository { save(value: Money): Promise<void> }\n",
      ),
    ).toEqual([]);
  });

  it('rejects framework, ORM, broker, provider and Gateway leakage', () => {
    for (const [path, text, boundary] of [
      [
        'src/contexts/example/domain/model.ts',
        "import '@nestjs/common';",
        'domain',
      ],
      [
        'src/contexts/example/domain/model.ts',
        "import '@prisma/client';",
        'domain',
      ],
      [
        'src/contexts/example/application/use-case.ts',
        "import { PrismaClient } from '@prisma/client';",
        'application',
      ],
      [
        'src/contexts/example/application/use-case.ts',
        "import amqplib from 'amqplib';",
        'application',
      ],
      [
        'src/contexts/example/domain/model.ts',
        "import { DnsProviderSdk } from '@provider/dns-sdk';",
        'domain',
      ],
      [
        'src/contexts/example/application/use-case.ts',
        "import gatewayAdmin from '@gateway/admin-sdk';",
        'application',
      ],
    ] as const) {
      expect(certifySourceText(path, text)).toEqual([
        expect.objectContaining({
          boundary,
          source: expect.stringContaining(path),
          remediation: expect.any(String),
        }),
      ]);
    }
  });

  it('certifies the repository and reports actionable source locations', () => {
    const result = certifyArchitecture('src');
    expect(
      result.findings.every(
        (finding) =>
          finding.source.length > 0 &&
          finding.line >= 1 &&
          finding.remediation.length > 0,
      ),
    ).toBe(true);
  });

  it('SC-048 checks every current exported infrastructure class for an inward port', () => {
    const result = certifyArchitecture('src');
    expect(result.findings.filter((finding) => finding.boundary === 'infrastructure')).toEqual([]);
  });

  it('SC-048 rejects an infrastructure adapter without an inner-owned port', () => {
    const compliant = certifySourceText(
      'src/contexts/example/infrastructure/example-adapter.ts',
      "import { ExamplePort } from '../application/ports/example'; export class ExampleAdapter implements ExamplePort { execute(): void {} }",
    );
    expect(compliant).toEqual([]);
    const findings = certifySourceText(
      'src/contexts/example/infrastructure/example-adapter.ts',
      'export class ExampleRepository { execute(): void {} }',
    );
    expect(findings.map((finding) => finding.remediation).join(' ')).toMatch(/port/i);
    const vendor = certifySourceText(
      'src/contexts/example/infrastructure/example-adapter.ts',
      "import { VendorPort } from '@provider/sdk'; export class ExampleAdapter implements VendorPort {}",
    );
    expect(vendor.map((finding) => finding.remediation).join(' ')).toMatch(/port/i);
  });
});
