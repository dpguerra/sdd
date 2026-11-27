import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function filesUnder(directory: string): readonly string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

describe('standalone extension SDK boundaries', () => {
  it('exports no Core-private, broker, provider or cross-module persistence dependencies', () => {
    const files = filesUnder('packages/extension-sdk');
    for (const file of files) {
      if (!file.endsWith('.ts') && !file.endsWith('.json')) continue;
      const content = readFileSync(file, 'utf8');
      expect(content).not.toMatch(/amqplib|rabbitmq|kafka|prisma|@nestjs|sendgrid|smtp/i);
      expect(content).not.toMatch(/src\/contexts\/(?!governance)/);
      expect(content).not.toMatch(/anotherModule|foreignPersistence|crossModuleSql/i);
    }
  });

  it('rejects prohibited broker declarations in standalone scaffolding', () => {
    const source = readFileSync(
      'packages/extension-sdk/src/scaffold/standalone-extension.ts',
      'utf8',
    );
    expect(source).not.toContain('amqplib');
    expect(source).not.toContain('GatewayProduct');
  });
});
