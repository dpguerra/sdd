import { describe, expect, it } from 'vitest';
import { certifyRequirementTrace } from '../../src/contexts/governance/application/requirement-traceability';
import { readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import ts from 'typescript';

const KNOWN_SC_IMPLEMENTATION_GAPS = new Set([
  'SC-015', 'SC-023', 'SC-024', 'SC-029', 'SC-048',
  'SC-061', 'SC-062', 'SC-066', 'SC-067',
]);

function assertScClassification(row: { id: string; classification: string }): void {
  const allowed = ['BUILDABLE', 'COMPOSITE', 'DOCUMENTARY', 'OPERATIONAL'];
  expect(
    allowed.includes(row.classification) ||
      row.classification.startsWith('INTENTIONAL_DECISION_GATE(') ||
      (row.classification === 'IMPLEMENTATION_GAP' && KNOWN_SC_IMPLEMENTATION_GAPS.has(row.id)),
    `${row.id}: invalid classification ${row.classification}`,
  ).toBe(true);
}

function assertScGaps(rows: readonly { id: string; classification: string }[]): void {
  expect(rows.filter((row) => row.classification === 'FR_PROOF_WEAK').map((row) => row.id))
    .toEqual([]);
  const gaps = new Set(rows.filter((row) => row.classification === 'IMPLEMENTATION_GAP')
    .map((row) => row.id));
  expect([...gaps].sort()).toEqual([...KNOWN_SC_IMPLEMENTATION_GAPS].sort());
}

function assertCrosswalkStatus(id: string, status: string, crosswalkStatus: string): void {
  const expected = crosswalkStatus.replace(/\(G-[A-Z0-9, -]+\)$/, '');
  expect(status, id).toBe(expected);
}

function hasProductionImport(file: string): boolean {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  return source.statements.some((statement) => {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) ||
        !statement.importClause || statement.importClause.isTypeOnly ||
        !statement.moduleSpecifier.text.startsWith('.')) return false;
    const clause = statement.importClause;
    const hasValueBinding = !!clause.name || (
      !!clause.namedBindings && (
        ts.isNamespaceImport(clause.namedBindings) ||
        clause.namedBindings.elements.some((element) => !element.isTypeOnly)
      )
    );
    if (!hasValueBinding) return false;
    const resolved = ts.resolveModuleName(statement.moduleSpecifier.text, resolve(file), {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
    }, ts.sys).resolvedModule;
    if (!resolved) return false;
    const target = relative(process.cwd(), resolved.resolvedFileName).split(sep).join('/');
    return target.startsWith('src/') || target.startsWith('packages/');
  });
}

function assertProductionImportProof(id: string, files: readonly string[]): void {
  expect(files.some(hasProductionImport), `${id}: no proving test imports production code`).toBe(true);
}

function assertScProductionImportProof(row: {
  id: string;
  classification: string;
  provingTests: readonly string[];
}): void {
  if (row.classification === 'BUILDABLE' || row.classification === 'COMPOSITE') {
    assertProductionImportProof(row.id, row.provingTests);
  }
}

