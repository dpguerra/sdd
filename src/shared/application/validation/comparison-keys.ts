export function normalizeTenantSlug(value: string): string {
  return value.trim().normalize('NFC').toLowerCase();
}

export function normalizeEmail(value: string): string {
  return value.trim().normalize('NFC').toLowerCase();
}
