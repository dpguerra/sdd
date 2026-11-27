import { ValidationError } from '../errors/error-hierarchy';

export function requireNonBlank(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${field} must be a non-empty string.`);
  }
  return value;
}

export function encodeHtmlText(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return character;
    }
  });
}

const sensitiveKey =
  /password|secret|token|authorization|cookie|api.?key|credential|session.?id|private.?key/i;

export function redactSecrets(value: unknown): unknown {
  const ancestors = new WeakSet<object>();

  function visit(current: unknown): unknown {
    if (typeof current === 'string') {
      return current
        .replace(/\bBearer\s+\S+/gi, 'Bearer [REDACTED]')
        .replace(
          /\b(password|secret|token|authorization|cookie|api[_-]?key|credential)\s*([=:])\s*[^&\s,;]+/gi,
          '$1$2[REDACTED]',
        );
    }
    if (current === null || typeof current !== 'object') {
      return current;
    }
    if (ancestors.has(current)) {
      throw new ValidationError('Cannot redact cyclic data.');
    }
    ancestors.add(current);
    try {
      if (Array.isArray(current)) {
        return current.map(visit);
      }
      if (
        Object.getPrototypeOf(current) !== Object.prototype &&
        Object.getPrototypeOf(current) !== null
      ) {
        throw new ValidationError('Redaction requires plain data objects.');
      }
      return Object.fromEntries(
        Object.entries(current).map(([key, item]) => [
          key,
          sensitiveKey.test(key) ? '[REDACTED]' : visit(item),
        ]),
      );
    } finally {
      ancestors.delete(current);
    }
  }

  return visit(value);
}
