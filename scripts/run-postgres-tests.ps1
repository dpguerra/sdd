$ErrorActionPreference = 'Stop'
$containerName = 'pc-postgres-ci'
$port = '54329'
$database = 'platform_phase3'
$password = 'phase3test'
$node = 'C:\Users\dpgue\AppData\Local\npm-cache\_npx\054abb958ec2ead1\node_modules\node\bin\node.exe'
$npm = 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js'

docker rm -f $containerName *> $null
try {
  docker run --rm -d --name $containerName `
    -e POSTGRES_PASSWORD=$password `
    -e POSTGRES_DB=$database `
    -p "${port}:5432" postgres:16-alpine | Out-Null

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

  foreach ($migration in @(
    'migrations/tenant/001-tenant-boundary.sql',
    'migrations/identity/001-identity-boundary.sql',
    'migrations/audit/001-audit-boundary.sql',
    'migrations/configuration/001-configuration-boundary.sql',
    'migrations/roles.sql'
  )) {
    docker cp $migration "${containerName}:/tmp/migration.sql"
    docker exec -u postgres $containerName psql -v ON_ERROR_STOP=1 -d $database -f /tmp/migration.sql
    if ($LASTEXITCODE -ne 0) { throw "Migration failed: $migration" }
  }

  $env:PHASE3_DATABASE_URL = "postgres://postgres:${password}@127.0.0.1:${port}/${database}"
  $env:PATH = (Split-Path $node) + ';' + $env:PATH
  & $node (Resolve-Path '.\node_modules\vitest\vitest.mjs') run `
    tests/integration/tenant/phase3-postgres.test.ts `
    tests/integration/identity-access/session-lifecycle.test.ts
  if ($LASTEXITCODE -ne 0) { throw 'Integration tests failed.' }
}
finally {
  docker rm -f $containerName *> $null
}
