export interface RowOwnership {
  readonly primary: readonly string[];
  readonly reference: readonly string[];
  readonly textCited: readonly string[];
}

export type OwnershipMap = Record<string, RowOwnership>;

function expandIds(text: string, kind: 'task' | 'requirement'): string[] {
  const pattern = kind === 'task'
    ? /\bT(\d{3})(?:[–-]T?(\d{3}))?\b/g
    : /\b(FR|SC)-(\d{3})(?:[–-](?:(?:FR|SC)-)?(\d{3}))?\b/g;
  const result = new Set<string>();
  for (const match of text.matchAll(pattern)) {
    const prefix = kind === 'task' ? 'T' : `${match[1]}-`;
    const first = Number(kind === 'task' ? match[1] : match[2]);
    const last = Number((kind === 'task' ? match[2] : match[3]) ?? first);
    if (last < first) throw new TypeError(`Invalid identifier range: ${match[0]}`);
    for (let id = first; id <= last; id++) {
      result.add(`${prefix}${String(id).padStart(3, '0')}`);
    }
  }
  return [...result];
}

export function generateOwnershipMap(tasks: string, register: string): OwnershipMap {
  const primary = new Map<string, Set<string>>();
  const reference = new Map<string, Set<string>>();
  const textCited = new Map<string, Set<string>>();
  for (const prefix of ['FR', 'SC']) {
    const count = prefix === 'FR' ? 160 : 89;
    for (let number = 1; number <= count; number++) {
      const id = `${prefix}-${String(number).padStart(3, '0')}`;
      primary.set(id, new Set());
      reference.set(id, new Set());
      textCited.set(id, new Set());
    }
  }
  const knownTasks = new Set<string>();
  const lines = tasks.replaceAll('\r\n', '\n').split('\n');
  for (const line of lines) {
    const task = /^- \[[ xX]\] (T\d{3})\b/.exec(line)?.[1];
    if (task === undefined) continue;
    if (knownTasks.has(task)) throw new TypeError(`Duplicate task ${task}`);
    knownTasks.add(task);
    const taskText = line.replace(/\((?:reopened|proof pending):[^)]*\)/g, '');
    for (const id of expandIds(taskText, 'requirement')) {
      const owners = primary.get(id);
      const citations = textCited.get(id);
      if (owners === undefined || citations === undefined) throw new TypeError(`Unknown requirement ${id} in ${task}`);
      owners.add(task);
      citations.add(task);
    }
  }
  let section: 'fr' | 'sc' | undefined;
  for (const line of lines) {
    if (line === '### Functional requirements') section = 'fr';
    else if (line === '### Success criteria') section = 'sc';
    else if (line.startsWith('## ')) section = undefined;
    if (section === undefined || !/^\|\s*(?:FR|SC)-\d{3}/.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    const requirements = expandIds(cells[0] ?? '', 'requirement');
    const primaryTasks = section === 'fr' ? expandIds(cells[1] ?? '', 'task') : [];
    const referencedTasks = expandIds(cells.slice(1).join(' '), 'task');
    for (const id of requirements) {
      const owners = primary.get(id);
      const references = reference.get(id);
      if (owners === undefined || references === undefined) throw new TypeError(`Unknown crosswalk row ${id}`);
      for (const task of primaryTasks) owners.add(task);
      for (const task of referencedTasks) references.add(task);
    }
  }
  const seen = new Set<string>();
  for (const line of register.split(/\r?\n/)) {
    const id = /^\|\s*((?:FR|SC)-\d{3})\s*\|/.exec(line)?.[1];
    if (id === undefined) continue;
    if (seen.has(id)) throw new TypeError(`Duplicate register row ${id}`);
    seen.add(id);
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    const owner = cells.length === 4
      ? /^[A-Z_]+;\s*(.*?)\s*\[[ xX]\]/.exec(cells[3] ?? '')?.[1]
      : cells.length === 7 ? cells[5] : undefined;
    const references = reference.get(id);
    if (owner === undefined || references === undefined) throw new TypeError(`Invalid register owner ${id}`);
    for (const task of expandIds(owner, 'task')) references.add(task);
  }
  if (seen.size !== primary.size) throw new TypeError('Register inventory is incomplete');
  const result: OwnershipMap = {};
  for (const [id, owners] of primary) {
    const references = reference.get(id);
    const citations = textCited.get(id);
    if (references === undefined || citations === undefined) throw new TypeError(`Missing ownership set ${id}`);
    for (const task of [...owners, ...references]) {
      if (!knownTasks.has(task)) throw new TypeError(`Unknown task ${task} in ${id}`);
    }
    result[id] = {
      primary: [...owners].sort(),
      reference: [...references].filter((task) => !owners.has(task)).sort(),
      textCited: [...citations].sort(),
    };
  }
  return result;
}