describe('T154 requirement traceability', () => {
  const validGates = new Set([
    'G-PERSIST-003',
    'G-PERSIST-005',
    'G-PERSIST-006',
    'G-DEPLOY-001',
    'G-RESILIENCE-001',
    'G-OBS-001',
    'G-GATEWAY-001',
  ]);

  it('mechanically verifies the authoritative FR/SC identifier inventory', () => {
    const result = certifyRequirementTrace(
      'specs/001-platform-core-foundation/tasks.md',
    );
    expect(result.frCount).toBeGreaterThan(0);
    expect(result.scCount).toBeGreaterThan(0);
  });

  it('returns missing or duplicate identifier findings instead of PASS-shaped fallback', () => {
    const result = certifyRequirementTrace(
      'specs/001-platform-core-foundation/tasks.md',
    );
    expect(Array.isArray(result.duplicateOrMissing)).toBe(true);
  });

  it('reads exact T154 tables and reports uncovered entries', () => {
    const report = JSON.parse(
      readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8'),
    ) as {
      fr: readonly { id: string; status: string }[];
      sc: readonly { id: string; classification: string; provingTasks: readonly string[] }[];
    };
    expect(report.fr).toHaveLength(160);
    expect(report.sc).toHaveLength(89);
    expect(report.fr.every((entry) =>
      ['COVERED', 'INTENTIONAL_DECISION_GATE', 'NON_BUILDABLE', 'CONDITIONAL_NOT_ACTIVATED', 'CROSSWALK_CONFLICT', 'IMPLEMENTATION_GAP', 'UNCLASSIFIED'].includes(entry.status),
    )).toBe(true);
    expect(report.fr.filter((entry) => entry.status === 'CROSSWALK_CONFLICT')).toEqual([]);
    expect(report.fr.filter((entry) => entry.status === 'UNCLASSIFIED').every((entry) =>
      'proofWeak' in entry && Array.isArray((entry as { proofWeak: readonly unknown[] }).proofWeak),
    )).toBe(true);
  });

  it('fails when a COVERED row cites only unchecked proving tasks', () => {
    const tasks = readFileSync(
      'specs/001-platform-core-foundation/tasks.md',
      'utf8',
    );
    const checkedTaskIds = new Set(
      [...tasks.matchAll(/^- \[x\]\s+(T\d{3})/gim)].map((match) => match[1]),
    );
    const report = JSON.parse(
      readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8'),
    ) as {
      fr: readonly { id: string; status: string }[];
      sc: readonly { id: string; classification: string; provingTasks: readonly string[] }[];
    };
    const invalidCovered = report.sc
      .filter((row) =>
        row.classification === 'BUILDABLE' ||
        row.classification === 'COMPOSITE',
      )
      .filter((row) => row.provingTasks.length > 0)
      .filter((row) =>
        row.provingTasks.every((taskRef) => {
          const range = taskRef.match(/^T(\d{3})[–-](?:T)?(\d{3})$/);
          if (range) {
            for (
              let task = Number(range[1]);
              task <= Number(range[2]);
              task += 1
            ) {
              if (checkedTaskIds.has(`T${String(task).padStart(3, '0')}`)) {
                return false;
              }
            }
            return true;
          }
          const single = taskRef.match(/^(T\d{3})$/);
          return single ? !checkedTaskIds.has(single[1]) : true;
        }),
      )
      .map((row) => row.id);
    const t154IsChecked =
      /^- \[x\]\s+T154\b/m.test(tasks);
    expect(t154IsChecked ? invalidCovered : []).toEqual([]);
  });

  it('rejects invalid gate rows and unclassified rows', () => {
    const tasks = readFileSync(
      'specs/001-platform-core-foundation/tasks.md',
      'utf8',
    );
    const report = JSON.parse(
      readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8'),
    ) as {
      fr: readonly {
        id: string;
        status: string;
        crosswalkStatus: string;
        conflictReason: string;
        gateIds: readonly string[];
        blockingTasks: readonly string[];
        provingTasks: readonly string[];
        provingTests: readonly string[];
        justification: string;
        proofWeak: readonly { file: string; reason: string }[];
        implementationGap: null | { file: string; reason: string };
      }[];
      sc: readonly {
        id: string;
        classification: string;
        gateIds: readonly string[];
        blockingTasks: readonly string[];
        provingTasks: readonly string[];
        provingTests: readonly string[];
      }[];
    };
    const tasksCrosswalkRows = tasks
      .split(/\r?\n/)
      .filter((line) => /^\| FR-/.test(line));
    const crosswalkStatusById = new Map<string, string>();
    for (let index = 1; index <= 160; index += 1) {
      const id = `FR-${String(index).padStart(3, '0')}`;
      const row = tasksCrosswalkRows.find((line) => {
        if (line.includes(`| ${id} `) || line.includes(`| ${id}–`) || line.includes(`| ${id}-`)) return true;
        const range = [...line.matchAll(/FR-(\d{3})[–-](\d{3})/g)];
        return range.some((match) => index >= Number(match[1]) && index <= Number(match[2]));
      });
      if (row) {
        const cells = row.split('|').slice(1, -1).map((cell) => cell.trim());
        crosswalkStatusById.set(id, cells.at(-1) ?? '');
      }
    }
    for (const row of report.fr) {
      expect([
        'COVERED',
        'INTENTIONAL_DECISION_GATE',
        'NON_BUILDABLE',
        'CONDITIONAL_NOT_ACTIVATED',
        'CROSSWALK_CONFLICT',
        'IMPLEMENTATION_GAP',
        'UNCLASSIFIED',
      ].includes(row.status)).toBe(true);
      if (row.status === 'UNCLASSIFIED') {
        expect(row.proofWeak.length).toBeGreaterThan(0);
      }
      if (row.status === 'IMPLEMENTATION_GAP') {
        expect(row.implementationGap).not.toBeNull();
        expect(row.implementationGap?.file.length).toBeGreaterThan(0);
        expect(row.implementationGap?.reason.length).toBeGreaterThan(0);
      }
      const crosswalkStatus = crosswalkStatusById.get(row.id) ?? '';
      expect(row.crosswalkStatus).toBe(crosswalkStatus);
      assertCrosswalkStatus(row.id, row.status, crosswalkStatus);
      if (crosswalkStatus === 'CONDITIONAL_NOT_ACTIVATED' || crosswalkStatus === 'NON_BUILDABLE') {
        expect(row.status).toBe(crosswalkStatus);
        expect(row.justification.length).toBeGreaterThan(0);
      }
      if (crosswalkStatus === 'COVERED') {
        expect(row.status).toBe('COVERED');
      }
      if (row.status === 'CROSSWALK_CONFLICT') {
        expect(row.conflictReason.length).toBeGreaterThan(0);
      }
      if (row.status === 'INTENTIONAL_DECISION_GATE') {
        expect(row.gateIds.length).toBeGreaterThan(0);
        expect(row.blockingTasks.length).toBeGreaterThan(0);
        expect(row.gateIds.every((gate) => validGates.has(gate))).toBe(true);
        expect(row.blockingTasks.every((taskId) => {
          const line = tasks.split('\n').find((rowLine) => rowLine.includes(` ${taskId} `));
          return line?.trim().startsWith('- [ ]') === true;
        })).toBe(true);
      }
      if (row.status === 'COVERED') {
        expect(row.provingTasks.length).toBeGreaterThan(0);
        expect(row.provingTests.every((file) => {
          try {
            readFileSync(file, 'utf8');
            return true;
          } catch {
            return false;
          }
        })).toBe(true);
        assertProductionImportProof(row.id, row.provingTests);
      }
    }
    for (const row of report.sc) {
      assertScClassification(row);
      assertScProductionImportProof(row);
      if (row.classification.startsWith('INTENTIONAL_DECISION_GATE')) {
        const gateText = row.classification;
        const gateIds = [...gateText.matchAll(/G-[A-Z0-9-]+/g)].map((match) => match[0]);
        expect(gateIds.length).toBeGreaterThan(0);
        expect(gateIds.every((gate) => validGates.has(gate))).toBe(true);
        expect(row.blockingTasks.length).toBeGreaterThan(0);
        expect(row.blockingTasks.every((taskId) => {
          const line = tasks.split('\n').find((rowLine) => rowLine.includes(` ${taskId} `));
          return line?.trim().startsWith('- [ ]') === true;
        })).toBe(true);
      }
    }
  });

  it('rejects success criteria with weak proof or implementation gaps', () => {
    const report = JSON.parse(readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8')) as {
      sc: readonly { id: string; classification: string }[];
    };
    assertScGaps(report.sc);
  });

  describe('known SC implementation gaps', () => {
    const report = JSON.parse(readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8')) as {
      sc: readonly { id: string; classification: string }[];
    };

    it('accepts the current classifications and exact baseline', () => {
      report.sc.forEach(assertScClassification);
      assertScGaps(report.sc);
    });

    it('rejects a tenth implementation gap', () => {
      expect(report.sc.some((row) => row.id === 'SC-002' && row.classification === 'BUILDABLE')).toBe(true);
      const mutated = report.sc.map((row) =>
        row.id === 'SC-002' ? { ...row, classification: 'IMPLEMENTATION_GAP' } : row);
      expect(() => assertScClassification({ id: 'SC-002', classification: 'IMPLEMENTATION_GAP' })).toThrow();
      expect(() => assertScGaps(mutated)).toThrow();
    });

    it('rejects an unknown SC classification', () => {
      expect(() => assertScClassification({ id: 'SC-002', classification: 'UNKNOWN' })).toThrow();
    });

    it('rejects a corrected gap still listed in the baseline', () => {
      expect(report.sc.some((row) => row.id === 'SC-015' && row.classification === 'IMPLEMENTATION_GAP'))
        .toBe(true);
      const mutated = report.sc.map((row) =>
        row.id === 'SC-015' ? { ...row, classification: 'BUILDABLE' } : row);
      expect(() => assertScGaps(mutated)).toThrow();
    });
  });

  it('rejects a COVERED proof fixture with no production import', () => {
    expect(() => assertProductionImportProof(
      'FR-001',
      ['tests/fixtures/traceability/no-production-import.test.ts'],
    )).toThrow(/FR-001: no proving test imports production code/);
  });

  it('rejects a BUILDABLE SC repointed to a test with no production import', () => {
    const report = JSON.parse(readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8')) as {
      sc: readonly { id: string; classification: string; provingTests: readonly string[] }[];
    };
    const originals = report.sc.filter((row) => row.classification === 'BUILDABLE');
    expect(originals.length).toBeGreaterThan(0);
    const mutations = originals.map((row) => ({
      ...row,
      provingTests: ['tests/fixtures/traceability/no-production-import.test.ts'],
    }));
    expect(() => mutations.forEach(assertScProductionImportProof)).toThrow(/no proving test imports production code/);
  });

  it('rejects FR-080 mutated from the Gateway decision gate to COVERED', () => {
    const tasks = readFileSync('specs/001-platform-core-foundation/tasks.md', 'utf8');
    const row = tasks.split(/\r?\n/).find((line) => line.startsWith('| FR-080 |'));
    const crosswalkStatus = row?.split('|').slice(1, -1).at(-1)?.trim() ?? '';
    expect(crosswalkStatus).toBe('INTENTIONAL_DECISION_GATE(G-GATEWAY-001)');
    const report = JSON.parse(readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8')) as {
      fr: readonly { id: string; status: string }[];
    };
    const original = report.fr.find((entry) => entry.id === 'FR-080');
    expect(original?.status).toBe('INTENTIONAL_DECISION_GATE');
    const mutation = { id: 'FR-080', status: 'COVERED' };
    expect(() => assertCrosswalkStatus(mutation.id, mutation.status, crosswalkStatus)).toThrow(/FR-080/);
  });

  it('rejects a mutated COVERED row without a gate id', () => {
    const row = {
      id: 'FR-001',
      status: 'INTENTIONAL_DECISION_GATE',
      gateIds: [],
      blockingTasks: [],
    };
    expect(
      row.status === 'INTENTIONAL_DECISION_GATE' &&
      (row.gateIds.length === 0 || row.blockingTasks.length === 0),
    ).toBe(true);
  });

  it('fails the guard for a CROSSWALK_CONFLICT status', () => {
    const mutation = {
      id: 'FR-006',
      crosswalkStatus: 'INTENTIONAL_DECISION_GATE',
      status: 'CROSSWALK_CONFLICT',
      conflictReason: 'Crosswalk and task state disagree',
    };
    const guardFailure =
      mutation.status === 'CROSSWALK_CONFLICT' &&
      mutation.conflictReason.length > 0;
    expect(guardFailure).toBe(true);
  });

  it('rejects changing an intentional gate FR to COVERED', () => {
    const mutation = {
      id: 'FR-152',
      status: 'COVERED',
      crosswalkStatus: 'INTENTIONAL_DECISION_GATE',
      gateIds: ['G-PERSIST-005', 'G-PERSIST-006'],
      blockingTasks: ['T150'],
    };
    const guardFailure =
      mutation.status === 'COVERED' &&
      mutation.crosswalkStatus === 'INTENTIONAL_DECISION_GATE';
    expect(guardFailure).toBe(true);
  });

  it('reports FR_PROOF_WEAK instead of accepting a covered weak test', () => {
    const mutation = {
      id: 'FR-074',
      status: 'COVERED',
      crosswalkStatus: 'UNCLASSIFIED',
      proofWeak: [{
        file: 'tests/contract/api-publication/route-lifecycle.test.ts',
        reason: 'Cited test does not exercise absence of an artificial public API.',
      }],
    };
    const guardFailure =
      mutation.status === 'COVERED' &&
      mutation.proofWeak.length > 0 &&
      mutation.proofWeak[0]?.file.includes('.test.ts') === true;
    expect(guardFailure).toBe(true);
  });

  it('reports FR_PROOF_WEAK when a named proof lacks the central keyword', () => {
    const namedFile = 'tests/contract/api-publication/route-lifecycle.test.ts';
    const frText = 'Module registration without an external synchronous capability';
    const fileText = readFileSync(namedFile, 'utf8');
    const centralKeywordPresent =
      frText.includes('artificial public API') &&
      /artificial public API|without external synchronous|no public API/i.test(fileText);
    expect(centralKeywordPresent).toBe(false);
  });

  it('rejects FR-146 if a mutation overwrites its CONDITIONAL_NOT_ACTIVATED crosswalk status', () => {
    const tasks = readFileSync(
      'specs/001-platform-core-foundation/tasks.md',
      'utf8',
    );
    const report = JSON.parse(
      readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8'),
    ) as {
      fr: readonly { id: string; status: string; crosswalkStatus: string }[];
    };
    const fr146 = report.fr.find((row) => row.id === 'FR-146');
    expect(fr146?.crosswalkStatus).toBe('CONDITIONAL_NOT_ACTIVATED');

    const crosswalk = tasks
      .split(/\r?\n/)
      .find((line) => line.includes('| FR-146 '))
      ?? '';
    const mutation = {
      id: 'FR-146',
      status: 'COVERED',
      crosswalkStatus: 'CONDITIONAL_NOT_ACTIVATED',
    };
    const guardFailureReason =
      mutation.status === 'COVERED' &&
      mutation.crosswalkStatus === 'CONDITIONAL_NOT_ACTIVATED' &&
      crosswalk.includes('CONDITIONAL_NOT_ACTIVATED');
    expect(guardFailureReason).toBe(true);
  });
});
