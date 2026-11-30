$ErrorActionPreference = 'Stop'
$runId = [guid]::NewGuid().ToString('N')
$containerName = "pc-postgres-ci-$runId"
$port = $null
$database = 'platform_phase3'
$password = 'phase3test'
$rabbitName = "pc-rabbitmq-ci-$runId"
$postgresStarted = $false
$rabbitStarted = $false
$node = 'C:\Users\dpgue\AppData\Local\npm-cache\_npx\054abb958ec2ead1\node_modules\node\bin\node.exe'
$npm = 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js'

try {
  docker run --rm -d --name $containerName `
    -e POSTGRES_PASSWORD=$password `
    -e POSTGRES_DB=$database `
    -p '127.0.0.1::5432' postgres:16-alpine | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL container failed to start.' }
  $postgresStarted = $true
  docker run --rm -d --name $rabbitName `
    -e RABBITMQ_DEFAULT_USER=phase3 `
    -e RABBITMQ_DEFAULT_PASS=phase3test `
    -p '127.0.0.1::5672' rabbitmq:3-management-alpine | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'RabbitMQ container failed to start.' }
  $rabbitStarted = $true
  $postgresBinding = docker port $containerName 5432
  $rabbitBinding = docker port $rabbitName 5672
  if ($postgresBinding -notmatch ':(\d+)$') { throw 'PostgreSQL port not found.' }
  $port = $Matches[1]
  if ($rabbitBinding -notmatch ':(\d+)$') { throw 'RabbitMQ port not found.' }
  $rabbitPort = $Matches[1]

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
      $tcp = Test-NetConnection -ComputerName 127.0.0.1 -Port $rabbitPort -InformationLevel Quiet
      if ($tcp) { $rabbitReady = $true; break }
    }
    Start-Sleep -Seconds 1
  }
  if (-not $rabbitReady) { throw 'RabbitMQ did not become ready.' }

  $amqpReady = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    & $node -e "require('amqplib').connect('amqp://phase3:phase3test@127.0.0.1:${rabbitPort}').then(c=>c.close()).then(()=>process.exit(0)).catch(()=>process.exit(1))"
    if ($LASTEXITCODE -eq 0) { $amqpReady = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $amqpReady) { throw 'RabbitMQ AMQP handshake did not become ready.' }

  foreach ($migration in @(
    'migrations/tenant/001-tenant-boundary.sql',
    'migrations/identity/001-identity-boundary.sql',
    'migrations/identity/002-bootstrap-records.sql',
    'migrations/identity/003-user-creation-records.sql',
    'migrations/identity/004-session-creation-records.sql',
    'migrations/identity/005-session-lifecycle.sql',
    'migrations/audit/001-audit-boundary.sql',
    'migrations/audit/002-audit-retention.sql',
    'migrations/configuration/001-configuration-boundary.sql',
    'migrations/event-bus/001-event-boundary.sql',
    'migrations/event-bus/002-outbox-publisher.sql',
    'migrations/event-bus/003-outbox-publisher-required.sql',
    'migrations/event-bus/004-publication-acceptances.sql',
    'migrations/event-bus/005-outbox-claim-lease.sql',
    'migrations/roles.sql'
  )) {
    docker cp $migration "${containerName}:/tmp/migration.sql"
    docker exec -u postgres $containerName psql -v ON_ERROR_STOP=1 -d $database -f /tmp/migration.sql
    if ($LASTEXITCODE -ne 0) { throw "Migration failed: $migration" }
  }

  $env:PHASE3_DATABASE_URL = "postgres://postgres:${password}@127.0.0.1:${port}/${database}"
  $env:DATABASE_URL = $env:PHASE3_DATABASE_URL
  $env:RABBITMQ_URL = "amqp://phase3:phase3test@127.0.0.1:${rabbitPort}"
  $env:PLATFORM_JWT_SIGNING_KEY = & $node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"
  if ($LASTEXITCODE -ne 0 -or -not $env:PLATFORM_JWT_SIGNING_KEY) { throw 'Test signing-key generation failed.' }
  $env:EVENT_DELIVERY_POLICY = '{"maxAttempts":3,"initialBackoffMs":10,"maxBackoffMs":100,"reconciliationWindowMs":300000,"deadLetterRetentionMs":300000,"leaseDurationMs":60000,"confirmationTimeoutMs":5000,"leaseMarginMs":5000,"subscriberDeadLetterDestinations":{"module-placeholder":"events.module-placeholder.dead-letter"}}'
  $env:PATH = (Split-Path $node) + ';' + $env:PATH
  & $node (Resolve-Path '.\node_modules\vitest\vitest.mjs') run `
    tests/e2e/walking-skeleton/tenant-provisioning-flow.test.ts `
    tests/e2e/identity/tenant-sessions.test.ts `
    tests/e2e/identity/tenant-identity-clauses.test.ts `
    tests/e2e/event-bus/publish-tenant-event.test.ts `
    tests/integration/identity-access/session-lifecycle.test.ts `
    tests/integration/identity-access/session-rotation-atomic.test.ts `
    tests/integration/event-bus/delivery.test.ts `
    tests/integration/event-bus/outbox-relay.test.ts `
    tests/integration/event-bus/outbox-claim-lease.test.ts `
    tests/integration/event-bus/outbox-confirm-timeout.test.ts `
    tests/integration/governance/production-adapters.test.ts `
    tests/integration/event-bus/rabbitmq.test.ts `
    --maxWorkers=1 --sequence.shuffle=false --reporter=verbose
  if ($LASTEXITCODE -ne 0) { throw 'Integration tests failed.' }

  & $node (Resolve-Path '.\node_modules\vitest\vitest.mjs') run `
    tests/integration/tenant/phase3-postgres.test.ts `
    tests/integration/governance/module-data-boundary-isolation.test.ts `
    --maxWorkers=1 --sequence.shuffle=false --reporter=verbose
  if ($LASTEXITCODE -ne 0) { throw 'Schema-reset integration tests failed.' }

  docker restart $rabbitName | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'RabbitMQ container restart failed.' }
  $rabbitBinding = docker port $rabbitName 5672
  if ($rabbitBinding -notmatch ':(\d+)$') { throw 'RabbitMQ port not found after restart.' }
  $rabbitPort = $Matches[1]
  $env:RABBITMQ_URL = "amqp://phase3:phase3test@127.0.0.1:${rabbitPort}"
  $recovered = $false
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    & $node -e "require('amqplib').connect('amqp://phase3:phase3test@127.0.0.1:${rabbitPort}').then(c=>c.close()).then(()=>process.exit(0)).catch(()=>process.exit(1))"
    if ($LASTEXITCODE -eq 0) { $recovered = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $recovered) { throw 'RabbitMQ did not recover after broker restart.' }
  & $node (Resolve-Path '.\node_modules\vitest\vitest.mjs') run `
    tests/integration/event-bus/rabbitmq.test.ts `
    --maxWorkers=1 --sequence.shuffle=false --reporter=verbose
  if ($LASTEXITCODE -ne 0) { throw 'RabbitMQ recovery tests failed.' }
}
finally {
  if ($postgresStarted) { docker rm -f $containerName *> $null }
  if ($rabbitStarted) { docker rm -f $rabbitName *> $null }
}
