import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateOwnershipMap, OwnershipMap } from './task-row-ownership';

const classifications = [
  'DEFECT_BEHAVIOR',
  'DEFECT_NOT_WIRED',
  'PROOF_ONLY',
  'PROVEN',
  'GATED',
  'OPEN_TASK',
  'CONDITIONAL',
  'NON_BUILDABLE',
  'DOCUMENTARY',
] as const;
const classificationPattern = new RegExp(
  `\\|\\s*(${classifications.join('|')})\\b`,
);
const validGates = new Set([
  'G-PERSIST-003',
  'G-PERSIST-005',
  'G-PERSIST-006',
  'G-DEPLOY-001',
  'G-RESILIENCE-001',
  'G-OBS-001',
  'G-GATEWAY-001',
]);
const text = readFileSync('evidence/reports/defect-register.md', 'utf8');
const tasks = readFileSync('specs/001-platform-core-foundation/tasks.md', 'utf8');
const ownershipJson: unknown = JSON.parse(
  readFileSync('evidence/reports/task-row-ownership.json', 'utf8'),
);
const gateStatus: unknown = JSON.parse(
  readFileSync('evidence/reports/decision-gate-status.json', 'utf8'),
);

function registerRows(input: string): string[] {
  return input.split(/\r?\n/).filter((line) =>
    /^\|\s*(?:FR|SC)-\d+\s*\|/.test(line),
  );
}

function rowId(row: string): string {
  const id = /^\|\s*((?:FR|SC)-\d+)\s*\|/.exec(row)?.[1];
  if (id === undefined) throw new TypeError('Invalid register row ID');
  return id;
}

function rowClass(row: string): string {
  const classification = classificationPattern.exec(row)?.[1];
  if (classification === undefined) throw new TypeError(`Unclassified: ${rowId(row)}`);
  return classification;
}

function validateInventory(input: string): void {
  const ids = registerRows(input).map(rowId);
  const expected = [
    ...Array.from({ length: 160 }, (_, index) =>
      `FR-${String(index + 1).padStart(3, '0')}`,
    ),
    ...Array.from({ length: 89 }, (_, index) =>
      `SC-${String(index + 1).padStart(3, '0')}`,
    ),
  ];
  expect(ids.length).toBe(249);
  expect(new Set(ids).size).toBe(249);
  expect([...ids].sort()).toEqual(expected.sort());
}

function validateSummary(input: string): void {
  const counts = new Map<string, number>(
    classifications.map((classification) => [classification, 0]),
  );
  for (const row of registerRows(input)) {
    const classification = rowClass(row);
    counts.set(classification, (counts.get(classification) ?? 0) + 1);
  }
  const summary = new Map<string, number>();
  const pattern = new RegExp(
    `^\\|\\s*(${classifications.join('|')})\\s*\\|\\s*(\\d+)\\s*\\|`,
    'gm',
  );
  for (const match of input.matchAll(pattern)) {
    const classification = match[1];
    const count = match[2];
    if (classification === undefined || count === undefined) {
      throw new TypeError('Invalid summary row');
    }
    expect(summary.has(classification), classification).toBe(false);
    summary.set(classification, Number(count));
  }
  expect(summary.size).toBe(classifications.length);
  for (const classification of classifications) {
    expect(summary.get(classification), classification).toBe(counts.get(classification));
  }
  expect([...counts.values()].reduce((total, count) => total + count, 0)).toBe(249);
  expect([...summary.values()].reduce((total, count) => total + count, 0)).toBe(249);
}

function validateOpenTasks(input: string): void {
  for (const row of registerRows(input)) {
    if (rowClass(row) === 'OPEN_TASK') {
      expect(row, rowId(row)).toMatch(/\bT(?:137|140|141)\s*\[\s\]/);
    }
  }
}

function validateGates(input: string, status: unknown): void {
  if (
    typeof status !== 'object' ||
    status === null ||
    !('gates' in status) ||
    typeof status.gates !== 'object' ||
    status.gates === null
  ) {
    throw new TypeError('Decision gate status must contain a gates object');
  }
  for (const row of registerRows(input)) {
    if (rowClass(row) !== 'GATED') continue;
    const gates = [...row.matchAll(/\bG-[A-Z]+-\d{3}\b/g)].map((match) => match[0]);
    expect(gates.length, rowId(row)).toBeGreaterThan(0);
    for (const gate of gates) {
      expect(validGates.has(gate), gate).toBe(true);
      expect(Reflect.get(status.gates, gate), gate).toBe('DEFERRED');
    }
  }
}

