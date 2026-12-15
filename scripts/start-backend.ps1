$ErrorActionPreference = 'Stop'

$repositoryRoot = Split-Path -Parent $PSScriptRoot
. $PSScriptRoot\Get-LocalRuntimeRoot.ps1
$localRoot = Get-LocalRuntimeRoot
$runtimeRoot = Join-Path $localRoot 'runtime'
$javaHome = Join-Path $runtimeRoot 'jdk-image\jdk\PFiles64\Microsoft\jdk-17.0.21.103-hotspot'
$mavenBin = Join-Path $runtimeRoot 'maven\apache-maven-3.9.16\bin'
$mavenCommand = Join-Path $mavenBin 'mvn.cmd'
$pgBin = Join-Path $runtimeRoot 'postgresql\pgsql\bin'
$pgCtl = Join-Path $pgBin 'pg_ctl.exe'
$dbData = Join-Path $localRoot 'data\postgres'
$secretFile = Join-Path $localRoot 'secrets\backend-db-password.dpapi.txt'

if (-not (Test-Path (Join-Path $javaHome 'bin\java.exe'))) {
    throw "JDK 17 not found at $javaHome. See LOCAL_DEVELOPMENT.md for setup."
}
if (-not (Test-Path $mavenCommand)) {
    throw "Maven not found at $mavenCommand. See LOCAL_DEVELOPMENT.md for setup."
}
if (-not (Test-Path $pgCtl)) {
    throw "PostgreSQL not found at $pgCtl. See LOCAL_DEVELOPMENT.md for setup."
}
if (-not (Test-Path $dbData)) {
    throw "PostgreSQL data directory not found at $dbData. See LOCAL_DEVELOPMENT.md for setup."
}
if (-not (Test-Path $secretFile)) {
    throw "Encrypted database password not found at $secretFile. See LOCAL_DEVELOPMENT.md for setup."
}

$env:JAVA_HOME = $javaHome
$env:Path = "$($javaHome)\bin;$mavenBin;$env:Path"

& $pgCtl status -D $dbData *> $null
if ($LASTEXITCODE -ne 0) {
    $logFile = Join-Path $dbData 'postgres.log'
    & $pgCtl start -D $dbData -o '-h 127.0.0.1 -p 5432' -l $logFile -w
    if ($LASTEXITCODE -ne 0) {
        throw "PostgreSQL failed to start. Check the log at $logFile."
    }
}

$encryptedPassword = (Get-Content -LiteralPath $secretFile -Raw).Trim()
$securePassword = ConvertTo-SecureString -String $encryptedPassword
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    Push-Location $repositoryRoot
    try {
        & $mavenCommand -f '.\apps\backend-server\pom.xml' spring-boot:run
        if ($LASTEXITCODE -ne 0) {
            throw "Backend startup failed with Maven exit code $LASTEXITCODE."
        }
    } finally {
        Pop-Location
    }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $securePassword.Dispose()
    Remove-Item Env:DB_PASSWORD -ErrorAction SilentlyContinue
}
