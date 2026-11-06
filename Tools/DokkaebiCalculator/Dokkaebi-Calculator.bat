@echo off
setlocal DisableDelayedExpansion
set "DKBI_CALC_SELF=%~f0"
set "DKBI_CALC_MODE=%~1"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -STA -Command "$ErrorActionPreference='Stop'; try { $text=[IO.File]::ReadAllText($env:DKBI_CALC_SELF,[Text.Encoding]::UTF8); $marker='#'+'__DKBI_POWERSHELL__'; $index=$text.IndexOf($marker,[StringComparison]::Ordinal); if($index -lt 0){throw 'Calculator content is missing.'}; & ([ScriptBlock]::Create($text.Substring($index+$marker.Length))) } catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }"
set "DKBI_CALC_EXIT=%ERRORLEVEL%"
if not "%DKBI_CALC_EXIT%"=="0" pause
exit /b %DKBI_CALC_EXIT%
#__DKBI_POWERSHELL__
$ErrorActionPreference = 'Stop'
$script:AttackThresholds = [double[]]@(
    2830,3100,4500,5220,6340,7380,8580,10070,11430,12810,
    13500,14150,14570,14980,15500,16600,17690,18730,19520,21090,
    22210,22800,23810,24560,24910,25320,25890,26640,27440,28070,
    28780,29520,30630,31840,32100,32370,32980,33850,35080,36260,
    37400,38470,39530,40610,41690,42770,43850,44940,46040,47130,
    48230,49340,50560,51440,51980,52620,53260,53900,54540,55170,
    55800,56420,57050,57670,58280,58890,59510,60110,60720,61320,
    61920,62510,63110,63700,64290,64870,65460,66040,66620,67200,
    67770,68340,68910,69480,70050,70610,71170,71730,72290,72850,
    73400,73950,74500,75050,75600,76140,76680,77230,77760,78300,
    78840,79370,79900,80440,80970,81490,82020,82540,83070,83590,
    84110,84630,85140,85660,86170,86690,87200,87710,88220,88730,
    89230,89740,90240,90740,91240,91740,92240,92740,93240,93730
)
$script:ExcludedContents = @('낙화의 전장','차원점령전','만귀비경')

function Read-PositiveNumber([string]$Text) {
    $clean = ($Text -replace '[,\s]','').ToLowerInvariant()
    if ($clean -notmatch '^([0-9]+(?:\.[0-9]+)?)(만|k)?$') { throw '숫자로 입력하세요. 예: 28070, 28,070, 2.807만' }
    $value = 0.0
    if (![double]::TryParse($Matches[1],[Globalization.NumberStyles]::AllowDecimalPoint,[Globalization.CultureInfo]::InvariantCulture,[ref]$value)) { throw '숫자 범위를 확인하세요.' }
    if ($Matches[2] -eq '만') { $value *= 10000.0 }
    elseif ($Matches[2] -eq 'k') { $value *= 1000.0 }
    if ([double]::IsNaN($value) -or [double]::IsInfinity($value) -or $value -le 0) { throw '0보다 큰 값을 입력하세요.' }
    return $value
}

function Convert-AttackToCombatPoint([double]$Attack) {
    if ($Attack -le 0 -or [double]::IsNaN($Attack) -or [double]::IsInfinity($Attack)) { throw '올바른 공격력을 입력하세요.' }
    if ($Attack -ge $script:AttackThresholds[-1]) { return 1300000.0 }
    if ($Attack -le $script:AttackThresholds[0]) { return 10000.0 * $Attack / $script:AttackThresholds[0] }
    for ($i=1; $i -lt $script:AttackThresholds.Length; $i++) {
        if ($Attack -le $script:AttackThresholds[$i]) {
            $portion = ($Attack-$script:AttackThresholds[$i-1]) / ($script:AttackThresholds[$i]-$script:AttackThresholds[$i-1])
            return 10000.0 * ($i+$portion)
        }
    }
    throw '환산 구간을 찾지 못했습니다.'
}

