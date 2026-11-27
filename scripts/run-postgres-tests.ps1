$ErrorActionPreference = 'Stop'
$containerName = 'pc-postgres-ci'
$port = '54329'
$database = 'platform_phase3'
$password = 'phase3test'
$rabbitName = 'pc-rabbitmq-ci'
$node = 'C:\Users\dpgue\AppData\Local\npm-cache\_npx\054abb958ec2ead1\node_modules\node\bin\node.exe'
$npm = 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js'

docker rm -f $containerName *> $null
docker rm -f $rabbitName *> $null
try {
  docker run --rm -d --name $containerName `
    -e POSTGRES_PASSWORD=$password `
    -e POSTGRES_DB=$database `
    -p "${port}:5432" postgres:16-alpine | Out-Null
  docker run --rm -d --name $rabbitName `
    -e RABBITMQ_DEFAULT_USER=phase3 `
    -e RABBITMQ_DEFAULT_PASS=phase3test `
    -p 56729:5672 -p 15672:15672 rabbitmq:3-management-alpine | Out-Null

  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    docker exec $containerName pg_isready -h 127.0.0.1 -U postgres *> $null
    if ($LASTEXITCODE -eq 0) {
      docker exec -u postgres $containerName psql -d $database -tAc 'SELECT 1' *> $null
      if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    }
    Start-Sleep -Seconds 1
  }
  if (-not $ready) { throw 'PostgreSQL did not become ready.' }

  $rabbitReady = $false
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    docker exec $rabbitName rabbitmq-diagnostics -q ping *> $null
    if ($LASTEXITCODE -eq 0) {
      $tcp = Test-NetConnection -ComputerName 127.0.0.1 -Port 56729 -InformationLevel Quiet
      if ($tcp) { $rabbitReady = $true; break }
    }
    Start-Sleep -Seconds 1
  }
  if (-not $rabbitReady) { throw 'RabbitMQ did not become ready.' }

  $amqpReady = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    & $node -e "require('amqplib').connect('amqp://phase3:phase3test@127.0.0.1:56729').then(c=>c.close()).then(()=>process.exit(0)).catch(()=>process.exit(1))"
    if ($LASTEXITCODE -eq 0) { $amqpReady = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $amqpReady) { throw 'RabbitMQ AMQP handshake did not become ready.' }

  foreach ($migration in @(
    'migrations/tenant/001-tenant-boundary.sql',
    'migrations/identity/001-identity-boundary.sql',
    'migrations/audit/001-audit-boundary.sql',
    'migrations/configuration/001-configuration-boundary.sql',
    'migrations/event-bus/001-event-boundary.sql',
    'migrations/roles.sql'
  )) {
    docker cp $migration "${containerName}:/tmp/migration.sql"
    docker exec -u postgres $containerName psql -v ON_ERROR_STOP=1 -d $database -f /tmp/migration.sql
    if ($LASTEXITCODE -ne 0) { throw "Migration failed: $migration" }
  }

  $env:PHASE3_DATABASE_URL = "postgres://postgres:${password}@127.0.0.1:${port}/${database}"
  $env:RABBITMQ_URL = 'amqp://phase3:phase3test@127.0.0.1:56729'
  $env:EVENT_DELIVERY_POLICY = '{"maxAttempts":3,"initialBackoffMs":10,"maxBackoffMs":100,"reconciliationWindowMs":300000,"deadLetterRetentionMs":300000,"subscriberDeadLetterDestinations":{"module-placeholder":"events.module-placeholder.dead-letter"}}'
  $env:PATH = (Split-Path $node) + ';' + $env:PATH
  & $node (Resolve-Path '.\node_modules\vitest\vitest.mjs') run `
    tests/integration/tenant/phase3-postgres.test.ts `
    tests/integration/identity-access/session-lifecycle.test.ts `
    tests/integration/event-bus/delivery.test.ts `
    tests/integration/governance/module-data-boundary-isolation.test.ts `
    tests/integration/governance/production-adapters.test.ts `
    tests/integration/event-bus/rabbitmq.test.ts `
    --maxWorkers=1
  if ($LASTEXITCODE -ne 0) { throw 'Integration tests failed.' }

  docker restart $rabbitName | Out-Null
  $recovered = $false
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    & $node -e "require('amqplib').connect('amqp://phase3:phase3test@127.0.0.1:56729').then(c=>c.close()).then(()=>process.exit(0)).catch(()=>process.exit(1))"
    if ($LASTEXITCODE -eq 0) { $recovered = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $recovered) { throw 'RabbitMQ did not recover after broker restart.' }
  & $node (Resolve-Path '.\node_modules\vitest\vitest.mjs') run `
    tests/integration/event-bus/rabbitmq.test.ts
  if ($LASTEXITCODE -ne 0) { throw 'RabbitMQ recovery tests failed.' }
}
finally {
  docker rm -f $containerName *> $null
  docker rm -f $rabbitName *> $null
}
