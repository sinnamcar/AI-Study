<#
.SYNOPSIS
  여러 장의 이미지를 한 장의 "액자" 이미지로 합칩니다. (Windows 기본 .NET System.Drawing 사용, 설치 불필요)

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File frame_collage.ps1 -Images a.png,b.jpg,c.png -Output out.png
  powershell -ExecutionPolicy Bypass -File frame_collage.ps1 -Folder .\photos -Style gold -Title "우리 가족 2026" -Output family.png
#>
param(
    [string[]]$Images,                 # 이미지 경로 목록 (쉼표 구분)
    [string]$Folder,                   # 또는 폴더 (png/jpg/jpeg/bmp/gif/webp 제외 순서: 파일명순)
    [Parameter(Mandatory = $true)][string]$Output,
    [ValidateSet('auto', 'grid', 'row', 'column')][string]$Layout = 'auto',
    [int]$Columns = 0,                 # grid 일 때 열 수 (0 = 자동)
    [ValidateSet('wood', 'walnut', 'black', 'white', 'gold', 'silver')][string]$Style = 'wood',
    [ValidateSet('cover', 'contain')][string]$Fit = 'cover',  # cover=칸을 꽉 채우게 잘라냄, contain=잘림 없이 여백
    [int]$CellWidth = 600,
    [int]$CellHeight = 0,              # 0 = 이미지 비율에서 자동 결정
    [int]$Gap = 24,                    # 사진 사이 매트 간격
    [int]$MatWidth = 80,               # 사진 둘레 매트(흰 판) 폭. 0 이면 매트 없음
    [string]$MatColor = '#F4F1EA',
    [int]$FrameWidth = 70,             # 액자 테 두께
    [string]$Title = '',               # 하단 명판 문구 (한글 가능)
    [string]$Font = 'Malgun Gothic',
    [string]$Wall = '',                # 벽 배경색 (예: '#D9D4CC'). 비우면 액자만 출력
    [int]$WallMargin = 90
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function Get-Color([string]$hex) { [System.Drawing.ColorTranslator]::FromHtml($hex) }

# ---------- 1. 입력 이미지 수집 ----------
$exts = '.png', '.jpg', '.jpeg', '.bmp', '.gif', '.tif', '.tiff'
$paths = @()
if ($Folder) {
    $paths += Get-ChildItem -LiteralPath $Folder -File | Where-Object { $exts -contains $_.Extension.ToLower() } |
        Sort-Object Name | ForEach-Object { $_.FullName }
}
# powershell -File 로 호출하면 "a.png,b.png" 가 문자열 하나로 들어오므로 쉼표로 다시 나눈다
if ($Images) {
    foreach ($i in ($Images | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim().Trim('"') } | Where-Object { $_ })) {
        $paths += (Resolve-Path -LiteralPath $i).Path
    }
}
if ($paths.Count -eq 0) { throw "합칠 이미지가 없습니다. -Images 또는 -Folder 를 지정하세요. (.webp 는 System.Drawing 이 읽지 못하므로 png/jpg 로 변환 필요)" }

$bitmaps = foreach ($p in $paths) { [System.Drawing.Image]::FromFile($p) }
$n = $bitmaps.Count

# ---------- 2. 레이아웃 결정 ----------
if ($Layout -eq 'auto') {
    if ($n -le 3) { $Layout = 'row' } else { $Layout = 'grid' }
}
switch ($Layout) {
    'row'    { $cols = $n; $rows = 1 }
    'column' { $cols = 1; $rows = $n }
    'grid' {
        if ($Columns -gt 0) { $cols = $Columns } else { $cols = [math]::Ceiling([math]::Sqrt($n)) }
        $rows = [math]::Ceiling($n / $cols)
    }
}
if ($CellHeight -le 0) {
    # 이미지들의 평균 비율(세로/가로)로 칸 높이를 정함
    $ratio = ($bitmaps | ForEach-Object { $_.Height / $_.Width } | Measure-Object -Average).Average
    $CellHeight = [int]([math]::Round($CellWidth * $ratio))
}

$titleH = 0
if ($Title) { $titleH = [int]([math]::Max(70, $CellWidth * 0.14)) }