function Get-HuntingResult([double]$Attack, [string]$Content='일반 사냥터', [double]$Monster=0) {
    $cp = Convert-AttackToCombatPoint $Attack
    $low = 0.5*$cp
    $high = 1.3*$cp
    $excluded = $script:ExcludedContents -contains $Content
    $result = [ordered]@{
        Attack=$Attack; CombatPoint=$cp; Content=$Content; UpperExcluded=$excluded
        LowerBoundary=$low; UpperBoundary=$high
        MinimumInteger=[math]::Floor($low+0.00000001)+1
        MaximumInteger=[math]::Ceiling($high-0.00000001)-1
        IsCapped=($Attack -gt $script:AttackThresholds[-1])
        Monster=$Monster; Ratio=$null; Kind=''; Multiplier=$null
    }
    if ($Monster -gt 0) {
        $ratio = $Monster/$cp
        $result.Ratio=$ratio
        if ($excluded) {
            # The supplied notice exempts only the NEW upper penalty.
            # Do not claim that every older reward rule is also exempt.
            $result.Kind='excluded'
        } elseif ($Monster -ge $high-0.00000001) {
            # The notice does not specify equality. Treat the 30% boundary
            # conservatively as penalized instead of promising a safe map.
            $result.Kind='upper'; $result.Multiplier=0.2
        } elseif ($Monster -le $low+0.00000001) {
            $result.Kind='lower'
            $result.Multiplier=[math]::Max(0.1,[math]::Min(0.7,2.0*$ratio-0.3))
        } else {
            $result.Kind='normal'; $result.Multiplier=1.0
        }
    }
    return [pscustomobject]$result
}

function Format-Point([double]$Value) { return $Value.ToString('#,##0.##',[Globalization.CultureInfo]::InvariantCulture) }
function Format-Man([double]$Value) { return ($Value/10000.0).ToString('0.####',[Globalization.CultureInfo]::InvariantCulture)+'만' }

function Invoke-CalculatorChecks {
    $checks=0
    function Check-Near([double]$Actual,[double]$Expected,[string]$Name) {
        if ([math]::Abs($Actual-$Expected) -gt 0.000001) { throw "CHECK FAILED: $Name ($Actual != $Expected)" }
    }
    if ($script:AttackThresholds.Count -ne 130) { throw 'Expected 130 conversion rows.' }
    for ($i=0; $i -lt 130; $i++) {
        Check-Near (Convert-AttackToCombatPoint $script:AttackThresholds[$i]) (10000*($i+1)) "anchor $i"; $checks++
        if ($i -gt 0) {
            $mid=($script:AttackThresholds[$i-1]+$script:AttackThresholds[$i])/2.0
            Check-Near (Convert-AttackToCombatPoint $mid) (10000*($i+0.5)) "midpoint $i"; $checks++
        }
    }
    Check-Near (Convert-AttackToCombatPoint 1415) 5000 'first interval'; $checks++
    Check-Near (Convert-AttackToCombatPoint 100000) 1300000 'table cap'; $checks++
    foreach ($text in @('28070','28,070','2.807만','28.07k',' 2.807 만 ')) {
        Check-Near (Read-PositiveNumber $text) 28070 "parse $text"; $checks++
    }
    foreach ($bad in @('','0','-1','NaN','Infinity','2+2','1e9','1;calc')) {
        $rejected=$false; try { $null=Read-PositiveNumber $bad } catch { $rejected=$true }
        if (!$rejected) { throw "Invalid input accepted: $bad" }; $checks++
    }
    Check-Near (Convert-AttackToCombatPoint 30000) (320000+480.0/1110.0*10000) 'unchanged 30000 interval'; $checks++
    Check-Near (Convert-AttackToCombatPoint 43740) (460000+970.0/1080.0*10000) 'updated 43740 interval'; $checks++
    Check-Near (Convert-AttackToCombatPoint 78300) 1000000 'updated million anchor'; $checks++
    $r=Get-HuntingResult 47130
    Check-Near $r.CombatPoint 500000 'conversion'; Check-Near $r.MinimumInteger 250001 'strict minimum'; Check-Near $r.MaximumInteger 649999 'strict maximum'; $checks+=3
    foreach ($case in @(@(100000,0.1),@(150000,0.3),@(200000,0.5),@(250000,0.7),@(250001,1),@(649999,1),@(650000,0.2),@(650001,0.2))) {
        Check-Near (Get-HuntingResult 47130 '일반 사냥터' $case[0]).Multiplier $case[1] "reward $($case[0])"; $checks++
    }
    foreach ($content in $script:ExcludedContents) {
        $r=Get-HuntingResult 47130 $content 900000
        if (!$r.UpperExcluded -or $r.Kind -ne 'excluded' -or $null -ne $r.Multiplier) { throw "Incorrect exemption: $content" }; $checks++
    }
    return $checks
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()

$form = New-Object Windows.Forms.Form
$form.Text='도깨비의세계 사냥터 계산기'
$form.StartPosition='CenterScreen'
$form.Font=New-Object Drawing.Font('Malgun Gothic',10)
$form.AutoScaleMode=[Windows.Forms.AutoScaleMode]::Dpi
$workArea=[Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$form.ClientSize=New-Object Drawing.Size(760,([math]::Min(780,[math]::Max(520,$workArea.Height-120))))
$form.MinimumSize=New-Object Drawing.Size(640,520)

$root=New-Object Windows.Forms.FlowLayoutPanel
$root.Dock='Fill'; $root.FlowDirection='TopDown'; $root.WrapContents=$false; $root.AutoScroll=$true
$root.Padding=New-Object Windows.Forms.Padding(20)
$form.Controls.Add($root)
$script:FullWidthControls=New-Object 'Collections.Generic.List[Windows.Forms.Control]'

function Add-Block([Windows.Forms.Control]$Control) {
    $Control.Margin=New-Object Windows.Forms.Padding(0,0,0,12)
    $root.Controls.Add($Control)
    $script:FullWidthControls.Add($Control)
}
function New-TextLabel([string]$Text,[single]$Size=10,[switch]$Bold) {
    $label=New-Object Windows.Forms.Label
    $label.Text=$Text; $label.AutoSize=$true
    $weight=[Drawing.FontStyle]::Regular
    if ($Bold) { $weight=[Drawing.FontStyle]::Bold }
    $label.Font=New-Object Drawing.Font('Malgun Gothic',$Size,$weight)
    return $label
}

$title=New-TextLabel '내 공격력으로 사냥터 범위 확인' 18 -Bold
Add-Block $title
$sub=New-TextLabel '버프 없는 상태창 공격력 기준 · 추정 계산기 · v1.1 / 11월 6일 데이터'
$sub.ForeColor=[Drawing.SystemColors]::GrayText
Add-Block $sub

$inputGrid=New-Object Windows.Forms.TableLayoutPanel
$inputGrid.ColumnCount=2; $inputGrid.RowCount=2; $inputGrid.AutoSize=$false; $inputGrid.Height=72
$null=$inputGrid.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle([Windows.Forms.SizeType]::Percent,50)))
$null=$inputGrid.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle([Windows.Forms.SizeType]::Percent,50)))
$inputGrid.Controls.Add((New-TextLabel '내 공격력'),0,0)
$inputGrid.Controls.Add((New-TextLabel '사냥 콘텐츠'),1,0)
$attackBox=New-Object Windows.Forms.TextBox
$attackBox.Text='28,070'; $attackBox.Font=New-Object Drawing.Font('Malgun Gothic',14)
$attackBox.Dock='Fill'; $attackBox.MaxLength=30; $attackBox.AccessibleName='버프 없는 상태창 공격력'
$contentBox=New-Object Windows.Forms.ComboBox
$contentBox.DropDownStyle='DropDownList'; $contentBox.Dock='Fill'; $contentBox.AccessibleName='사냥 콘텐츠'
$contentBox.Items.AddRange([object[]]@('일반 사냥터','낙화의 전장','차원점령전','만귀비경'))
$contentBox.SelectedIndex=0
$inputGrid.Controls.Add($attackBox,0,1); $inputGrid.Controls.Add($contentBox,1,1)
Add-Block $inputGrid

