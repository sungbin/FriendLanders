# Shared Blender lookup. Prefers BLENDER_EXE, then PATH, then the usual
# Windows install folders. The installed path is not hardcoded.

function Fail {
    param([string]$Message)
    [Console]::Error.WriteLine($Message)
    exit 1
}

function Find-BlenderExecutable {
    if ($env:BLENDER_EXE) {
        if (-not (Test-Path -LiteralPath $env:BLENDER_EXE)) {
            Fail "BLENDER_EXE is set, but that file does not exist: $env:BLENDER_EXE"
        }

        $resolved = (Resolve-Path -LiteralPath $env:BLENDER_EXE).Path

        if ((Get-Item -LiteralPath $resolved).PSIsContainer) {
            Fail "BLENDER_EXE must be the blender.exe file, not a directory: $resolved"
        }

        return $resolved
    }

    $onPath = Get-Command blender -ErrorAction SilentlyContinue

    if ($onPath) {
        return $onPath.Source
    }

    $roots = @(
        (Join-Path $env:ProgramFiles "Blender Foundation"),
        (Join-Path ${env:ProgramFiles(x86)} "Blender Foundation"),
        (Join-Path $env:LOCALAPPDATA "Programs\Blender Foundation"),
        (Join-Path $env:LOCALAPPDATA "Blender Foundation")
    )

    $found = foreach ($root in $roots) {
        if (-not (Test-Path -LiteralPath $root)) {
            continue
        }

        Get-ChildItem -LiteralPath $root -Filter "blender.exe" -Recurse -Depth 2 -File -ErrorAction SilentlyContinue
    }

    $chosen = $found | Sort-Object -Property FullName -Descending | Select-Object -First 1

    if (-not $chosen) {
        Fail "Blender was not found. Set BLENDER_EXE to blender.exe, or install Blender so blender is on PATH."
    }

    return $chosen.FullName
}
