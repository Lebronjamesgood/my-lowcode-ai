function Get-LocalRuntimeRoot {
    if (-not [string]::IsNullOrWhiteSpace($env:MY_LOWCODE_DEV_HOME)) {
        $configuredRoot = [IO.Path]::GetFullPath($env:MY_LOWCODE_DEV_HOME)
        if (-not (Test-Path -LiteralPath $configuredRoot -PathType Container)) {
            throw "Local development runtime not found at $configuredRoot."
        }
        return $configuredRoot
    }

    $defaultRoot = Join-Path $env:LOCALAPPDATA 'MyLowCodeDev'
    if (Test-Path -LiteralPath $defaultRoot -PathType Container) {
        return $defaultRoot
    }

    $runtimeMarkers = @(
        'runtime\jdk-image',
        'runtime\maven',
        'runtime\postgresql',
        'data\postgres',
        'secrets\backend-db-password.dpapi.txt'
    )
    $candidates = @(
        Get-ChildItem -LiteralPath $env:LOCALAPPDATA -Directory | Where-Object {
            $candidateRoot = $_.FullName
            ($runtimeMarkers | Where-Object {
                Test-Path -LiteralPath (Join-Path $candidateRoot $_)
            }).Count -eq $runtimeMarkers.Count
        }
    )

    if ($candidates.Count -eq 1) {
        return $candidates[0].FullName
    }
    if ($candidates.Count -gt 1) {
        throw 'Multiple local development runtimes were found. Set MY_LOWCODE_DEV_HOME to the intended path.'
    }

    throw 'Local development runtime not found. Set MY_LOWCODE_DEV_HOME to its path or follow LOCAL_DEVELOPMENT.md.'
}
