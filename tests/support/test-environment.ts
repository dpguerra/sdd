export const blockingSuites = [
  'unit',
  'contract',
  'architecture',
  'integration',
  'e2e',
  'security',
  'authorization',
  'tenant-isolation',
  'recovery',
  'migration',
  'notification',
  'module-certification',
] as const;

export type BlockingSuite = (typeof blockingSuites)[number];
