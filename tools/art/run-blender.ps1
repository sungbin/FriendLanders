# Launches the installed Blender. Prefers BLENDER_EXE, then PATH, then the
# usual Windows install folders. The installed path is not hardcoded.
param(
    [switch]$Check,
    [string]$Python,
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$BlenderArgs
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "find-blender.ps1")

$blender = Find-BlenderExecutable
Write-Host "Blender executable: $blender"

& $blender --version

if ($LASTEXITCODE -ne 0) {
    Fail "Blender --version failed with exit code $LASTEXITCODE."
}

if ($Check -and -not $Python) {
    $Python = Join-Path $PSScriptRoot "scripts\check-environment.py"
}

if (-not $Python) {
    exit 0
}

if (-not (Test-Path -LiteralPath $Python)) {
    Fail "Python script was not found: $Python"
}

$script = (Resolve-Path -LiteralPath $Python).Path
$arguments = @(
    "--background",
    "--factory-startup",
    "--python-exit-code",
    "1",
    "--python",
    $script
)

if ($BlenderArgs) {
    $arguments += "--"
    $arguments += $BlenderArgs
}

& $blender @arguments

if ($LASTEXITCODE -ne 0) {
    Fail "Blender Python failed with exit code $LASTEXITCODE. Script: $script"
}

exit 0
