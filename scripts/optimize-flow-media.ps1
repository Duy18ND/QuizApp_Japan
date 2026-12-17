<#
.SYNOPSIS
  Optimizes Google Flow (Imagen / Veo) media exports into lightweight web assets
  for Nihongo 問 (`client/src/assets/flow/`), honoring SRS NFR-01 (FCP < 1.5s).

.DESCRIPTION
  - Compresses MP4 loops to 1280x720, 24fps, H.264 (yuv420p, -movflags +faststart),
    audio stripped (-an), targeting <= 2 MB per clip.
  - Extracts a crisp WebP first-frame poster automatically from each video (or
    converts supplied PNG/JPG images to optimized WebP <= 300 KB).
  - Optionally generates a VP9 WebM version (-IncludeWebM) for even smaller Chrome/Edge loads.
  - Requires `ffmpeg` on PATH. Never runs git commands.

.EXAMPLE
  .\scripts\optimize-flow-media.ps1 -DayVideo "$HOME\Downloads\day.mp4" -NightVideo "$HOME\Downloads\night.mp4"

.EXAMPLE
  .\scripts\optimize-flow-media.ps1 -DayImage "$HOME\Downloads\day.png" -NightImage "$HOME\Downloads\night.png"
#>
[CmdletBinding()]
param(
    [string]$DayVideo,
    [string]$NightVideo,
    [string]$DayImage,
    [string]$NightImage,
    [string]$AuthBannerVideo,
    [string]$AuthBannerImage,
    [switch]$IncludeWebM,
    [int]$VideoCrf = 28,
    [int]$MaxWidth = 1280
)

$ErrorActionPreference = 'Stop'

$ffmpeg = Get-Command ffmpeg -ErrorAction SilentlyContinue
if (-not $ffmpeg) {
    Write-Error "Không tìm thấy 'ffmpeg' trong PATH. Cài nhanh bằng: winget install Gyan.FFmpeg"
    exit 1
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $repoRoot "client\src\assets\flow"
if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

function Convert-FlowImage {
    param([string]$InputPath, [string]$BaseName)
    if (-not (Test-Path $InputPath)) {
        throw "Không tìm thấy tệp ảnh: $InputPath"
    }
    $outWebp = Join-Path $outDir "$BaseName.webp"
    Write-Host "→ Tối ưu ảnh WebP: $BaseName.webp" -ForegroundColor Cyan
    & ffmpeg -y -hide_banner -loglevel error -i $InputPath `
        -vf "scale='min(1920,iw)':-2:flags=lanczos" `
        -c:v libwebp -quality 82 -compression_level 6 `
        $outWebp
    if ($LASTEXITCODE -ne 0) { throw "ffmpeg lỗi khi nén $InputPath" }
    $kb = [math]::Round((Get-Item $outWebp).Length / 1KB, 1)
    Write-Host "  ✓ Đã xuất $outWebp ($kb KB)" -ForegroundColor Green
}

function Convert-FlowVideo {
    param([string]$InputPath, [string]$BaseName, [bool]$ExtractPoster)
    if (-not (Test-Path $InputPath)) {
        throw "Không tìm thấy tệp video: $InputPath"
    }

    $outMp4 = Join-Path $outDir "$BaseName.mp4"
    Write-Host "→ Nén video H.264 MP4: $BaseName.mp4 (max ${MaxWidth}px, 24fps, không âm thanh)" -ForegroundColor Cyan
    & ffmpeg -y -hide_banner -loglevel error -i $InputPath `
        -an -vf "scale='min($MaxWidth,iw)':-2:flags=lanczos,fps=24" `
        -c:v libx264 -preset slow -crf $VideoCrf -pix_fmt yuv420p -movflags +faststart `
        $outMp4
    if ($LASTEXITCODE -ne 0) { throw "ffmpeg lỗi khi nén MP4 $InputPath" }
    $mb = [math]::Round((Get-Item $outMp4).Length / 1MB, 2)
    Write-Host "  ✓ Đã xuất $outMp4 ($mb MB)" -ForegroundColor Green
    if ($mb -gt 2.5) {
        Write-Warning "Tệp $BaseName.mp4 đang là $mb MB (> 2.5 MB). Thử tăng -VideoCrf 30 để nhẹ hơn cho 4G."
    }

    if ($IncludeWebM) {
        $outWebm = Join-Path $outDir "$BaseName.webm"
        Write-Host "→ Nén video VP9 WebM: $BaseName.webm" -ForegroundColor Cyan
        & ffmpeg -y -hide_banner -loglevel error -i $InputPath `
            -an -vf "scale='min($MaxWidth,iw)':-2:flags=lanczos,fps=24" `
            -c:v libvpx-vp9 -crf 34 -b:v 0 -row-mt 1 -deadline good -cpu-used 2 `
            $outWebm
        if ($LASTEXITCODE -ne 0) { throw "ffmpeg lỗi khi nén WebM $InputPath" }
        $wmb = [math]::Round((Get-Item $outWebm).Length / 1MB, 2)
        Write-Host "  ✓ Đã xuất $outWebm ($wmb MB)" -ForegroundColor Green
    }

    if ($ExtractPoster) {
        $outWebp = Join-Path $outDir "$BaseName.webp"
        Write-Host "→ Trích khung hình đầu làm poster WebP: $BaseName.webp" -ForegroundColor Cyan
        & ffmpeg -y -hide_banner -loglevel error -i $InputPath `
            -frames:v 1 -vf "scale='min(1920,iw)':-2:flags=lanczos" `
            -c:v libwebp -quality 84 -compression_level 6 `
            $outWebp
        if ($LASTEXITCODE -ne 0) { throw "ffmpeg lỗi khi trích poster từ $InputPath" }
        $kb = [math]::Round((Get-Item $outWebp).Length / 1KB, 1)
        Write-Host "  ✓ Đã xuất $outWebp ($kb KB)" -ForegroundColor Green
    }
}

$didWork = $false

if ($DayImage) { Convert-FlowImage -InputPath $DayImage -BaseName "scene-day"; $didWork = $true }
if ($DayVideo) { Convert-FlowVideo -InputPath $DayVideo -BaseName "scene-day" -ExtractPoster (-not [bool]$DayImage); $didWork = $true }

if ($NightImage) { Convert-FlowImage -InputPath $NightImage -BaseName "scene-night"; $didWork = $true }
if ($NightVideo) { Convert-FlowVideo -InputPath $NightVideo -BaseName "scene-night" -ExtractPoster (-not [bool]$NightImage); $didWork = $true }

if ($AuthBannerImage) { Convert-FlowImage -InputPath $AuthBannerImage -BaseName "auth-banner"; $didWork = $true }
if ($AuthBannerVideo) { Convert-FlowVideo -InputPath $AuthBannerVideo -BaseName "auth-banner" -ExtractPoster (-not [bool]$AuthBannerImage); $didWork = $true }

if (-not $didWork) {
    Write-Host "Chưa truyền tệp đầu vào nào. Ví dụ:" -ForegroundColor Yellow
    Write-Host '  .\scripts\optimize-flow-media.ps1 -DayVideo "C:\path\day.mp4" -NightVideo "C:\path\night.mp4"'
    exit 0
}

Write-Host "`nHoàn tất! Khởi động `npm run dev` để xem giao diện mới với tài sản Google Flow." -ForegroundColor Green
