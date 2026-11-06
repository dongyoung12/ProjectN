$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Common.ps1')
$project = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$output = Join-Path $PSScriptRoot 'Report'
$stage = Join-Path $PSScriptRoot 'Staging'
$backup = Join-Path $project 'ResourceArchive/2026-11-06'
function Assert-InProject([string]$path) {
    $absolute = [IO.Path]::GetFullPath($path)
    if (!$absolute.StartsWith($project + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Path escaped project: $absolute"
    }
    return $absolute
}
Assert-InProject $stage | Out-Null
Assert-InProject $backup | Out-Null
Assert-UnityClosed $project
if (Test-Path -LiteralPath $backup) { throw 'Backup already exists; refusing to overwrite it.' }
$summary = @{}
foreach ($line in [IO.File]::ReadLines((Join-Path $output 'summary.tsv'))) {
    $parts = $line.Split("`t")
    $summary[$parts[0]] = [long]$parts[1]
}
if ($summary['afterFiles'] -gt 50000 -or $summary['afterBytes'] -gt 2GB) {
    throw 'Selection exceeds the approved target. Refine the plan before applying.'
}
if ((Get-Item -LiteralPath (Join-Path $output 'duplicate-guids.tsv')).Length -gt 0) {
    throw 'Duplicate GUIDs require resolution before applying.'
}
Add-Type -Path (Join-Path $PSScriptRoot 'ResourcePruner.cs')
[ResourcePruner]::Stage($project,$output,$stage)
Assert-UnityClosed $project
New-Item -ItemType Directory -Path (Join-Path $backup 'Assets') | Out-Null
Set-Content -LiteralPath (Join-Path $backup 'state.txt') -Value 'applying' -Encoding utf8
[ResourcePruner]::ArchiveAndActivate($project,$stage,$backup)
[ResourcePruner]::VerifyArchive($output,$backup)
[ResourcePruner]::Verify($project,$output)
Set-Content -LiteralPath (Join-Path $backup 'state.txt') -Value 'applied-and-verified' -Encoding utf8
Write-Output "Backup: $backup"