$innerW = $cols * $CellWidth + ($cols - 1) * $Gap
$innerH = $rows * $CellHeight + ($rows - 1) * $Gap
$matW = $innerW + 2 * $MatWidth
$matH = $innerH + 2 * $MatWidth + $titleH
$frameW = $matW + 2 * $FrameWidth
$frameH = $matH + 2 * $FrameWidth
$off = 0
if ($Wall) { $off = $WallMargin }
$W = $frameW + 2 * $off
$H = $frameH + 2 * $off + [int]($off * 0.3)

$canvas = New-Object System.Drawing.Bitmap $W, $H
$g = [System.Drawing.Graphics]::FromImage($canvas)
$g.SmoothingMode = 'AntiAlias'
$g.InterpolationMode = 'HighQualityBicubic'
$g.PixelOffsetMode = 'HighQuality'
$g.TextRenderingHint = 'AntiAliasGridFit'

# ---------- 3. 벽 + 그림자 ----------
if ($Wall) {
    $g.Clear((Get-Color $Wall))
    for ($s = 28; $s -ge 1; $s--) {
        $a = [int](5 * (29 - $s) / 28) + 1
        $b = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($a, 0, 0, 0))
        $g.FillRectangle($b, $off - $s + 10, $off - $s + 22, $frameW + 2 * $s - 20, $frameH + 2 * $s - 10)
        $b.Dispose()
    }
} else {
    $g.Clear([System.Drawing.Color]::Transparent)
}

# ---------- 4. 액자 테 (베벨 4면 + 결무늬) ----------
$styles = @{
    wood   = @{ base = '#8B5A2B'; light = '#B07A45'; dark = '#5A3515'; grain = $true;  lip = '#C9A36A' }
    walnut = @{ base = '#4A2E1C'; light = '#6B4630'; dark = '#2A190E'; grain = $true;  lip = '#8C6A48' }
    black  = @{ base = '#1C1C1C'; light = '#3A3A3A'; dark = '#050505'; grain = $false; lip = '#555555' }
    white  = @{ base = '#EDEBE6'; light = '#FFFFFF'; dark = '#C8C4BC'; grain = $false; lip = '#D8D4CC' }
    gold   = @{ base = '#B8923A'; light = '#E8CC7A'; dark = '#7A5A1A'; grain = $false; lip = '#F2DC96' }
    silver = @{ base = '#A8A8AC'; light = '#E2E2E6'; dark = '#6E6E74'; grain = $false; lip = '#F0F0F4' }
}
$st = $styles[$Style]
$fx = $off; $fy = $off; $fw = $FrameWidth