function validateBatches(input: string): void {
  const section = input.replaceAll('\r\n', '\n')
    .split('## Consolidated batch assignments\n')[1]?.split('\n### ')[0];
  if (section === undefined) throw new TypeError('Missing batch assignments');
  const assignments = new Map<string, string[]>();
  const batches = new Set<string>();
  for (const match of section.matchAll(/^\|\s*(B[1-8])\s*\|([^|\r\n]*)\|/gm)) {
    const batch = match[1];
    const ids = match[2];
    if (batch === undefined || ids === undefined) throw new TypeError('Invalid batch');
    expect(batches.has(batch), batch).toBe(false);
    batches.add(batch);
    for (const id of ids.match(/\b(?:FR|SC)-\d{3}\b/g) ?? []) {
      assignments.set(id, [...(assignments.get(id) ?? []), batch]);
    }
  }
  expect(batches.size).toBe(8);
  const knownIds = new Set(registerRows(input).map(rowId));
  for (const id of assignments.keys()) expect(knownIds.has(id), id).toBe(true);
  for (const row of registerRows(input)) {
    const id = rowId(row);
    const assigned = assignments.get(id) ?? [];
    if (['DEFECT_BEHAVIOR', 'DEFECT_NOT_WIRED', 'PROOF_ONLY'].includes(rowClass(row))) {
      expect(assigned.length, id).toBe(1);
    }
    expect(assigned.length, id).toBeLessThanOrEqual(1);
    const inline = [...row.matchAll(/\bB[1-8]\b/g)].map((match) => match[0]);
    if (inline.length > 0) expect(assigned, id).toEqual(inline);
  }
}

