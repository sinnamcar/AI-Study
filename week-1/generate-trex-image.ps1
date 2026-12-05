# 티라노사우루스 순대 레시피용 이미지를 OpenAI 이미지 API로 생성하고
# 레시피 파일 상단(제목 바로 아래)에 넣는 스크립트
#
# 사용법 (fal.ai):
#   $env:FAL_KEY = "fal_sk_..."      # 본인 키를 직접 입력
#   .\generate-trex-image.ps1 -Provider fal
#   (모델 경로가 다르면) .\generate-trex-image.ps1 -Provider fal -FalModel "fal-ai/모델-경로"
#
# 사용법 (OpenAI):
#   $env:OPENAI_API_KEY = "sk-..."
#   .\generate-trex-image.ps1 -Provider openai -Model "gpt-image-2.6"

param(
    [ValidateSet("fal", "openai")]
    [string]$Provider = "fal",
    [string]$Model = "gpt-image-2.6",
    [string]$FalModel = "fal-ai/gpt-image-2.6",
    [string]$Size = "1536x1024"
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if ($Provider -eq "fal" -and -not $env:FAL_KEY) {
    Write-Error "FAL_KEY 환경 변수가 없습니다. 먼저 키를 설정하세요."
}
if ($Provider -eq "openai" -and -not $env:OPENAI_API_KEY) {
    Write-Error "OPENAI_API_KEY 환경 변수가 없습니다. 먼저 키를 설정하세요."
}

$recipePath = Join-Path $PSScriptRoot "티라노사우루스_순대_레시피.md"
$imageName  = "티라노사우루스_순대.png"
$imagePath  = Join-Path $PSScriptRoot $imageName

$prompt = @"
A whimsical, appetizing food photograph of giant Korean sundae (blood sausage) made from a Tyrannosaurus rex.
Thick sliced sausage rounds over 10 cm wide, dark glossy casing, cross-section showing glass noodles, sticky rice,
minced meat and vegetables, arranged on a huge wooden cutting board in an S-curve shaped like a dinosaur tail.
Small bowls of salt-pepper-chili dip and ssamjang on the side. In the soft-focus background, a giant T. rex femur bone
and a steaming 200-liter cast iron pot outdoors. Warm natural light, Korean street food market vibe, playful but realistic,
high detail, no text.
"@

if ($Provider -eq "fal") {
    $w, $h = $Size -split "x"
    $body = @{
        prompt     = $prompt
        image_size = @{ width = [int]$w; height = [int]$h }
        num_images = 1
    } | ConvertTo-Json
    $headers = @{ Authorization = "Key $($env:FAL_KEY)" }
    $uri = "https://fal.run/$FalModel"
    Write-Host "이미지 생성 중... (fal.ai: $FalModel)"
} else {
    $body = @{
        model  = $Model
        prompt = $prompt
        size   = $Size
        n      = 1
    } | ConvertTo-Json
    $headers = @{ Authorization = "Bearer $($env:OPENAI_API_KEY)" }
    $uri = "https://api.openai.com/v1/images/generations"
    Write-Host "이미지 생성 중... (OpenAI: $Model)"
}

$bytesBody = [Text.Encoding]::UTF8.GetBytes($body)
$res = Invoke-RestMethod -Uri $uri -Method Post `
    -Headers $headers -ContentType "application/json; charset=utf-8" -Body $bytesBody

if ($Provider -eq "fal") { $item = $res.images[0] } else { $item = $res.data[0] }
if ($item.b64_json) {
    [IO.File]::WriteAllBytes($imagePath, [Convert]::FromBase64String($item.b64_json))
} elseif ($item.url) {
    Invoke-WebRequest -Uri $item.url -OutFile $imagePath
} else {
    Write-Error "응답에 이미지가 없습니다."
}
Write-Host "저장됨: $imagePath"

# 레시피 상단(제목 다음 줄)에 이미지 삽입. 이미 있으면 건너뜀
$utf8 = New-Object Text.UTF8Encoding($false)
$text = [IO.File]::ReadAllText($recipePath, $utf8)
$imgLine = "![티라노사우루스 순대]($imageName)"
if ($text.Contains($imgLine)) {
    Write-Host "레시피에 이미 이미지가 들어 있습니다."
} else {
    $nl = $text.IndexOf("`n")
    $text = $text.Substring(0, $nl + 1) + "`n" + $imgLine + "`n" + $text.Substring($nl + 1)
    [IO.File]::WriteAllText($recipePath, $text, $utf8)
    Write-Host "레시피 상단에 이미지를 넣었습니다."
}