# 4면을 사다리꼴로 그려 입체감 (위/왼쪽 밝게, 아래/오른쪽 어둡게)
$P = { param($x, $y) New-Object System.Drawing.PointF $x, $y }
$outer = @((& $P $fx $fy), (& $P ($fx + $frameW) $fy), (& $P ($fx + $frameW) ($fy + $frameH)), (& $P $fx ($fy + $frameH)))
$inner = @((& $P ($fx + $fw) ($fy + $fw)), (& $P ($fx + $frameW - $fw) ($fy + $fw)), (& $P ($fx + $frameW - $fw) ($fy + $frameH - $fw)), (& $P ($fx + $fw) ($fy + $frameH - $fw)))
$sides = @(
    @{ pts = @($outer[0], $outer[1], $inner[1], $inner[0]); c1 = $st.light; c2 = $st.base; vertical = $true },   # top
    @{ pts = @($outer[1], $outer[2], $inner[2], $inner[1]); c1 = $st.base;  c2 = $st.dark; vertical = $false },  # right
    @{ pts = @($outer[2], $outer[3], $inner[3], $inner[2]); c1 = $st.base;  c2 = $st.dark; vertical = $true },   # bottom
    @{ pts = @($outer[3], $outer[0], $inner[0], $inner[3]); c1 = $st.light; c2 = $st.base; vertical = $false }   # left
)
foreach ($sd in $sides) {
    $xs = $sd.pts | ForEach-Object { $_.X }; $ys = $sd.pts | ForEach-Object { $_.Y }
    $rect = New-Object System.Drawing.RectangleF ([float]($xs | Measure-Object -Minimum).Minimum), ([float]($ys | Measure-Object -Minimum).Minimum), `
        ([float](($xs | Measure-Object -Maximum).Maximum - ($xs | Measure-Object -Minimum).Minimum) + 1), `
        ([float](($ys | Measure-Object -Maximum).Maximum - ($ys | Measure-Object -Minimum).Minimum) + 1)
    $mode = if ($sd.vertical) { 'Vertical' } else { 'Horizontal' }
    $br = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, (Get-Color $sd.c1), (Get-Color $sd.c2), ([System.Drawing.Drawing2D.LinearGradientMode]$mode)
    if ($sd -eq $sides[2] -or $sd -eq $sides[1]) { $br = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, (Get-Color $sd.c2), (Get-Color $sd.c1), ([System.Drawing.Drawing2D.LinearGradientMode]$mode) }
    $g.FillPolygon($br, [System.Drawing.PointF[]]$sd.pts)
    $br.Dispose()
}
# 나무결
if ($st.grain) {
    $rnd = New-Object System.Random 7
    $outerPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $outerPath.AddRectangle((New-Object System.Drawing.Rectangle $fx, $fy, $frameW, $frameH))
    $outerPath.AddRectangle((New-Object System.Drawing.Rectangle ($fx + $fw), ($fy + $fw), ($frameW - 2 * $fw), ($frameH - 2 * $fw)))
    $g.SetClip($outerPath)
    for ($k = 0; $k -lt 220; $k++) {
        $a = $rnd.Next(10, 38)
        $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb($a, 30, 15, 5)), ([float]($rnd.NextDouble() * 1.6 + 0.4))
        $t = $rnd.Next(0, $fw)
        # 가로 테(위/아래)엔 가로결, 세로 테(좌/우)엔 세로결
        $g.DrawLine($pen, $fx, $fy + $t, $fx + $frameW, $fy + $t + $rnd.Next(-2, 3))
        $g.DrawLine($pen, $fx, $fy + $frameH - $t, $fx + $frameW, $fy + $frameH - $t + $rnd.Next(-2, 3))
        $g.DrawLine($pen, $fx + $t, $fy + $fw, $fx + $t + $rnd.Next(-2, 3), $fy + $frameH - $fw)
        $g.DrawLine($pen, $fx + $frameW - $t, $fy + $fw, $fx + $frameW - $t + $rnd.Next(-2, 3), $fy + $frameH - $fw)
        $pen.Dispose()
    }
    $g.ResetClip()
}
# 모서리 대각선(연귀 이음) + 바깥/안쪽 테두리선
$edgePen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(90, 0, 0, 0)), 1.5
for ($c = 0; $c -lt 4; $c++) { $g.DrawLine($edgePen, $outer[$c], $inner[$c]) }
$g.DrawRectangle($edgePen, $fx, $fy, $frameW - 1, $frameH - 1)
$lipPen = New-Object System.Drawing.Pen (Get-Color $st.lip), ([float][math]::Max(3, $fw * 0.08))
$lw = $lipPen.Width / 2
$g.DrawRectangle($lipPen, [float]($fx + $fw - $lw), [float]($fy + $fw - $lw), [float]($frameW - 2 * $fw + 2 * $lw), [float]($frameH - 2 * $fw + 2 * $lw))

# ---------- 5. 매트 ----------
$mx = $fx + $fw; $my = $fy + $fw
$matBrush = New-Object System.Drawing.SolidBrush (Get-Color $MatColor)
$g.FillRectangle($matBrush, $mx, $my, $matW, $matH)
# 테 안쪽 그림자 (매트 위로 떨어지는 그림자)
for ($s = 0; $s -lt 14; $s++) {
    $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb([int](60 * (1 - $s / 14)), 0, 0, 0)), 1
    $g.DrawLine($pen, $mx, $my + $s, $mx + $matW, $my + $s)
    $g.DrawLine($pen, $mx + $s, $my, $mx + $s, $my + $matH)
    $pen.Dispose()
}

