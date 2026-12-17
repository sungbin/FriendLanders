# Opens a character source in Blender, or its preview folder in Explorer.
# Character ids use assets/source/characters/base/<id>/<id>.blend and
# tools/art/output/<id>. Example: adult-male, adult-female, child.
param(
    [Parameter(Position = 0)]
    [string]$Id,
    [ValidateSet("open", "preview")]
    [string]$Action
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "find-blender.ps1")

if (-not $Action) {
    Fail "Action is required. Use -Action open or -Action preview."
}

function Resolve-CharacterId {
    param([string]$Value)
    $trimmed = $Value.Trim().Trim('"').Trim("'")

    if ($trimmed -match '^[a-z0-9]+(-[a-z0-9]+)*$') {
        return $trimmed
    }

    $normalized = ($trimmed -replace '\\', '/').TrimEnd('/')

    if ($normalized -match '(?:^|/)characters/(?:base/)?([a-z0-9]+(?:-[a-z0-9]+)*)(?:/[^/]+\.blend)?$') {
        return $Matches[1]
    }

    if ($normalized -match '(?:^|/)([a-z0-9]+(?:-[a-z0-9]+)*)\.blend$') {
        return $Matches[1]
    }

    return $null
}

if (-not $Id) {
    Fail "Character id is required. Example: pnpm art:$Action adult-male"
}

$originalId = $Id
$resolvedId = Resolve-CharacterId $Id

if (-not $resolvedId) {
    Fail "Character id must be a name such as adult-male, or the path to that character's .blend. Got: $Id"
}

$Id = $resolvedId

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$blend = Join-Path $root "assets\source\characters\base\$Id\$Id.blend"
if ($originalId -match '\.blend$' -and (Test-Path -LiteralPath $originalId -PathType Leaf)) { $blend = (Resolve-Path -LiteralPath $originalId).Path }
$preview = Join-Path $root "tools\art\output\$Id"

if ($Action -eq "preview") {
    if (-not (Test-Path -LiteralPath $preview)) {
        Fail "Preview folder was not found: $preview"
    }

    Write-Host "Preview folder: $preview"
    Start-Process -FilePath "explorer.exe" -ArgumentList $preview
    exit 0
}

if (-not (Test-Path -LiteralPath $blend)) {
    Fail "Blender source was not found: $blend"
}

$blender = Find-BlenderExecutable
Write-Host "Blender executable: $blender"
Write-Host "Opening $blend"
Start-Process -FilePath $blender -ArgumentList $blend
exit 0
