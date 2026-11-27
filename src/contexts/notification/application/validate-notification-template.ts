import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface NotificationTemplate {
  readonly templateId: string;
  readonly version: string;
  readonly scopeType: 'tenant' | 'platform';
  readonly tenantId: string | null;
  readonly classification: string;
  readonly lifecycle: 'draft' | 'active' | 'withdrawn';
  readonly parameters: Readonly<
    Record<string, 'string' | 'number' | 'boolean'>
  >;
  readonly approvedActionTargets: readonly string[];
  readonly locale: string;
}

export function validateNotificationTemplate(
  template: NotificationTemplate,
  input: {
    readonly scopeType: 'tenant' | 'platform';
    readonly tenantId: string | null;
    readonly locale: string;
    readonly parameters: Readonly<Record<string, unknown>>;
    readonly actionTarget: string | null;
  },
): void {
  if (
    !template.templateId ||
    !template.version ||
    template.lifecycle !== 'active' ||
    template.scopeType !== input.scopeType ||
    (template.scopeType === 'tenant' && template.tenantId !== input.tenantId) ||
    template.locale !== input.locale
  ) {
    throw new ValidationError(
      'Notification template is unauthorized or unavailable.',
    );
  }
  for (const [name, value] of Object.entries(template.parameters)) {
    if (!(name in input.parameters)) {
      throw new ValidationError(`Missing notification parameter: ${name}`);
    }
    const actual = input.parameters[name];
    if (
      (value === 'string' && typeof actual !== 'string') ||
      (value === 'number' && typeof actual !== 'number') ||
      (value === 'boolean' && typeof actual !== 'boolean')
    ) {
      throw new ValidationError(`Invalid notification parameter: ${name}`);
    }
  }
  for (const name of Object.keys(input.parameters)) {
    if (!(name in template.parameters)) {
      throw new ValidationError(`Undeclared notification parameter: ${name}`);
    }
  }
  if (
    input.actionTarget !== null &&
    !template.approvedActionTargets.includes(input.actionTarget)
  ) {
    throw new ValidationError(
      'Notification action target is unsafe or unauthorized.',
    );
  }
}
