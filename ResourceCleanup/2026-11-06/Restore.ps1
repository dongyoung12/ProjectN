# Close Unity before restoring. Current selected assets are also preserved.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Common.ps1')
$project = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$backup = [IO.Path]::GetFullPath((Join-Path $project 'ResourceArchive/2026-11-06'))
$lean = Join-Path $backup 'LeanAssets'
Assert-UnityClosed $project
if (!(Test-Path -LiteralPath (Join-Path $backup 'state.txt'))) { throw 'Backup manifest is missing.' }
if (Test-Path -LiteralPath $lean) { throw 'A previous restore exists. Refusing to overwrite it.' }
foreach ($candidate in @($backup,$lean)) {
    if (!$candidate.StartsWith($project + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Backup path escaped project.' }
}
New-Item -ItemType Directory -Path $lean | Out-Null
foreach ($folder in @('DGB','Epic Toon FX','Layer Lab')) {
    $original = [IO.Path]::GetFullPath((Join-Path $backup "Assets/$folder"))
    $active = [IO.Path]::GetFullPath((Join-Path $project "Assets/$folder"))
    $savedLean = [IO.Path]::GetFullPath((Join-Path $lean $folder))
    foreach ($candidate in @($original,$active,$savedLean)) {
        if (!$candidate.StartsWith($project + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Restore path escaped project.' }
    }
    if (Test-Path -LiteralPath $original) {
        if (Test-Path -LiteralPath $active) { [IO.Directory]::Move($active,$savedLean) }
        if (Test-Path -LiteralPath "$active.meta") { [IO.File]::Move("$active.meta","$savedLean.meta") }
        [IO.Directory]::Move($original,$active)
        if (Test-Path -LiteralPath "$original.meta") { [IO.File]::Move("$original.meta","$active.meta") }
    }
}
Set-Content -LiteralPath (Join-Path $backup 'state.txt') -Value 'restored' -Encoding utf8
Write-Output 'Original resources restored. The selected set is preserved in ResourceArchive/2026-11-06/LeanAssets.'
