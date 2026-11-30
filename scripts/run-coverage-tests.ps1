$ErrorActionPreference = 'Stop'
$containerName = 'pc-postgres-coverage'
$rabbitName = 'pc-rabbitmq-coverage'
$port = '54329'
$database = 'platform_phase3'
$password = 'phase3test'
$node = 'C:\Users\dpgue\AppData\Local\npm-cache\_npx\054abb958ec2ead1\node_modules\node\bin\node.exe'
$blobDir = Join-Path (Get-Location) ('.vitest-coverage-' + [guid]::NewGuid().ToString('N'))
$mainBlob = Join-Path $blobDir 'main.json'
$schemaBlob = Join-Path $blobDir 'schema.json'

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
    -p 56729:5672 rabbitmq:3-management-alpine | Out-Null

  $postgresReady = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    docker exec $containerName pg_isready -h 127.0.0.1 -U postgres *> $null
    if ($LASTEXITCODE -eq 0) {
      $postgresReady = $true
      break
    }
    Start-Sleep -Seconds 1
  }
  if (-not $postgresReady) { throw 'PostgreSQL did not become ready.' }

  $rabbitReady = $false
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    docker exec $rabbitName rabbitmq-diagnostics -q ping *> $null
    if ($LASTEXITCODE -eq 0) {
      $rabbitReady = $true
      break
    }
    Start-Sleep -Seconds 1
  }
  if (-not $rabbitReady) { throw 'RabbitMQ did not become ready.' }

  $amqpReady = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    & $node -e "require('amqplib').connect('amqp://phase3:phase3test@127.0.0.1:56729').then(c=>c.close()).then(()=>process.exit(0)).catch(()=>process.exit(1))"
    if ($LASTEXITCODE -eq 0) {
      $amqpReady = $true
      break
    }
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
  $env:RABBITMQ_URL = 'amqp://phase3:phase3test@127.0.0.1:56729'
  $env:PLATFORM_JWT_SIGNING_KEY = & $node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"
  if ($LASTEXITCODE -ne 0 -or -not $env:PLATFORM_JWT_SIGNING_KEY) { throw 'Test signing-key generation failed.' }
  $env:EVENT_DELIVERY_POLICY = '{"maxAttempts":3,"initialBackoffMs":10,"maxBackoffMs":100,"reconciliationWindowMs":300000,"deadLetterRetentionMs":300000,"leaseDurationMs":60000,"confirmationTimeoutMs":5000,"leaseMarginMs":5000,"subscriberDeadLetterDestinations":{"module-placeholder":"events.module-placeholder.dead-letter"}}'

  New-Item -ItemType Directory -Path $blobDir | Out-Null
  & $node (Resolve-Path '.\node_modules\vitest\vitest.mjs') run `
    tests/unit tests/contract tests/security tests/governance tests/architecture tests/e2e tests/e2e/identity/tenant-identity-clauses.test.ts tests/e2e/event-bus/publish-tenant-event.test.ts tests/accessibility tests/tenant-isolation tests/authorization tests/notification tests/module-certification tests/integration `
    --exclude tests/integration/tenant/phase3-postgres.test.ts `
    --exclude tests/integration/governance/module-data-boundary-isolation.test.ts `
    --maxWorkers=1 --sequence.shuffle=false `
    --reporter=default --reporter=blob --outputFile.blob=$mainBlob `
    --coverage `
    --coverage.provider=v8 `
    --coverage.reporter=json-summary `
    --coverage.reporter=text
  if ($LASTEXITCODE -ne 0) { throw 'Coverage suite failed.' }

  & $node (Resolve-Path '.\node_modules\vitest\vitest.mjs') run `
    tests/integration/tenant/phase3-postgres.test.ts `
    tests/integration/governance/module-data-boundary-isolation.test.ts `
    --maxWorkers=1 --sequence.shuffle=false `
    --reporter=default --reporter=blob --outputFile.blob=$schemaBlob `
    --coverage `
    --coverage.provider=v8 `
    --coverage.reporter=json-summary `
    --coverage.reporter=text
  if ($LASTEXITCODE -ne 0) { throw 'Schema-reset coverage tests failed.' }

  & $node (Resolve-Path '.\node_modules\vitest\vitest.mjs') run `
    --mergeReports=$blobDir --sequence.shuffle=false `
    --coverage --coverage.provider=v8 `
    --coverage.reporter=json-summary --coverage.reporter=text
  if ($LASTEXITCODE -ne 0) { throw 'Coverage report merge failed.' }
  & $node (Resolve-Path '.\scripts\write-real-coverage-report.mjs')
}
finally {
  if (Test-Path $mainBlob) { Remove-Item -LiteralPath $mainBlob }
  if (Test-Path $schemaBlob) { Remove-Item -LiteralPath $schemaBlob }
  if (Test-Path $blobDir) { Remove-Item -LiteralPath $blobDir }
  docker rm -f $containerName *> $null
  docker rm -f $rabbitName *> $null
}
