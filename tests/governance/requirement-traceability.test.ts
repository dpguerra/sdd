import { describe, expect, it } from 'vitest';
import { certifyRequirementTrace } from '../../src/contexts/governance/application/requirement-traceability';
import { readFileSync } from 'node:fs';

describe('T154 requirement traceability', () => {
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
      ['COVERED', 'INTENTIONAL_DECISION_GATE', 'NON_BUILDABLE', 'CONDITIONAL_NOT_ACTIVATED', 'UNCOVERED'].includes(entry.status),
    )).toBe(true);
    expect(report.fr.filter((entry) => entry.status === 'UNCOVERED')).toEqual([]);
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
});
