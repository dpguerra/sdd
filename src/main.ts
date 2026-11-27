import 'reflect-metadata';
import { Module, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { registerContexts } from './shared/application/composition/register-contexts';
import { ValidationError } from './shared/application/errors/error-hierarchy';
import { parseEventDeliveryPolicy } from './contexts/event-bus/application/delivery-policy';

@Module({})
class PlatformRootModule {}

export async function bootstrap(): Promise<NestFastifyApplication> {
  parseEventDeliveryPolicy(process.env.EVENT_DELIVERY_POLICY);
  const rawPort = process.env.PORT ?? '3000';
  if (
    !/^\d+$/.test(rawPort) ||
    Number(rawPort) < 1 ||
    Number(rawPort) > 65535
  ) {
    throw new ValidationError('PORT must be an integer between 1 and 65535.');
  }

  const contexts = registerContexts<Type<unknown>>([]);
  const app = await NestFactory.create<NestFastifyApplication>(
    {
      module: PlatformRootModule,
      imports: contexts.map((context) => context.module),
    },
    new FastifyAdapter(),
  );
  await app.listen(Number(rawPort), '0.0.0.0');
  return app;
}

if (require.main === module) {
  void bootstrap().catch((error: unknown) => {
    const code =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string' &&
      /^[A-Z0-9_]{1,64}$/.test(error.code)
        ? error.code
        : error instanceof Error
          ? error.name
          : 'UnknownFailure';
    console.error('Platform bootstrap failed:', code);
    process.exitCode = 1;
  });
}
