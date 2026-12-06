param([ValidateSet('front','back')][string]$View='front')
Add-Type -AssemblyName System.Drawing
$projectRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$previewRoot = Join-Path $projectRoot 'WebProto/arena/assets/realistic/previews'
$characterRoster = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'roster.json') -Raw | ConvertFrom-Json
$cellWidth=400
$cellHeight=510
$board = New-Object System.Drawing.Bitmap 1600,2630
$graphics = [System.Drawing.Graphics]::FromImage($board)
$graphics.Clear([System.Drawing.Color]::FromArgb(20,27,34))
$graphics.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$titleFont = New-Object System.Drawing.Font 'Malgun Gothic',22
$nameFont = New-Object System.Drawing.Font 'Malgun Gothic',16
$detailFont = New-Object System.Drawing.Font 'Malgun Gothic',10
$brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(235,235,225))
$mutedBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(172,186,196))
$title = if ($View -eq 'front') {'ProjectN · 실사풍 20종 무기 그립 수정 / 정면'} else {'ProjectN · 실사풍 20종 무기 그립 수정 / 백뷰'}
$graphics.DrawString($title,$titleFont,$brush,[single]20,[single]12)
$graphics.DrawString('실제 Blender 모델 · 손 부착 수정 · 게임 혼합/게시 검증 별도',$detailFont,$mutedBrush,[single]22,[single]52)
for ($characterIndex=0; $characterIndex -lt $characterRoster.Count; $characterIndex++) {
 $config = $characterRoster[$characterIndex]
 $previewPath = Join-Path $previewRoot ($config.id+'-'+$View+'.png')
 if (-not (Test-Path -LiteralPath $previewPath)) { throw "Missing preview: $previewPath" }
 $x=($characterIndex % 4)*$cellWidth
 $y=[Math]::Floor($characterIndex/4)*$cellHeight+80
 $picture = [System.Drawing.Image]::FromFile($previewPath)
 $graphics.DrawImage($picture,[int]$x,[int]$y,400,444)
 $graphics.DrawString($config.name,$nameFont,$brush,[single]($x+16),[single]($y+446))
 $graphics.DrawString($config.signature,$detailFont,$mutedBrush,[single]($x+16),[single]($y+478))
 $picture.Dispose()
}
$outputPath=Join-Path $previewRoot ('roster-'+$View+'.png')
$board.Save($outputPath,[System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose();$board.Dispose();$titleFont.Dispose();$nameFont.Dispose();$detailFont.Dispose();$brush.Dispose();$mutedBrush.Dispose()
Write-Output $outputPath