$actionRow=New-Object Windows.Forms.FlowLayoutPanel
$actionRow.AutoSize=$true; $actionRow.WrapContents=$false
$calculateButton=New-Object Windows.Forms.Button
$calculateButton.Text='계산하기'; $calculateButton.AutoSize=$true; $calculateButton.Padding=New-Object Windows.Forms.Padding(12,4,12,4)
$helpButton=New-Object Windows.Forms.Button
$helpButton.Text='계산 기준'; $helpButton.AutoSize=$true; $helpButton.Padding=New-Object Windows.Forms.Padding(8,4,8,4)
$actionRow.Controls.Add($calculateButton); $actionRow.Controls.Add($helpButton)
Add-Block $actionRow
$form.AcceptButton=$calculateButton

$errorLabel=New-TextLabel ''
$errorLabel.ForeColor=[Drawing.SystemColors]::HotTrack
Add-Block $errorLabel
$convertedLabel=New-TextLabel '' 12
Add-Block $convertedLabel
$rangeTitle=New-TextLabel '모델상 페널티 없는 일반 사냥터' 11 -Bold
Add-Block $rangeTitle
$rangeLabel=New-TextLabel '' 22 -Bold
$rangeLabel.AccessibleName='몬스터 전투력 권장 범위'
Add-Block $rangeLabel
$boundaryLabel=New-TextLabel ''
Add-Block $boundaryLabel
$capLabel=New-TextLabel ''
$capLabel.ForeColor=[Drawing.SystemColors]::GrayText
Add-Block $capLabel

