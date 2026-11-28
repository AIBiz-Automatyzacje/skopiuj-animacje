# Sprawdza i instaluje narzędzia potrzebne skillowi "skopiuj-animacje" (Windows, PowerShell 5.1 i nowszy).
#
#   powershell -ExecutionPolicy Bypass -File init.ps1            tylko sprawdza
#   powershell -ExecutionPolicy Bypass -File init.ps1 -Install   instaluje to, czego brakuje (winget i npm)
#
# Potrzebne: Node.js 18+ z npm, Python 3.8+, ffmpeg (z libx264), przeglądarka Chrome albo Edge
# i biblioteka puppeteer-core w folderze %USERPROFILE%\.skopiuj-animacje (steruje przeglądarką przez scripts\przegladarka.mjs).
# Kod wyjścia 0, gdy wszystko działa, 1 gdy czegoś brakuje.
param([switch]$Install)

# Windows PowerShell 5.1 czyta ten plik jako UTF-8 dzięki znacznikowi BOM na początku. Nie zapisuj go bez BOM.
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dom = if ($env:SKOPIUJ_DOM) { $env:SKOPIUJ_DOM } else { Join-Path $HOME ".skopiuj-animacje" }
$script:Missing = $false
$script:Todo = @()

function Have($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Ok($name, $info) { Write-Host ("  OK     {0,-12} {1}" -f $name, $info) }
function Bad($name, $info, $fix) { Write-Host ("  BRAK   {0,-12} {1}" -f $name, $info); $script:Missing = $true; $script:Todo += $fix }
function RefreshPath {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

function PythonCmd {
  foreach ($c in @("python", "python3", "py")) {
    if (Have $c) {
      & $c -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" 2>$null
      if ($LASTEXITCODE -eq 0) { return $c }
    }
  }
  return $null
}
function NodeOk { if (-not (Have "node")) { return $false }; & node -e "process.exit(+process.versions.node.split('.')[0] >= 18 ? 0 : 1)" 2>$null; return ($LASTEXITCODE -eq 0) }
function FfmpegOk {
  if (-not ((Have "ffmpeg") -and (Have "ffprobe"))) { return $false }
  $enc = & ffmpeg -hide_banner -encoders 2>$null | Out-String
  return $enc -match "libx264"
}
function BrowserInfo { if (-not (NodeOk)) { return $null }; return (& node (Join-Path $here "przegladarka.mjs") sprawdz 2>$null | Select-Object -First 1) }
function BrowserOk { if (-not (NodeOk)) { return $false }; & node (Join-Path $here "przegladarka.mjs") sprawdz *> $null; return ($LASTEXITCODE -eq 0) }

function CheckAll {
  $script:Missing = $false; $script:Todo = @()
  if (NodeOk) { Ok "Node.js" (& node -v) }
  elseif (Have "node") { Bad "Node.js" ("jest " + (& node -v) + ", potrzebna wersja 18 lub nowsza") "winget upgrade OpenJS.NodeJS.LTS" }
  else { Bad "Node.js" "" "winget install -e --id OpenJS.NodeJS.LTS" }

  if (Have "npm") { Ok "npm" (& npm -v) } else { Bad "npm" "" "winget install -e --id OpenJS.NodeJS.LTS" }

  $py = PythonCmd
  if ($py) { Ok "Python" (((& $py --version 2>&1) -replace "Python ", "") + " (komenda: $py)") }
  else { Bad "Python" "potrzebny Python 3.8 lub nowszy" "winget install -e --id Python.Python.3.12" }

  if (FfmpegOk) { Ok "ffmpeg" (((& ffmpeg -version 2>$null | Select-Object -First 1) -split " ")[2]) }
  elseif (Have "ffmpeg") { Bad "ffmpeg" "jest, ale bez kodera libx264 albo bez ffprobe" "winget install -e --id Gyan.FFmpeg" }
  else { Bad "ffmpeg" "" "winget install -e --id Gyan.FFmpeg" }

  if (BrowserOk) { Ok "przeglądarka" (BrowserInfo) }
  elseif (NodeOk) { Bad "przeglądarka" (BrowserInfo) "npm install --prefix `"$dom`" puppeteer-core   (oraz Google Chrome albo Microsoft Edge)" }
  else { Bad "przeglądarka" "potrzebny najpierw Node.js" "winget install -e --id OpenJS.NodeJS.LTS" }
}

function InstallMissing {
  if (-not (Have "winget")) {
    Write-Host "  Nie ma polecenia winget (Instalator aplikacji z Microsoft Store), więc Node, Pythona i ffmpeg nie zainstaluję sam."
  } else {
    $flags = @("-e", "--accept-source-agreements", "--accept-package-agreements")
    if (-not (NodeOk)) { Write-Host "  -> instaluję Node.js"; winget install --id OpenJS.NodeJS.LTS @flags }
    if (-not (PythonCmd)) { Write-Host "  -> instaluję Pythona"; winget install --id Python.Python.3.12 @flags }
    if (-not (FfmpegOk)) { Write-Host "  -> instaluję ffmpeg"; winget install --id Gyan.FFmpeg @flags }
    RefreshPath
  }
  if ((Have "npm") -and -not (BrowserOk)) {
    Write-Host "  -> instaluję puppeteer-core w $dom"
    New-Item -ItemType Directory -Force -Path $dom | Out-Null
    & npm install --prefix $dom puppeteer-core --no-audit --no-fund
  }
}

function Smoke {
  $dir = Join-Path ([System.IO.Path]::GetTempPath()) ("animacje-init-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
  New-Item -ItemType Directory -Path $dir | Out-Null
  $slash = $dir -replace "\\", "/"
  $name = "animacje-init-" + $PID
  Set-Content -Path (Join-Path $dir "proba.html") -Encoding UTF8 -Value '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#e8590c"><h1 id="h" style="font:900 80px sans-serif">0</h1><script>let i = 0; setInterval(() => { h.textContent = ++i; }, 100);</script>'
  $js = @"
const p = await browser.getPage("t");
await p.setViewport({ width: 640, height: 400 });
await p.goto("file:///$slash/proba.html");
const rec = await p.screencast({ path: "$slash/proba.webm" });
await new Promise((r) => setTimeout(r, 1500));
await rec.stop();
console.log("nagrane");
"@
  Set-Content -Path (Join-Path $dir "proba.js") -Encoding UTF8 -Value $js
  Write-Host "Próba działania (przeglądarka w tle, nagranie, konwersja):"
  $out = & node (Join-Path $here "przegladarka.mjs") run (Join-Path $dir "proba.js") --browser $name --timeout 60 2>&1 | Out-String
  & node (Join-Path $here "przegladarka.mjs") stop $name *> $null
  $webm = Join-Path $dir "proba.webm"; $mp4 = Join-Path $dir "proba.mp4"
  if ((Test-Path $webm) -and ((Get-Item $webm).Length -gt 0)) { Ok "nagranie" "przeglądarka w tle nagrywa ekran" }
  else { Bad "nagranie" ("nie udało się nagrać ekranu: " + ($out.Trim() -split "`n" | Select-Object -Last 1)) "uruchom init jeszcze raz; jeśli błąd się powtarza, pokaż go asystentowi"; Remove-Item -Recurse -Force $dir; return }
  & ffmpeg -v error -y -i $webm -c:v libx264 -crf 28 -pix_fmt yuv420p -an $mp4 2>$null
  if ((Test-Path $mp4) -and ((Get-Item $mp4).Length -gt 0)) { Ok "klip" "ffmpeg zamienia nagranie na mp4" }
  else { Bad "klip" "ffmpeg nie przerobił nagrania na mp4" "winget install -e --id Gyan.FFmpeg" }
  Remove-Item -Recurse -Force $dir
}

Write-Host "Narzędzia dla skilla skopiuj-animacje (Windows):"
CheckAll
if ($script:Missing -and $Install) {
  Write-Host ""; Write-Host "Instalacja brakujących narzędzi:"
  InstallMissing
  Write-Host ""; Write-Host "Stan po instalacji:"
  CheckAll
}
if ((BrowserOk) -and (FfmpegOk)) { Write-Host ""; Smoke }

Write-Host ""
if (-not $script:Missing) { Write-Host "Gotowe: wszystko działa."; exit 0 }
Write-Host "Brakuje narzędzi. Komendy do uruchomienia:"
$script:Todo | Select-Object -Unique | ForEach-Object { Write-Host "    $_" }
if (-not $Install) { Write-Host "Albo uruchom ten skrypt z przełącznikiem -Install (zainstaluje to, co da się zainstalować automatycznie)." }
Write-Host "Po instalacji przez winget otwórz nowe okno terminala, żeby system zobaczył nowe programy."
exit 1
