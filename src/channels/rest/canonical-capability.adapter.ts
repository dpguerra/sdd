import {
  AuthorizationError,
  ValidationError,
} from '../../shared/application/errors/error-hierarchy';
import {
  invokeCanonicalCapability,
  IdempotencyRepository,
  CanonicalInvocationInput,
} from '../../shared/application/canonical-capability-invoker';
import { AuthorizationPort } from '../../shared/application/security/request-context';
import {
  encodeHtmlText,
  redactSecrets,
} from '../../shared/application/validation/request-validation';

export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly correlationId: string;
}

export function canonicalProblem(
  error: unknown,
  correlationId: string,
): ProblemDetails {
  const status =
    error instanceof AuthorizationError
      ? 403
      : error instanceof ValidationError
        ? 400
        : 409;
  const title =
    error instanceof Error ? error.name : 'CanonicalCapabilityError';
  const detail =
    error instanceof Error
      ? error.message
      : 'The capability could not be invoked.';
  return Object.freeze({
    type: 'urn:problem:canonical-capability',
    title,
    status,
    detail: encodeHtmlText(redactSecrets(detail) as string),
    correlationId,
  });
}

export async function invokeRestCanonicalCapability<T, R>(
  input: CanonicalInvocationInput<T>,
  authorization: AuthorizationPort,
  idempotency: IdempotencyRepository,
  execute: (input: CanonicalInvocationInput<T>) => Promise<R>,
): Promise<
  | { readonly outcome: 'success'; readonly value: R }
  | { readonly outcome: 'problem'; readonly problem: ProblemDetails }
> {
  try {
    const result = await invokeCanonicalCapability(
      input,
      authorization,
      idempotency,
      execute,
    );
    return {
      outcome: 'success',
      value: result.value,
    };
  } catch (error) {
    return {
      outcome: 'problem',
      problem: canonicalProblem(error, input.context.correlationId),
    };
  }
}
