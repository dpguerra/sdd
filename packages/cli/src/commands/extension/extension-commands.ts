import { ValidationError } from '../../../../../src/shared/application/errors/error-hierarchy';

export interface ExtensionCatalogEntry {
  readonly id: string;
  readonly currentVersion: string;
  readonly description: string;
  readonly requirements: readonly string[];
  readonly documentationReference: string;
  readonly status?: 'published' | 'installed' | 'unavailable';
  readonly downloadInstructions?: string;
}

export function extensionListCommand(
  entries: readonly ExtensionCatalogEntry[],
  query: string | null,
): readonly ExtensionCatalogEntry[] {
  if (query === null) return Object.freeze([...entries]);
  const normalized = query.trim().toLowerCase();
  return Object.freeze(
    entries.filter((entry) =>
      `${entry.id} ${entry.description}`.toLowerCase().includes(normalized),
    ),
  );
}

export function extensionInfoCommand(
  entry: ExtensionCatalogEntry | null,
): ExtensionCatalogEntry {
  if (entry === null) {
    throw new ValidationError('Extension was not found.');
  }
  if (
    entry.downloadInstructions !== undefined &&
    !entry.downloadInstructions.trim()
  ) {
    throw new ValidationError('CLI download instructions are incomplete.');
  }
  return Object.freeze({ ...entry });
}

export function extensionInstallCommand(input: {
  readonly entry: ExtensionCatalogEntry | null;
  readonly approvedArtifactDigest: string;
  readonly dependenciesResolved: boolean;
}): { readonly outcome: 'installed'; readonly digest: string } {
  if (
    input.entry === null ||
    !/^[a-fA-F0-9]{64}$/.test(input.approvedArtifactDigest) ||
    !input.dependenciesResolved
  ) {
    throw new ValidationError(
      'Extension installation requires an approved artifact and resolved dependencies.',
    );
  }
  return Object.freeze({
    outcome: 'installed',
    digest: input.approvedArtifactDigest,
  });
}
