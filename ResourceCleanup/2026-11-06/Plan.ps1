param([switch]$Reindex)
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$output = Join-Path $PSScriptRoot 'Report'
Add-Type -Path (Join-Path $PSScriptRoot 'ResourcePruner.cs')
if ($Reindex -or !(Test-Path -LiteralPath (Join-Path $output 'guid-index.tsv'))) {
    [ResourcePruner]::Index($project, $output)
}
$prefixes = @(
    'Assets/DGB/AddressableResources/units/monster/',
    'Assets/DGB/PatchResources/units/monster/',
    'Assets/DGB/AddressableResources/units/avatars/avatar_00/',
    'Assets/DGB/PatchResources/units/avatars/avatar_00/',
    'Assets/DGB/PatchResources/units/avatars/avatar_01/',
    'Assets/DGB/PatchResources/units/avatars/avatar_02/',
    'Assets/DGB/PatchResources/units/avatars/_eye/cus_eye_000000/',
    'Assets/DGB/PatchResources/units/avatars/_face/cus_face_000000/',
    'Assets/DGB/PatchResources/units/avatars/_hair/hair_s/cus_hair_s_000000/',
    'Assets/DGB/PatchResources/units/avatars/_mouth/cus_mouth_000000/',
    'Assets/DGB/PatchResources/items/_armor/armor/item_amo_000000_b/',
    'Assets/DGB/PatchResources/items/_armor/cloth/item_amo_000000_a/'
)
$files = @('Assets/DGB/AddressableResources/units/avatars/avatar_00.prefab')
foreach ($name in @('iboss_redboar','iboss_ninetails','iboss_dokebiking','fboss_bulsan','fboss_ghostspider')) {
    $prefixes += "Assets/DGB/PatchResources/units/monster_3d/1c/$name/"
    $files += "Assets/DGB/AddressableResources/units/monster_3d/1c/$name/$name.prefab"
}
foreach ($relative in @($prefixes) + @($files)) {
    if (!(Test-Path -LiteralPath (Join-Path $project $relative))) { throw "Selected resource is missing: $relative" }
}
[ResourcePruner]::Plan($project,$output,$prefixes,$files)