$monsterLabel=New-TextLabel '몬스터 전투력 확인 (선택 · 예: 385000 또는 38.5만)' 10 -Bold
Add-Block $monsterLabel
$monsterBox=New-Object Windows.Forms.TextBox
$monsterBox.MaxLength=30; $monsterBox.AccessibleName='확인할 몬스터 전투력'
Add-Block $monsterBox
$verdictLabel=New-TextLabel '' 12 -Bold
$verdictLabel.AccessibleName='선택한 몬스터의 보상 판정'
Add-Block $verdictLabel

$noticeLabel=New-TextLabel "추가 공지 반영`r`n공격력으로 환산한 전투력보다 30% 높은 요귀 사냥 시 보상 획득률 80% 감소.`r`n상위 페널티 제외: 낙화의 전장 · 차원점령전 · 만귀비경"
Add-Block $noticeLabel
$basisLabel=New-TextLabel "확인 범위`r`n11/6 최신 번들의 환산표 130개 구간과 상위 설정 1.3배·보상 20%를 반영했습니다. 환산 보간·실제 비교 코드·버프 반영은 미검증입니다. 공지에 등호가 없어 상위 경계 30%는 보수적으로 제외합니다. 사냥터 이름 대신 실제 몬스터 전투력을 비교하세요."
$basisLabel.ForeColor=[Drawing.SystemColors]::GrayText
Add-Block $basisLabel

function Resize-Calculator {
    $width=[math]::Max(360,$root.ClientSize.Width-$root.Padding.Horizontal-[Windows.Forms.SystemInformation]::VerticalScrollBarWidth-4)
    foreach ($control in $script:FullWidthControls) {
        $control.Width=$width
        if ($control -is [Windows.Forms.Label]) { $control.MaximumSize=New-Object Drawing.Size($width,0) }
    }
}

function Update-Calculator {
    try { $attack=Read-PositiveNumber $attackBox.Text }
    catch {
        $errorLabel.Text=$_.Exception.Message
        $convertedLabel.Text=''; $rangeLabel.Text='—'; $boundaryLabel.Text=''; $capLabel.Text=''; $verdictLabel.Text=''
        return
    }
    $errorLabel.Text=''
    $monster=0.0
    if (![string]::IsNullOrWhiteSpace($monsterBox.Text)) {
        try { $monster=Read-PositiveNumber $monsterBox.Text }
        catch { $errorLabel.Text='몬스터 전투력: '+$_.Exception.Message }
    }
    $r=Get-HuntingResult $attack ([string]$contentBox.SelectedItem) $monster
    $convertedLabel.Text='내 공격력 환산 전투력: '+(Format-Point $r.CombatPoint)+'  ('+(Format-Man $r.CombatPoint)+')'
    if ($r.UpperExcluded) {
        $rangeTitle.Text='공지의 상위 80% 감소 제외 대상'
        $rangeLabel.Text='이번 상위 페널티 제한 없음'
        $boundaryLabel.Text='이 콘텐츠의 기존 하위 페널티 적용 여부는 판정하지 않습니다. 모든 보상을 100% 받는다는 뜻은 아닙니다.'
    } else {
        $rangeTitle.Text='모델상 페널티 없는 일반 사냥터'
        if ($r.MinimumInteger -le $r.MaximumInteger) {
            $rangeLabel.Text=(Format-Point $r.MinimumInteger)+' ~ '+(Format-Point $r.MaximumInteger)
        } else { $rangeLabel.Text='해당하는 정수 전투력 없음' }
        $boundaryLabel.Text=(Format-Man $r.LowerBoundary)+' 초과 ~ '+(Format-Man $r.UpperBoundary)+' 미만'+"`r`n"+'상위 80% 감소 시작선: '+(Format-Point $r.UpperBoundary)+' (경계 보수 적용)'
    }
    if ($r.IsCapped) { $capLabel.Text='모델의 환산표 상한 적용: 공격력 93,730 초과는 환산 전투력 130만으로 고정합니다.' }
    else { $capLabel.Text='' }
    $verdictLabel.Text='몬스터 전투력을 입력하면 이 공격력으로 보상 판정을 확인할 수 있습니다.'
    if ($monster -gt 0) {
        if ($r.Kind -eq 'excluded') { $verdictLabel.Text='추가된 상위 페널티 제외 · 다른 보상 조건은 별도' }
        else {
            $percent=100.0*$r.Multiplier
            if ($r.Kind -eq 'upper') { $verdictLabel.Text='상위 페널티: 보상 20% (80% 감소)' }
            elseif ($r.Kind -eq 'lower') { $verdictLabel.Text='하위 페널티 추정: 보상 '+$percent.ToString('0.##')+'% ('+(100-$percent).ToString('0.##')+'% 감소)' }
            else { $verdictLabel.Text='모델상 페널티 없음: 보상 100%' }
        }
    }
    Resize-Calculator
}

