import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateOwnershipMap } from './task-row-ownership';

const tasks = readFileSync(
  'specs/001-platform-core-foundation/tasks.md',
  'utf8',
);
const register = readFileSync(
  'evidence/reports/defect-register.md',
  'utf8',
);

describe('outbox task-row ownership', () => {
  const map = generateOwnershipMap(tasks, register);

  it('assigns T050–T053 primary ownership, within FR-001–FR-145, only to FR-014, FR-059 and FR-069', () => {
    const owned = Object.entries(map)
      .filter(([id]) => {
        const number = Number(id.slice(3));
        return id.startsWith('FR-') && number <= 145;
      })
      .filter(([, ownership]) =>
        ownership.primary.some((task) =>
          ['T050', 'T051', 'T052', 'T053'].includes(task),
        ),
      )
      .map(([id, ownership]) => [id, ownership.primary] as const);
    expect(owned).toEqual([
      ['FR-014', expect.arrayContaining(['T051', 'T052', 'T053'])],
      ['FR-059', expect.arrayContaining(['T052'])],
      ['FR-069', expect.arrayContaining(['T053'])],
    ]);
  });

  it('leaves FR-146 conditional ownership unchanged', () => {
    expect(map['FR-146']?.primary).toEqual(
      expect.arrayContaining(['T044', 'T045', 'T046', 'T047', 'T048', 'T049', 'T050', 'T051', 'T052', 'T053']),
    );
  });

  it('keeps T050 as reference, not primary, for FR-014 and FR-059', () => {
    expect(map['FR-014']?.primary).not.toContain('T050');
    expect(map['FR-014']?.reference).toContain('T050');
    expect(map['FR-059']?.primary).not.toContain('T050');
    expect(map['FR-059']?.reference).toContain('T050');
  });

  it('marks T051 and T053 textCited for FR-014', () => {
    expect(map['FR-014']?.textCited).toEqual(
      expect.arrayContaining(['T051', 'T053']),
    );
  });

  it('rejects T050–T053 as primary owner of FR-070 or FR-107', () => {
    for (const id of ['FR-070', 'FR-107']) {
      for (const task of ['T050', 'T051', 'T052', 'T053']) {
        expect(map[id]?.primary).not.toContain(task);
      }
    }
  });

  it('contains every FR-001–FR-160 exactly once in the crosswalk', () => {
    const rows = tasks
      .split(/\r?\n/)
      .filter((line) => /^\|\s*FR-\d{3}/.test(line));
    const ids = rows.flatMap((row) => {
      const match = /^\|\s*FR-(\d{3})(?:[–-](\d{3}))?\s*\|/.exec(row);
      if (!match?.[1]) return [];
      const first = Number(match[1]);
      const last = Number(match[2] ?? first);
      return Array.from(
        { length: last - first + 1 },
        (_, index) => `FR-${String(first + index).padStart(3, '0')}`,
      );
    });
    expect(ids).toHaveLength(160);
    expect(new Set(ids).size).toBe(160);
  });
});
