# Resume the checked backup transition after an interrupted provider-based move.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Common.ps1')
$project = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$output = Join-Path $PSScriptRoot 'Report'
$stage = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'Staging'))
$backup = [IO.Path]::GetFullPath((Join-Path $project 'ResourceArchive/2026-11-06'))
Assert-UnityClosed $project
if ((Get-Content -LiteralPath (Join-Path $backup 'state.txt') -Raw).Trim() -ne 'applying') { throw 'This resume requires an interrupted applying state.' }
foreach ($candidate in @($stage,$backup)) {
    if (!$candidate.StartsWith($project + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Path escaped project.' }
}
Add-Type -Path (Join-Path $PSScriptRoot 'ResourcePruner.cs')
[ResourcePruner]::ArchiveAndActivate($project,$stage,$backup)
[ResourcePruner]::VerifyArchive($output,$backup)
[ResourcePruner]::Verify($project,$output)
Set-Content -LiteralPath (Join-Path $backup 'state.txt') -Value 'applied-and-verified' -Encoding utf8
Write-Output "Backup: $backup"