$calculateButton.Add_Click({ Update-Calculator })
$attackBox.Add_TextChanged({ Update-Calculator })
$monsterBox.Add_TextChanged({ Update-Calculator })
$contentBox.Add_SelectedIndexChanged({ Update-Calculator })
$form.Add_Resize({ Resize-Calculator })
$helpButton.Add_Click({
    $message="이 계산기는 공식 서버 코드를 검증한 도구가 아닙니다.`r`n`r`n1. 버프 없는 상태창 공격력을 넣습니다. 장비 공격력만 합산하는 뜻은 아닙니다. 서버의 버프 제외 여부는 미확인입니다.`r`n2. 11월 6일 최신 번들의 환산표 130개 구간을 사용합니다. v1.0에서 88개 구간이 바뀌었습니다. 구간 사이는 선형 보간하며 93,730 이상은 모델상 130만으로 제한합니다.`r`n3. 일반 사냥터에서 몬스터 전투력이 환산 전투력의 50%보다 높고 130%보다 낮은 범위를 표시합니다. 실제 게임의 비교·보간 코드 본문은 복원하지 못했습니다.`r`n4. 하위 배율은 몬스터/환산 전투력 비율을 사용한 재구성 모델입니다.`r`n5. 최신 데이터에서 상위 시작 비율 1.3, 배율 0.2, 하한 비율 5, 하한 배율 0.2를 확인했습니다. 상위 시작·하한 배율이 모두 20%이므로 현재 모델에서 더 강한 몬스터도 추가로 줄지 않습니다.`r`n6. 첨부 공지의 새 상위 페널티는 보상 80% 감소(20% 획득)이며 지정된 세 콘텐츠는 제외합니다. 정확히 30% 높은 경계는 보수적으로 제외하며 실제 등호 판정은 미확인입니다.`r`n`r`nv1.1 · 11/6 설치 데이터 재추출 · 인터넷 연결 및 게임 실행 불필요"
    [Windows.Forms.MessageBox]::Show($form,$message,'계산 기준',[Windows.Forms.MessageBoxButtons]::OK,[Windows.Forms.MessageBoxIcon]::Information) | Out-Null
})
Resize-Calculator
Update-Calculator

if ($env:DKBI_CALC_MODE -eq '--self-test') {
    $total=Invoke-CalculatorChecks
    if ($rangeLabel.Text -ne '150,001 ~ 389,999') { throw 'Initial result is incorrect.' }
    $attackBox.Text='47,130'; $monsterBox.Text='650000'; Update-Calculator
    if ($verdictLabel.Text -notlike '*보상 20%*') { throw 'Upper penalty UI failed.' }
    $monsterBox.Text='150000'; Update-Calculator
    if ($verdictLabel.Text -notlike '*보상 30%*') { throw 'Lower penalty UI failed.' }
    $contentBox.SelectedIndex=1; Update-Calculator
    if ($rangeLabel.Text -ne '이번 상위 페널티 제한 없음') { throw 'Content exception UI failed.' }
    $contentBox.SelectedIndex=0; $attackBox.Text='28,070'; $monsterBox.Text='385000'; Update-Calculator
    $root.PerformLayout(); $form.PerformLayout()
    if ($env:DKBI_CALC_RENDER) {
        $form.ShowInTaskbar=$false; $form.StartPosition='Manual'
        $form.Location=New-Object Drawing.Point(-20000,-20000)
        $form.Opacity=0
        $form.ClientSize=New-Object Drawing.Size(760,900)
        $form.Show()
        [Windows.Forms.Application]::DoEvents()
        Resize-Calculator; $root.PerformLayout(); $form.PerformLayout()
        $bitmap=New-Object Drawing.Bitmap($form.Width,$form.Height)
        try { $form.DrawToBitmap($bitmap,(New-Object Drawing.Rectangle(0,0,$form.Width,$form.Height))); $bitmap.Save($env:DKBI_CALC_RENDER,[Drawing.Imaging.ImageFormat]::Png) } finally { $bitmap.Dispose() }
        $form.Hide()
    }
    $form.Dispose()
    Write-Output "PASS: $total calculation checks and UI state checks."
    exit 0
}

try { $null=$form.ShowDialog() } finally { $form.Dispose() }
