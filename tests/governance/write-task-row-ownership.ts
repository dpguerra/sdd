import { readFileSync, writeFileSync } from 'node:fs';
import { generateOwnershipMap } from './task-row-ownership';

const tasks = readFileSync(
  'specs/001-platform-core-foundation/tasks.md',
  'utf8',
);
const register = readFileSync(
  'evidence/reports/defect-register.md',
  'utf8',
);
const output = 'evidence/reports/task-row-ownership.json';
const previous = readFileSync(output, 'utf8');
const newline = previous.endsWith('\r\n') ? '\r\n' : '\n';
const map = generateOwnershipMap(tasks, register);
const serialized = JSON.stringify(map, null, 2).replaceAll('\n', newline);
writeFileSync(output, `${serialized}${newline}`);
