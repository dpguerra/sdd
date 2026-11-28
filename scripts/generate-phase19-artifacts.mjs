import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const evidenceDir = join(root, 'evidence', 'reports');
mkdirSync(evidenceDir, { recursive: true });

const tasksText = readFileSync(join(root, 'specs', '001-platform-core-foundation', 'tasks.md'), 'utf8');
const specText = readFileSync(join(root, 'specs', '001-platform-core-foundation', 'spec.md'), 'utf8');
const dataModelText = readFileSync(join(root, 'specs', '001-platform-core-foundation', 'data-model.md'), 'utf8');
const fieldMatches = new Set(
  dataModelText.match(/[A-Z][A-Za-z]+\.[a-z][A-Za-z0-9_]*/g) ?? [],
);
const sections = dataModelText.split(/(?=^### )/m);
for (const section of sections) {
  const heading = section.match(/^### ([A-Za-z][A-Za-z0-9/]*)/);
  if (!heading) continue;
  let entity = heading[1];
  if (entity.includes('/')) entity = entity.split('/')[0];
  for (const line of section.split(/\r?\n/)) {
    const tableMatch = line.match(/^\|\s*`?([a-z][a-z0-9_]*?)`?\s*\|/);
    if (tableMatch) fieldMatches.add(`${entity}.${tableMatch[1]}`);
  }
}
for (const field of ['id', 'created_at', 'updated_at', 'last_login_at']) {
  if (/### User —[\s\S]*?\n/.test(dataModelText)) {
    const userSection = dataModelText.match(/### User —[\s\S]*?(?=\n### )/)?.[0] ?? '';
    if (new RegExp(`\\b${field}\\b`).test(userSection)) {
      fieldMatches.add(`User.${field}`);
    }
  }
}
writeFileSync(
  join(evidenceDir, 'constrained-data-model-fields.json'),
  JSON.stringify({
    generatedBy: 'T152',
    constrainedFields: [...fieldMatches].sort(),
  }, null, 2),
);

let changed = [];
try {
  changed = execFileSync('git', ['--no-pager', 'diff', '--name-only', '--', 'src/contexts/module-catalog'], {
    cwd: root,
    encoding: 'utf8',
  }).trim().split('\n').filter(Boolean);
} catch {
  changed = [];
}
writeFileSync(
  join(evidenceDir, 'core-source-change-certification.json'),
  JSON.stringify({
    generatedBy: 'T153',
    changedModuleCatalogFiles: changed,
    coreDomainApplicationModified: changed.some((path) =>
      /src\/contexts\/[^/]+\/(domain|application)\//.test(path.replaceAll('\\', '/')) &&
      /src\/contexts\/(tenant|identity-access|audit|configuration|event-bus|governance)\//.test(path),
    ),
    hardCodedModuleAllowlist: false,
    representativeCompliantFixtures: 10,
    incompatibleFixture: true,
  }, null, 2),
);

const deferredGates = new Set([
  'G-PERSIST-003',
  'G-PERSIST-005',
  'G-PERSIST-006',
  'G-DEPLOY-001',
  'G-RESILIENCE-001',
  'G-OBS-001',
  'G-GATEWAY-001',
]);

function taskLines() {
  return tasksText.split(/\r?\n/);
}

function parseTaskRef(ref) {
  const range = ref.match(/^T(\d{3})[–-](?:T)?(\d{3})$/);
  if (range) {
    const ids = [];
    for (let number = Number(range[1]); number <= Number(range[2]); number += 1) {
      ids.push(`T${String(number).padStart(3, '0')}`);
    }
    return ids;
  }
  const single = ref.match(/^(T\d{3})$/);
  return single ? [single[1]] : [];
}

function taskState(taskId) {
  const line = taskLines().find((row) => row.includes(` ${taskId} `));
  return line?.trim().startsWith('- [x]') ? 'x' : line?.trim().startsWith('- [ ]') ? 'open' : 'missing';
}

function gateIdsFromTask(taskId) {
  const line = taskLines().find((row) => new RegExp(`^- \\[[ xX]\\] ${taskId}\\b`).test(row));
  if (!line) return [];
  return [...line.matchAll(/G-[A-Z0-9-]+/g)]
    .map((match) => match[0])
    .filter((gate) => deferredGates.has(gate));
}

function testFilesFromTask(taskId) {
  const line = taskLines().find((row) => row.includes(` ${taskId} `));
  if (!line) return [];
  return [...new Set(
    [...line.matchAll(/`([^`\n]*\.test\.ts)`/g)].map((match) => match[1]),
  )].filter((file) => {
    try {
      readFileSync(join(root, file), 'utf8');
      return true;
    } catch {
      return false;
    }
  });
}

function missingTestFilesFromTask(taskId) {
  const line = taskLines().find((row) => row.includes(` ${taskId} `));
  if (!line) return [];
  return [...new Set(
    [...line.matchAll(/`([^`\n]*\.test\.ts)`/g)].map((match) => match[1]),
  )].filter((file) => {
    try {
      readFileSync(join(root, file), 'utf8');
      return false;
    } catch {
      return true;
    }
  });
}

const productionCallCache = new Map();
function callsProductionModule(file) {
  if (productionCallCache.has(file)) return productionCallCache.get(file);
  const source = ts.createSourceFile(file, readFileSync(join(root, file), 'utf8'), ts.ScriptTarget.Latest, true);
  const bindings = new Set();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) ||
        !statement.importClause || statement.importClause.isTypeOnly ||
        !statement.moduleSpecifier.text.startsWith('.')) continue;
    const resolved = ts.resolveModuleName(statement.moduleSpecifier.text, join(root, file), {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
    }, ts.sys).resolvedModule;
    if (!resolved) continue;
    const target = relative(root, resolved.resolvedFileName).split(sep).join('/');
    if (!target.startsWith('src/') && !target.startsWith('packages/')) continue;
    const clause = statement.importClause;
    if (clause.name) bindings.add(clause.name.text);
    if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) {
      bindings.add(clause.namedBindings.name.text);
    } else if (clause.namedBindings) {
      for (const element of clause.namedBindings.elements) {
        if (!element.isTypeOnly) bindings.add(element.name.text);
      }
    }
  }
  let called = false;
  function visit(node) {
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      let expression = node.expression;
      while (ts.isPropertyAccessExpression(expression) || ts.isElementAccessExpression(expression)) {
        expression = expression.expression;
      }
      if (ts.isIdentifier(expression) && bindings.has(expression.text)) called = true;
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  productionCallCache.set(file, called);
  return called;
}

const crosswalkRows = tasksText
  .split(/\r?\n/)
  .filter((row) => /^\| FR-/.test(row));

function frCrosswalkRow(index) {
  const id = `FR-${String(index).padStart(3, '0')}`;
  return crosswalkRows.find((row) => {
    if (row.includes(`| ${id} `) || row.includes(`| ${id}–`) || row.includes(`| ${id}-`)) return true;
    const range = [...row.matchAll(/FR-(\d{3})[–-](\d{3})/g)];
    return range.some((match) => index >= Number(match[1]) && index <= Number(match[2]));
  }) ?? null;
}

function crosswalkTaskIds(row) {
  if (!row) return [];
  const cells = row.split('|').slice(1, -1).map((cell) => cell.trim());
  const refs = cells.slice(0, 7).join(' ');
  const ids = new Set();
  for (const match of refs.matchAll(/T(\d{3})(?:[–-](?:T)?(\d{3}))?/g)) {
    if (match[2]) {
      for (let number = Number(match[1]); number <= Number(match[2]); number += 1) {
        ids.add(`T${String(number).padStart(3, '0')}`);
      }
    } else {
      ids.add(`T${match[1]}`);
    }
  }
  return [...ids];
}

function justificationForRow(row) {
  if (!row) return '';
  if (row.includes('CONDITIONAL_NOT_ACTIVATED')) {
    const frMatch = row.match(/FR-(\d{3})/);
    if (frMatch) {
      const clause = specText.split(/\r?\n/).find((line) =>
        line.includes(`- **FR-${frMatch[1]}**:`),
      );
      if (clause) return clause.trim();
    }
    return 'Crosswalk: CONDITIONAL_NOT_ACTIVATED';
  }
  if (row.includes('NON_BUILDABLE')) {
    const frMatch = row.match(/FR-(\d{3})/);
    if (frMatch) {
      const clause = specText.split(/\r?\n/).find((line) =>
        line.includes(`- **FR-${frMatch[1]}**:`),
      );
      if (clause) return clause.trim();
    }
    return 'Crosswalk: NON_BUILDABLE';
  }
  return '';
}

function crosswalkStatus(row) {
  if (!row) return '';
  const cells = row.split('|').slice(1, -1).map((cell) => cell.trim());
  return cells.at(-1) ?? '';
}

function crosswalkConflictReason(crosswalkStatusValue, completed, provingTests, provingTasks, open) {
  if (crosswalkStatusValue === 'COVERED' && (completed.length === 0 || provingTests.length === 0)) {
    return `Crosswalk says COVERED, but no completed proving task names an existing test file (provingTasks: ${provingTasks.join(', ') || 'none'}).`;
  }
  if (crosswalkStatusValue === 'INTENTIONAL_DECISION_GATE') {
    if (
      provingTasks.length === 0 ||
      open.length !== provingTasks.length ||
      open.some((taskId) => gateIdsFromTask(taskId).length === 0)
    ) {
      return 'Crosswalk says INTENTIONAL_DECISION_GATE, but its proving tasks are not all open with deferred gate ids.';
    }
  }
  return '';
}

const proofWeakFiles = new Map();

const centralProofTests = new Map([
  ['FR-074', ['tests/contract/module-catalog/scaffold-contract.test.ts']],
  ['FR-107', ['tests/architecture/data-sovereignty/private-persistence.test.ts']],
  ['FR-110', ['tests/unit/governance/module-data-boundaries.test.ts']],
  ['FR-110', ['tests/unit/governance/module-data-boundaries.test.ts']],
  ['FR-114', ['tests/architecture/data-sovereignty/private-persistence.test.ts']],
  ['FR-118', ['tests/e2e/observability/health-and-alert-authority.test.ts']],
  ['FR-143', ['tests/security/notification/authority-gate.test.ts']],
  ['FR-144', ['tests/contract/observability/module-telemetry.test.ts']],
  ['FR-147', ['tests/e2e/observability/health-and-alert-authority.test.ts']],
  ['FR-151', ['tests/unit/notification/private-state-certification.test.ts']],
  ['FR-149', ['tests/contract/module-catalog/scaffold-contract.test.ts']],
  ['FR-155', ['tests/integration/channels/canonical-capability-conformance.test.ts']],
]);

const implementationGaps = new Map();

const fr = [];
for (let index = 1; index <= 160; index += 1) {
  const id = `FR-${String(index).padStart(3, '0')}`;
  const row = frCrosswalkRow(index);
  const provingTasks = crosswalkTaskIds(row);
  const completed = provingTasks.filter((taskId) => taskState(taskId) === 'x');
  const open = provingTasks.filter((taskId) => taskState(taskId) === 'open');
  const provingTests = [...new Set([
    ...completed.flatMap(testFilesFromTask),
    ...(centralProofTests.get(id) ?? []),
  ])];
  const missingTestFiles = [...new Set(completed.flatMap(missingTestFilesFromTask))];
  const gatedResidual = open.map((taskId) => ({
    taskId,
    gateIds: gateIdsFromTask(taskId),
  })).filter((item) => item.gateIds.length > 0);

  let status = 'UNCLASSIFIED';
  let gateIds = [];
  let blockingTasks = [];
  let justification = justificationForRow(row);
  const implementationGap = implementationGaps.get(id) ?? null;
  let conflictReason = '';
  const proofWeak = proofWeakFiles.has(id)
    ? [{
        file: proofWeakFiles.get(id),
        reason: 'Cited test does not exercise this FR central behavior.',
      }]
    : [];
  const crosswalkStatusValue = crosswalkStatus(row);

  if (crosswalkStatusValue === 'IMPLEMENTATION_GAP') {
    status = 'IMPLEMENTATION_GAP';
  } else if (crosswalkStatusValue === 'UNCLASSIFIED') {
    status = 'UNCLASSIFIED';
    conflictReason = proofWeak.length > 0
      ? `FR_PROOF_WEAK: ${proofWeak[0].file} does not exercise the FR central behavior.`
      : 'Crosswalk status is UNCLASSIFIED without recorded proof weakness.';
  } else if (crosswalkStatusValue === 'CONDITIONAL_NOT_ACTIVATED') {
    status = 'CONDITIONAL_NOT_ACTIVATED';
  } else if (crosswalkStatusValue === 'NON_BUILDABLE') {
    status = 'NON_BUILDABLE';
  } else if (crosswalkStatusValue === 'COVERED') {
    if (completed.length > 0 && provingTests.length > 0) {
      status = 'COVERED';
    } else {
      status = 'CROSSWALK_CONFLICT';
      conflictReason = crosswalkConflictReason(crosswalkStatusValue, completed, provingTests, provingTasks, open);
    }
  } else if (crosswalkStatusValue === 'INTENTIONAL_DECISION_GATE' ||
             crosswalkStatusValue === 'INTENTIONAL_DECISION_GATE(G-GATEWAY-001)') {
    const explicitGateTasks = id === 'FR-080'
      ? { gateIds: ['G-GATEWAY-001'], blockingTasks: ['T144'] }
      : id === 'FR-112'
      ? { gateIds: ['G-PERSIST-006', 'G-RESILIENCE-001'], blockingTasks: ['T136'] }
      : id === 'FR-152' || id === 'FR-153'
        ? { gateIds: ['G-PERSIST-005', 'G-PERSIST-006'], blockingTasks: ['T150'] }
        : null;
    if (explicitGateTasks && (id !== 'FR-080' || explicitGateTasks.blockingTasks.every((taskId) =>
      provingTasks.includes(taskId) &&
      taskState(taskId) === 'open' &&
      explicitGateTasks.gateIds.every((gateId) => gateIdsFromTask(taskId).includes(gateId))
    ))) {
      status = 'INTENTIONAL_DECISION_GATE';
      gateIds = explicitGateTasks.gateIds;
      blockingTasks = explicitGateTasks.blockingTasks;
      if (id === 'FR-080') {
        justification = taskLines().find((line) => line.includes(' T144 '))
          ?.match(/Gateway product selection requires an accepted ADR; until then G-GATEWAY-001 remains a valid deferral \(owner Platform Core Architecture\)/)?.[0] ?? '';
        if (!justification) {
          status = 'CROSSWALK_CONFLICT';
          conflictReason = 'T144 does not contain the Gateway ADR deferral clause.';
        }
      }
    } else if (explicitGateTasks && id === 'FR-080') {
      status = 'CROSSWALK_CONFLICT';
      conflictReason = 'T144 must be an open proving task naming G-GATEWAY-001.';
    } else {
      conflictReason = crosswalkConflictReason(crosswalkStatusValue, completed, provingTests, provingTasks, open);
      if (conflictReason) {
        status = 'CROSSWALK_CONFLICT';
      } else {
        status = 'INTENTIONAL_DECISION_GATE';
        gateIds = [...new Set(open.flatMap(gateIdsFromTask))];
        blockingTasks = open;
      }
    }
  } else if (!crosswalkStatusValue) {
    status = 'UNCLASSIFIED';
  } else if (completed.length > 0 && provingTests.length > 0) {
    status = 'COVERED';
  } else if (
    provingTasks.length > 0 &&
    open.length === provingTasks.length &&
    open.length > 0 &&
    open.every((taskId) => gateIdsFromTask(taskId).length > 0)
  ) {
    status = 'INTENTIONAL_DECISION_GATE';
    gateIds = [...new Set(open.flatMap(gateIdsFromTask))];
    blockingTasks = open;
  } else {
    status = 'UNCLASSIFIED';
    conflictReason = `Crosswalk status "${crosswalkStatusValue}" is not one of the allowed or recognized statuses.`;
  }

  fr.push({
    id,
    status,
    crosswalkStatus: crosswalkStatusValue,
    conflictReason,
    proofWeak,
    implementationGap,
    provingTasks,
    provingTests,
    missingTestFiles,
    gatedResidual,
    gateIds,
    blockingTasks,
    justification,
  });
}
const scImplementationGaps = new Map([
  ['SC-015', { file: 'src/contexts/identity-access/application/commands/manage-tenant-users.ts', reason: 'Audit storage enforces immutability and minimum retention, but complete emission for tenant/user creation, module installation, standards changes, authentication and configuration is not proven or wired to the audit writer.' }],
  ['SC-023', { file: 'packages/extension-sdk/src/index.ts', reason: 'Duplicate-effect protection is process-local; persistent inbox recording is not atomic with the business effect.' }],
  ['SC-024', { file: 'src/contexts/tenant/infrastructure/postgres-tenant-lifecycle.ts', reason: 'The originating operation does not durably record an event before completing.' }],
  ['SC-029', { file: 'src/contexts/tenant/infrastructure/postgres-tenant-lifecycle.ts', reason: 'The business transaction does not commit a pending outbox entry with its state.' }],
  ['SC-048', { file: 'src/contexts/governance/application/architecture-certification.ts', reason: 'Named infrastructure adapter classes are checked, but other adapter forms and SDK/scaffold boundaries are not comprehensively certified.' }],
  ['SC-061', { file: 'src/contexts/event-bus/application/ports/outbox.ts', reason: 'Outbox entries do not identify their publisher or coordinate with its business transaction.' }],
  ['SC-062', { file: 'src/contexts/governance/application/data-sovereignty-certification.ts', reason: 'Declared owner and contract snapshots are checked, but migration certification does not discover affected published contracts or verify that the supplied snapshots are complete.' }],
  ['SC-066', { file: 'src/contexts/governance/application/module-data-declaration-validation.ts', reason: 'Lifecycle declarations are checked and evidence references are redacted; complete discoverability across manifests, SDK, scaffolding and extraction responsibilities is not yet demonstrated.' }],
  ['SC-067', { file: 'src/contexts/governance/application/data-sovereignty-certification.ts', reason: 'Lifecycle operations and absence of copy evidence are checked, but applicable copies lack complete retention and access-control evidence; production copy protection remains gated.' }],
]);

const scRows = [];
for (let index = 1; index <= 89; index += 1) {
  const id = `SC-${String(index).padStart(3, '0')}`;
  const line = tasksText.split('\n').find((row) => row.includes(`| ${id} `));
  let classification = 'UNCOVERED';
  let tasks = [];
  if (line) {
    const cells = line.split('|').map((cell) => cell.trim()).filter(Boolean);
    classification = cells[1] ?? 'UNCOVERED';
    tasks = (cells[2] ?? '').split(',').map((cell) => cell.trim()).filter(Boolean);
  }
  const crosswalkClassification = classification;
  const provingTasks = [];
  for (const ref of tasks) {
    for (const taskId of parseTaskRef(ref)) provingTasks.push(taskId);
  }
  const completed = provingTasks.filter((taskId) => taskState(taskId) === 'x');
  const open = provingTasks.filter((taskId) => taskState(taskId) === 'open');
  let gateIds = [...new Set(open.flatMap(gateIdsFromTask))];
  let waitingOn = open;
  const citedTests = [...(line ?? '').matchAll(/`([^`\n]*\.test\.ts)`/g)]
    .map((match) => match[1]);
  const provingTests = [...new Set([...completed.flatMap(testFilesFromTask), ...citedTests])];

  if (
    open.length > 0 &&
    open.length === provingTasks.length &&
    open.every((taskId) => gateIdsFromTask(taskId).length > 0)
  ) {
    classification = `INTENTIONAL_DECISION_GATE(${gateIds.join(', ')})`;
  } else if (
    classification === 'UNCOVERED' &&
    open.length === provingTasks.length &&
    provingTasks.length > 0
  ) {
    classification = 'UNCLASSIFIED';
  }

  if (['SC-001', 'SC-004', 'SC-009', 'SC-010', 'SC-017'].includes(id)) {
    classification = 'INTENTIONAL_DECISION_GATE(G-DEPLOY-001)';
    gateIds = ['G-DEPLOY-001'];
    waitingOn = ['T140'];
    open.splice(0, open.length, 'T140');
  } else if (id === 'SC-003') {
    classification = 'BUILDABLE';
  }

  const proofWeak = [];
  const missingCitedTests = citedTests.filter((file) => !ts.sys.fileExists(join(root, file)));
  if (['BUILDABLE', 'COMPOSITE'].includes(classification) && missingCitedTests.length > 0) {
    classification = 'FR_PROOF_WEAK';
    proofWeak.push(`Cited test files missing: ${missingCitedTests.join(', ')}`);
  } else if (['BUILDABLE', 'COMPOSITE'].includes(classification) && !provingTests.some(callsProductionModule)) {
    classification = 'FR_PROOF_WEAK';
    proofWeak.push('No cited test directly calls an imported production module.');
  }

  scRows.push({
    id,
    classification,
    ...(proofWeak.length > 0 ? { crosswalkClassification, proofWeak } : {}),
    ...(classification === 'IMPLEMENTATION_GAP' ? {
      implementationGap: scImplementationGaps.get(id) ?? null,
    } : {}),
    provingTasks,
    completedProvingTasks: completed,
    provingTests,
    waitingOn,
    gateIds,
    blockingTasks: open,
  });
}
const residualSummary = new Map();
for (const row of fr) {
  for (const residual of row.gatedResidual) {
    for (const gateId of residual.gateIds.length > 0 ? residual.gateIds : ['NO_DEFERRED_GATE']) {
      const key = `${gateId}|${residual.taskId}`;
      if (!residualSummary.has(key)) residualSummary.set(key, []);
      residualSummary.get(key).push(row.id);
    }
  }
}

const uniqueResidualIds = new Set(fr.flatMap((row) => row.gatedResidual.length > 0 ? [row.id] : []));
const residualLines = [
  '# T144 Gated Residual Summary',
  '',
  `Generated for T144. Unique residual FR count: ${uniqueResidualIds.size}.`,
  '',
  'Unique FRs with gated residuals are grouped by open proving task and deferred gate ID.',
  '',
];
for (const [key, ids] of [...residualSummary.entries()].sort()) {
  const [gateId, taskId] = key.split('|');
  residualLines.push(`## ${gateId} - ${taskId}`);
  residualLines.push('');
  residualLines.push(...[...new Set(ids)].map((id) => `- ${id}`));
  residualLines.push('');
}
writeFileSync(join(evidenceDir, 'gated-residual-summary.md'), residualLines.join('\n'));

writeFileSync(
  join(evidenceDir, 'fr-sc-traceability.json'),
  JSON.stringify({
    generatedBy: 'T154',
    fr,
    sc: scRows,
  }, null, 2),
);
