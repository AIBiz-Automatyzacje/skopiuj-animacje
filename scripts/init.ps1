# Sprawdza i instaluje narzędzia potrzebne skillowi "skopiuj-animacje" (Windows, PowerShell 5+).
#
#   powershell -ExecutionPolicy Bypass -File init.ps1            tylko sprawdza
#   powershell -ExecutionPolicy Bypass -File init.ps1 -Install   instaluje to, czego brakuje (przez winget i npm)
#
# Potrzebne: Node.js 18+ z npm, Python 3.8+, ffmpeg (z libx264), dev-browser z przeglądarką Chrome.
# Kod wyjścia 0, gdy wszystko działa, 1 gdy czegoś brakuje.
# UWAGA: ten wariant powstał na podstawie dokumentacji narzędzi i nie był uruchamiany na Windowsie.
# Jeśli coś pójdzie inaczej niż w opisie, zgłoś to użytkownikowi razem z komunikatem błędu.
param([switch]$Install)

# Windows PowerShell 5.1 czyta ten plik jako UTF-8 dzięki znacznikowi BOM na początku. Nie zapisuj go bez BOM:
# polskie litery rozsypałyby wtedy składnię. Konsola też ma pisać w UTF-8.
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

$script:Missing = $false
$script:Todo = @()

function Have($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Ok($name, $info) { Write-Host ("  OK     {0,-12} {1}" -f $name, $info) }
function Bad($name, $info, $fix) { Write-Host ("  BRAK   {0,-12} {1}" -f $name, $info); $script:Missing = $true; $script:Todo += $fix }
function RefreshPath {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

function PythonCmd {
  foreach ($c in @("python3", "python", "py")) {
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

function CheckAll {
  $script:Missing = $false; $script:Todo = @()
  if (NodeOk) { Ok "Node.js" (& node -v) }
  elseif (Have "node") { Bad "Node.js" ("jest " + (& node -v) + ", potrzebna wersja 18 lub nowsza") "winget upgrade OpenJS.NodeJS.LTS" }
  else { Bad "Node.js" "" "winget install -e --id OpenJS.NodeJS.LTS" }

  if (Have "npm") { Ok "npm" (& npm -v) } else { Bad "npm" "" "winget install -e --id OpenJS.NodeJS.LTS" }

  $py = PythonCmd
  if ($py) { Ok "Python" ((& $py --version 2>&1) -replace "Python ", "") + " (komenda: $py)" }
  else { Bad "Python" "potrzebny Python 3.8 lub nowszy" "winget install -e --id Python.Python.3.12" }

  if (FfmpegOk) { Ok "ffmpeg" (((& ffmpeg -version 2>$null | Select-Object -First 1) -split " ")[2]) }
  elseif (Have "ffmpeg") { Bad "ffmpeg" "jest, ale bez kodera libx264 albo bez ffprobe" "winget install -e --id Gyan.FFmpeg" }
  else { Bad "ffmpeg" "" "winget install -e --id Gyan.FFmpeg" }

  if (Have "dev-browser") { Ok "dev-browser" (& dev-browser --version 2>$null | Select-Object -First 1) }
  else { Bad "dev-browser" "" "npm install -g dev-browser; dev-browser install" }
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
  if ((Have "npm") -and -not (Have "dev-browser")) { Write-Host "  -> instaluję dev-browser"; npm install -g dev-browser; RefreshPath }
  if (Have "dev-browser") { Write-Host "  -> sprawdzam przeglądarkę dla dev-browser"; dev-browser install }
}

function Smoke {
  $dir = Join-Path ([System.IO.Path]::GetTempPath()) ("animacje-init-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
  New-Item -ItemType Directory -Path $dir | Out-Null
  $webm = (Join-Path $dir "proba.webm") -replace "\\", "/"
  $mp4 = Join-Path $dir "proba.mp4"
  $js = Join-Path $dir "proba.js"
  @"
const p = await browser.getPage("t");
await p.setViewport({ width: 640, height: 400 });
await p.goto("data:text/html,<body style='margin:0;background:%23e8590c'><h1 id=h style='font:900 80px sans-serif'>0</h1><script>let i=0;setInterval(()=>h.textContent=++i,100)</script>");
const rec = await p.screencast({ path: "$webm" });
await new Promise((r) => setTimeout(r, 1200));
await rec.stop();
"nagrane";
"@ | Set-Content -Path $js -Encoding UTF8
  Write-Host "Próba działania (przeglądarka w tle, nagranie, konwersja):"
  $out = & dev-browser --headless --browser animacje-init -t 60 run $js 2>&1 | Out-String
  & dev-browser stop animacje-init *> $null
  if ((Test-Path $webm) -and ((Get-Item $webm).Length -gt 0)) { Ok "nagranie" "przeglądarka w tle nagrywa ekran" }
  else { Bad "nagranie" ("dev-browser nie nagrał ekranu: " + ($out.Trim() -split "`n" | Select-Object -Last 1)) "dev-browser install"; Remove-Item -Recurse -Force $dir; return }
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
if ((Have "dev-browser") -and (FfmpegOk)) { Write-Host ""; Smoke }

Write-Host ""
if (-not $script:Missing) { Write-Host "Gotowe: wszystko działa."; exit 0 }
Write-Host "Brakuje narzędzi. Komendy do uruchomienia:"
$script:Todo | Select-Object -Unique | ForEach-Object { Write-Host "    $_" }
if (-not $Install) { Write-Host "Albo uruchom ten skrypt z przełącznikiem -Install (zainstaluje to, co da się zainstalować automatycznie)." }
Write-Host "Po instalacji przez winget otwórz nowe okno terminala, żeby system zobaczył nowe programy."
exit 1
