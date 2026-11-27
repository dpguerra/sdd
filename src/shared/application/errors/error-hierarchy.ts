export abstract class ApplicationError extends Error {
  protected constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export abstract class DomainError extends Error {
  protected constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BusinessRuleError extends ApplicationError {
  constructor(message: string, code = 'BUSINESS_RULE_VIOLATION') {
    super(message, code);
  }
}

export class ValidationError extends ApplicationError {
  constructor(message: string, code = 'VALIDATION_FAILED') {
    super(message, code);
  }
}

export class AuthenticationError extends ApplicationError {
  constructor(message: string, code = 'AUTHENTICATION_FAILED') {
    super(message, code);
  }
}

export class AuthorizationError extends ApplicationError {
  constructor(message: string, code = 'AUTHORIZATION_DENIED') {
    super(message, code);
  }
}

export class IntegrationError extends ApplicationError {
  constructor(message: string, code = 'INTEGRATION_FAILED') {
    super(message, code);
  }
}

export class InfrastructureError extends ApplicationError {
  constructor(message: string, code = 'INFRASTRUCTURE_FAILED') {
    super(message, code);
  }
}