# ---------- 6. 사진 배치 ----------
$px0 = $mx + $MatWidth; $py0 = $my + $MatWidth
for ($i = 0; $i -lt $n; $i++) {
    $r = [math]::Floor($i / $cols); $c = $i % $cols
    # 마지막 줄이 덜 찼으면 가운데 정렬
    $inRow = [math]::Min($cols, $n - $r * $cols)
    $rowShift = ($cols - $inRow) * ($CellWidth + $Gap) / 2
    $cx = [int]($px0 + $rowShift + $c * ($CellWidth + $Gap))
    $cy = [int]($py0 + $r * ($CellHeight + $Gap))
    $img = $bitmaps[$i]

    if ($Fit -eq 'cover') {
        $scale = [math]::Max($CellWidth / $img.Width, $CellHeight / $img.Height)
        $sw = $CellWidth / $scale; $sh = $CellHeight / $scale
        $src = New-Object System.Drawing.RectangleF (($img.Width - $sw) / 2), (($img.Height - $sh) / 2), $sw, $sh
        $dst = New-Object System.Drawing.RectangleF $cx, $cy, $CellWidth, $CellHeight
    } else {
        $scale = [math]::Min($CellWidth / $img.Width, $CellHeight / $img.Height)
        $dw = $img.Width * $scale; $dh = $img.Height * $scale
        $src = New-Object System.Drawing.RectangleF 0, 0, $img.Width, $img.Height
        $dst = New-Object System.Drawing.RectangleF ($cx + ($CellWidth - $dw) / 2), ($cy + ($CellHeight - $dh) / 2), $dw, $dh
    }
    # 매트 창(베벨 컷) 느낌: 사진 둘레 밝은 선 + 옅은 그림자
    $bevel = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 255, 255, 255)), 3
    $g.DrawRectangle($bevel, $dst.X - 3, $dst.Y - 3, $dst.Width + 5, $dst.Height + 5)
    $shadow = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(70, 0, 0, 0)), 1.5
    $g.DrawRectangle($shadow, $dst.X - 1, $dst.Y - 1, $dst.Width + 1, $dst.Height + 1)
    $g.DrawImage($img, $dst, $src, [System.Drawing.GraphicsUnit]::Pixel)
    $bevel.Dispose(); $shadow.Dispose()
}

# ---------- 7. 명판(제목) ----------
if ($Title) {
    $fontSize = [float]($titleH * 0.40)
    $titleFont = New-Object System.Drawing.Font $Font, $fontSize, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
    $size = $g.MeasureString($Title, $titleFont)
    $plateW = [math]::Min($innerW, $size.Width + $fontSize * 2.4)
    $plateH = $fontSize * 1.9
    $plateX = $mx + ($matW - $plateW) / 2
    $plateY = $py0 + $innerH + ($MatWidth + $titleH - $plateH) / 2
    $plateRect = New-Object System.Drawing.RectangleF $plateX, $plateY, $plateW, $plateH
    $pb = New-Object System.Drawing.Drawing2D.LinearGradientBrush $plateRect, (Get-Color '#E9D08A'), (Get-Color '#A8842E'), ([System.Drawing.Drawing2D.LinearGradientMode]::Vertical)
    $g.FillRectangle($pb, $plateRect)
    $g.DrawRectangle((New-Object System.Drawing.Pen (Get-Color '#7A5E1E'), 1.5), $plateX, $plateY, $plateW, $plateH)
    $sf = New-Object System.Drawing.StringFormat
    $sf.Alignment = 'Center'; $sf.LineAlignment = 'Center'
    $g.DrawString($Title, $titleFont, (New-Object System.Drawing.SolidBrush (Get-Color '#3B2A08')), $plateRect, $sf)
}

# ---------- 8. 저장 ----------
if ([System.IO.Path]::IsPathRooted($Output)) { $outFull = $Output } else { $outFull = [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $Output)) }
$dir = Split-Path $outFull -Parent
if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
$ext = [System.IO.Path]::GetExtension($outFull).ToLower()
if ($ext -eq '.jpg' -or $ext -eq '.jpeg') {
    # JPG 는 투명 배경이 없으므로 벽색 없으면 흰색으로
    $flat = New-Object System.Drawing.Bitmap $W, $H
    $fg = [System.Drawing.Graphics]::FromImage($flat); $fg.Clear([System.Drawing.Color]::White); $fg.DrawImage($canvas, 0, 0, $W, $H); $fg.Dispose()
    $flat.Save($outFull, [System.Drawing.Imaging.ImageFormat]::Jpeg); $flat.Dispose()
} else {
    $canvas.Save($outFull, [System.Drawing.Imaging.ImageFormat]::Png)
}
$g.Dispose(); $canvas.Dispose(); foreach ($b in $bitmaps) { $b.Dispose() }
Write-Output "저장 완료: $outFull  (${W}x${H}px, 사진 ${n}장, ${cols}열 x ${rows}행, 스타일 $Style)"