function validateClauses(input: string): void {
  const section = input.replaceAll('\r\n', '\n')
    .split('## Clause ledger\n')[1]?.split('\n## ')[0];
  if (section === undefined) throw new TypeError('Missing clause ledger');
  const rows = new Map(registerRows(input).map((row) => [rowId(row), rowClass(row)]));
  const seen = new Set<string>();
  const clauseIds = new Set<string>();
  for (const line of section.split('\n').filter((value) => /^\|\s*C\d+\s*\|/.test(value))) {
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    const [clauseId, id, quoted, status, slice] = cells;
    if (
      cells.length !== 5 || clauseId === undefined || id === undefined ||
      quoted === undefined || status === undefined || slice === undefined
    ) throw new TypeError(`Invalid clause ledger row: ${line}`);
    if (clauseIds.has(clauseId)) throw new TypeError(`Duplicate clause ${clauseId}`);
    clauseIds.add(clauseId);
    if (!rows.has(id)) throw new TypeError(`Unknown requirement ${id}`);
    if (!quoted.startsWith('"') || !quoted.includes('"', 1)) {
      throw new TypeError(`${id} ${clauseId} has no quoted clause`);
    }
    if (!/^Slice \d+\s+—\s+\S/.test(slice)) {
      throw new TypeError(`${id} ${clauseId} has no owning slice`);
    }
    if (status.startsWith('PROVEN-BY ')) {
      if (!/`tests\/[^`]+`.*"[^"]+"/.test(status)) {
        throw new TypeError(`${id} ${clauseId} has no named test evidence`);
      }
    } else if (!/^MISSING:\s+\S/.test(status)) {
      throw new TypeError(`${id} ${clauseId} has invalid status`);
    }
    if (rows.get(id) === 'PROVEN' && !status.startsWith('PROVEN-BY ')) {
      throw new TypeError(`${id} is PROVEN but ${clauseId} is ${status}`);
    }
    seen.add(id);
  }
  for (const id of ['FR-001', 'FR-004', 'SC-006', 'FR-005', 'FR-011', 'SC-015', 'FR-059', 'FR-071']) {
    if (!seen.has(id)) throw new TypeError(`Missing clause ledger for ${id}`);
  }
}

function parseOwnership(value: unknown): OwnershipMap {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Invalid ownership map');
  }
  const map: OwnershipMap = {};
  for (const [id, entry] of Object.entries(value)) {
    if (
      typeof entry !== 'object' || entry === null || Array.isArray(entry) ||
      !('primary' in entry) || !('reference' in entry) || !('textCited' in entry) ||
      !Array.isArray(entry.primary) || !Array.isArray(entry.reference) || !Array.isArray(entry.textCited) ||
      !entry.primary.every((task: unknown) => typeof task === 'string') ||
      !entry.reference.every((task: unknown) => typeof task === 'string') ||
      !entry.textCited.every((task: unknown) => typeof task === 'string')
    ) throw new TypeError(`Invalid ownership entry ${id}`);
    map[id] = { primary: entry.primary, reference: entry.reference, textCited: entry.textCited };
  }
  return map;
}

function validateOwnershipMap(input: string, taskText: string, map: OwnershipMap): void {
  if (JSON.stringify(map) !== JSON.stringify(generateOwnershipMap(taskText, input))) {
    throw new TypeError('Ownership map is stale or has incorrect primary/reference assignments');
  }
}

function crosswalkRowFailure(row: string, status: unknown): string | undefined {
  const classification = rowClass(row);
  if (classification === 'PROVEN') return undefined;
  if (classification === 'GATED') {
    const gates = [...row.matchAll(/\bG-[A-Z]+-\d{3}\b/g)].map((match) => match[0]);
    if (
      gates.length === 0 || typeof status !== 'object' || status === null ||
      !('gates' in status) || typeof status.gates !== 'object' || status.gates === null
    ) return 'GATED requires valid deferred gate';
    const gateStates = status.gates;
    if (gates.some((gate) => !validGates.has(gate) || Reflect.get(gateStates, gate) !== 'DEFERRED')) {
      return 'GATED requires valid deferred gate';
    }
    return undefined;
  }
  if (classification === 'OPEN_TASK') {
    return /\bT(?:137|140|141)\b/.test(row) ? undefined : 'OPEN_TASK requires T137, T140 or T141';
  }
  if (classification === 'CONDITIONAL') {
    return /\bspec\.md:\d+\b/.test(row) ? undefined : 'CONDITIONAL requires spec.md locator';
  }
  return 'crosswalk owner requires PROVEN or supported exception';
}

function validateCompletedTaskOwners(input: string, taskText: string, map: OwnershipMap): void {
  validateOwnershipMap(input, taskText, map);
  const checked = new Set(
    [...taskText.matchAll(/^- \[[xX]\]\s+(T\d{3})\b/gm)]
      .map((match) => match[1]),
  );
  const errors: string[] = [];
  for (const row of registerRows(input)) {
    const owners = map[rowId(row)];
    if (owners === undefined) throw new TypeError(`Missing ownership for ${rowId(row)}`);
    for (const task of owners.primary) {
      if (!checked.has(task)) continue;
      const failure = owners.textCited.includes(task)
        ? rowClass(row) === 'PROVEN' ? undefined : 'textCited requires PROVEN'
        : crosswalkRowFailure(row, gateStatus);
      if (failure !== undefined) errors.push(`${task}: ${rowId(row)} (${rowClass(row)}) [${failure}]`);
    }
  }
  if (errors.length > 0) throw new TypeError(`Completed task owners have unresolved rows: ${errors.join(', ')}`);
}

function isolateUnprovenRow(input: string, id: string): string {
  return input.split(/\r?\n/).map((line) => {
    if (!/^\|\s*(?:FR|SC)-\d+\s*\|/.test(line) || rowId(line) === id) return line;
    return line.replace(classificationPattern, '| PROVEN');
  }).join('\n');
}

describe('defect register governance', () => {
  it('requires exactly the 249 unique canonical identifiers', () => {
    validateInventory(text);
    expect(() => validateInventory(text.replace('| FR-001 |', '| FR-002 |'))).toThrow();
    expect(() => validateInventory(text.replace('| FR-001 |', '| FR-999 |'))).toThrow();
  });

  it('requires summary counts to match the rows and total 249', () => {
    validateSummary(text);
    expect(() => validateSummary(text.replace('| DEFECT_BEHAVIOR | 67 |', '| DEFECT_BEHAVIOR | 68 |'))).toThrow();
    const withoutRow = text.replace(/^\| FR-001 \|.*\r?\n/m, '')
      .replace('| PROOF_ONLY | 79 |', '| PROOF_ONLY | 78 |');
    expect(() => validateSummary(withoutRow)).toThrow();
  });

  it('requires an allowed open task owner', () => {
    validateOpenTasks(text);
    const row = registerRows(text).find((line) => rowId(line) === 'FR-121');
    if (row === undefined) throw new TypeError('Missing FR-121');
    expect(() => validateOpenTasks(text.replace(row, row.replaceAll('T137', 'T999')))).toThrow();
  });

  it('requires allowed gates that are actually deferred', () => {
    validateGates(text, gateStatus);
    const row = registerRows(text).find((line) => rowId(line) === 'FR-080');
    if (row === undefined) throw new TypeError('Missing FR-080');
    expect(() => validateGates(text.replace(row, row.replaceAll('G-GATEWAY-001', 'G-GATEWAY-999')), gateStatus)).toThrow();
    expect(() => validateGates(text, { gates: { 'G-GATEWAY-001': 'PASS' } })).toThrow();
  });

  it('assigns every defect and proof gap to exactly one consistent batch', () => {
    validateBatches(text);
    const marker = '| B8 | FR-001, ';
    expect(text).toContain(marker);
    expect(() => validateBatches(text.replace(marker, '| B8 | '))).toThrow();
    expect(() => validateBatches(text.replace(marker, '| B8 | FR-001, FR-001, '))).toThrow();
  });

  it('requires complete clause evidence and owning slices', () => {
    validateClauses(text);
    const row = registerRows(text).find((line) => rowId(line) === 'FR-004');
    if (row === undefined) throw new TypeError('Missing FR-004');
    expect(() => validateClauses(text.replace(row, row.replace('DEFECT_NOT_WIRED', 'PROVEN'))))
      .toThrow(/FR-004.*C05/);
    expect(() => validateClauses(text.replace('Slice 2 — identity and sessions', '')))
      .toThrow(/FR-001.*C02/);
  });

  it('requires completed task owners to satisfy item 5 by ownership basis', () => {
    validateCompletedTaskOwners(text, tasks, parseOwnership(ownershipJson));
  });

  it('rejects marking a reopened task complete while its owning row is defective', () => {
    expect(tasks).toMatch(/^- \[ \] T022\b/m);
    const mutated = tasks.replace(/^- \[ \] (T022\b)/m, '- [x] $1');
    expect(() => validateCompletedTaskOwners(text, mutated, parseOwnership(ownershipJson)))
      .toThrow(/T022: FR-001 \(PROOF_ONLY\)/);
  });

  it('rejects a stale ownership map when task citations change', () => {
    expect(tasks).toMatch(/^- \[x\] T015\b/m);
    const mutated = tasks.replace(/^(- \[x\] T015[^\r\n]*)/m, '$1 FR-005');
    expect(() => validateOwnershipMap(text, mutated, parseOwnership(ownershipJson)))
      .toThrow(/Ownership map is stale/);
  });

  it('ignores round-written task notes when assigning primary owners', () => {
    const mutated = tasks.replace(
      /^(- \[ \] T007[^\r\n]*)/m,
      '$1 (reopened: FR-001) (proof pending: SC-073) (reopened: ownership FR-005) (reopened: dod-item-5 FR-006)',
    );
    expect(mutated).not.toBe(tasks);
    expect(generateOwnershipMap(mutated, text)).toEqual(generateOwnershipMap(tasks, text));
  });

  it('rejects a completed text-citing owner of an OPEN_TASK row', () => {
    expect(tasks).toMatch(/^- \[ \] T003\b/m);
    const mutated = tasks.replace(/^- \[ \] (T003\b)/m, '- [x] $1');
    expect(() => validateCompletedTaskOwners(text, mutated, parseOwnership(ownershipJson)))
      .toThrow(/T003: FR-121 \(OPEN_TASK\) \[textCited requires PROVEN\]/);
  });

  it('rejects a crosswalk-only checked owner of a defect row', () => {
    const isolated = isolateUnprovenRow(text, 'FR-001')
      .replace('| PROOF_ONLY; T020', '| DEFECT_NOT_WIRED; T020');
    const mutated = tasks.replace(/^- \[ \] (T022\b)/m, '- [x] $1');
    expect(() => validateCompletedTaskOwners(isolated, mutated, generateOwnershipMap(mutated, isolated)))
      .toThrow(/T022: FR-001 \(DEFECT_NOT_WIRED\) \[crosswalk owner requires/);
  });

  it('rejects a checked text-citing owner of a CONDITIONAL row', () => {
    const isolated = isolateUnprovenRow(text, 'FR-146');
    const mutated = tasks.replace(/^- \[ \] (T149\b)/m, '- [x] $1');
    expect(() => validateCompletedTaskOwners(isolated, mutated, generateOwnershipMap(mutated, isolated)))
      .toThrow(/T149: FR-146 \(CONDITIONAL\) \[textCited requires PROVEN\]/);
  });

  it('rejects a GATED crosswalk row without a valid deferred gate', () => {
    const row = registerRows(text).find((line) => rowId(line) === 'FR-080');
    if (row === undefined) throw new TypeError('Missing FR-080');
    const isolated = isolateUnprovenRow(text, 'FR-080')
      .replace(row, row.replaceAll('G-GATEWAY-001', 'missing-gate'));
    const mutated = tasks.replace(/^- \[ \] (T054\b)/m, '- [x] $1');
    expect(() => validateCompletedTaskOwners(isolated, mutated, generateOwnershipMap(mutated, isolated)))
      .toThrow(/T054: FR-080 \(GATED\) \[GATED requires valid deferred gate\]/);
    expect(crosswalkRowFailure(row, { gates: { 'G-GATEWAY-001': 'PASS' } }))
      .toBe('GATED requires valid deferred gate');
  });

  it('rejects a CONDITIONAL crosswalk row without a spec locator', () => {
    const row = registerRows(text).find((line) => rowId(line) === 'FR-146');
    if (row === undefined) throw new TypeError('Missing FR-146');
    const isolated = isolateUnprovenRow(text, 'FR-146').replace(row, row.replace('spec.md:824', 'spec.md'));
    const mutated = tasks.replace(/^- \[ \] (T044\b)/m, '- [x] $1');
    expect(() => validateCompletedTaskOwners(isolated, mutated, generateOwnershipMap(mutated, isolated)))
      .toThrow(/T044: FR-146 \(CONDITIONAL\) \[CONDITIONAL requires spec.md locator\]/);
  });

  it('rejects an OPEN_TASK crosswalk row without an allowed task', () => {
    const row = registerRows(text).find((line) => rowId(line) === 'FR-100');
    if (row === undefined) throw new TypeError('Missing FR-100');
    const isolated = isolateUnprovenRow(text, 'FR-100').replace(row, row.replaceAll('T141', 'T139'));
    const mutated = tasks.replace(/^- \[ \] (T073\b)/m, '- [x] $1');
    expect(() => validateCompletedTaskOwners(isolated, mutated, generateOwnershipMap(mutated, isolated)))
      .toThrow(/T073: FR-100 \(OPEN_TASK\) \[OPEN_TASK requires T137, T140 or T141\]/);
  });

  it('accepts a crosswalk-only owner of a CONDITIONAL row with a spec locator', () => {
    const isolated = isolateUnprovenRow(text, 'FR-146');
    const mutated = tasks.replace(/^- \[ \] (T044\b)/m, '- [x] $1');
    expect(() => validateCompletedTaskOwners(isolated, mutated, generateOwnershipMap(mutated, isolated)))
      .not.toThrow();
  });

  it('rejects moving a primary owner into references', () => {
    const map = parseOwnership(ownershipJson);
    const row = map['FR-001'];
    if (row === undefined || !row.primary.includes('T022')) {
      throw new TypeError('Missing FR-001 primary owner T022');
    }
    map['FR-001'] = {
      primary: row.primary.filter((task) => task !== 'T022'),
      reference: [...row.reference, 'T022'].sort(),
      textCited: row.textCited,
    };
    expect(() => validateCompletedTaskOwners(text, tasks, map))
      .toThrow(/Ownership map is stale/);
  });
});
