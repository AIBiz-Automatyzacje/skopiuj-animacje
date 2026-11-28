#!/usr/bin/env bash
# Sprawdza i instaluje narzędzia potrzebne skillowi „skopiuj-animacje” (macOS i Linux).
#
#   bash init.sh             tylko sprawdza, niczego nie instaluje
#   bash init.sh --install   instaluje to, czego brakuje, i sprawdza jeszcze raz
#
# Potrzebne: Node.js 18+ z npm, Python 3.8+, ffmpeg (z libx264) i przeglądarka sterowana skryptem:
# CLI dev-browser albo Chrome/Edge z biblioteką puppeteer-core (obie drogi obsługuje scripts/przegladarka.mjs).
# Kod wyjścia 0, gdy wszystko działa, 1 gdy czegoś brakuje.
set -u

INSTALL=0
[ "${1:-}" = "--install" ] && INSTALL=1
OS="$(uname -s)"
HERE="$(cd "$(dirname "$0")" && pwd)"
DOM="${SKOPIUJ_DOM:-$HOME/.skopiuj-animacje}"

# Windows (Git Bash, MSYS, Cygwin): robotę wykonuje wariant dla PowerShella
case "$OS" in
  MINGW*|MSYS*|CYGWIN*)
    PS1FILE="$HERE/init.ps1"
    command -v cygpath >/dev/null 2>&1 && PS1FILE="$(cygpath -w "$PS1FILE")"
    if [ "$INSTALL" = "1" ]; then exec powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PS1FILE" -Install
    else exec powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PS1FILE"; fi ;;
esac

MISSING=0
TODO=""
have() { command -v "$1" >/dev/null 2>&1; }
ok()   { printf '  OK     %-12s %s\n' "$1" "$2"; }
bad()  { printf '  BRAK   %-12s %s\n' "$1" "$2"; MISSING=1; TODO="${TODO}\n    $3"; }

BREW_OFF_PATH=0
BREW_URL="https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh"
BREW_CMD="/bin/bash -c \"\$(curl -fsSL $BREW_URL)\""
brew_env() { # Homebrew bywa zainstalowany, ale nieobecny w PATH (świeża instalacja, stare okno terminala)
  have brew && return 0
  local b
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do
    if [ -x "$b" ]; then eval "$("$b" shellenv)"; BREW_OFF_PATH=1; return 0; fi
  done
  return 1
}
brew_persist() { # żeby kolejne okna terminala też widziały brew
  local b line rc="$HOME/.zprofile"
  b="$(command -v brew)" || return 0
  line="eval \"\$($b shellenv)\""
  grep -qsF "$line" "$rc" || { printf '\n%s\n' "$line" >> "$rc"; echo "    dopisałem Homebrew do $rc"; }
}
install_brew() { # oficjalny instalator; potrzebuje hasła do Maca, więc bez niego oddaje komendę użytkownikowi
  echo "  → instaluję: Homebrew (oficjalny instalator z https://brew.sh)"
  if ! sudo -n true 2>/dev/null; then
    echo "    instalator Homebrew pyta o hasło do Maca, a w tym oknie nie da się go wpisać."
    echo "    Otwórz aplikację Terminal, wklej poniższą komendę, podaj hasło, a potem uruchom init jeszcze raz:"
    echo "    $BREW_CMD"
    return 1
  fi
  NONINTERACTIVE=1 /bin/bash -c "$(curl -fsSL "$BREW_URL")" || { echo "    instalacja Homebrew nie powiodła się"; return 1; }
  brew_env && brew_persist && PM="brew"
}

PM=""
if [ "$OS" = "Darwin" ]; then brew_env && PM="brew"
elif have apt-get; then PM="apt"
elif have dnf; then PM="dnf"
elif have pacman; then PM="pacman"
elif have zypper; then PM="zypper"
fi
SUDO=""
if [ "$(id -u)" != "0" ] && [ "$PM" != "brew" ]; then SUDO="sudo"; fi

pkg_cmd() { # $1 = node | python | ffmpeg
  case "$PM:$1" in
    brew:node) echo "brew install node" ;;
    brew:python) echo "brew install python" ;;
    brew:ffmpeg) echo "brew install ffmpeg" ;;
    apt:node) echo "$SUDO apt-get install -y nodejs npm" ;;
    apt:python) echo "$SUDO apt-get install -y python3" ;;
    apt:ffmpeg) echo "$SUDO apt-get install -y ffmpeg" ;;
    dnf:node) echo "$SUDO dnf install -y nodejs npm" ;;
    dnf:python) echo "$SUDO dnf install -y python3" ;;
    dnf:ffmpeg) echo "$SUDO dnf install -y ffmpeg" ;;
    pacman:node) echo "$SUDO pacman -S --noconfirm nodejs npm" ;;
    pacman:python) echo "$SUDO pacman -S --noconfirm python" ;;
    pacman:ffmpeg) echo "$SUDO pacman -S --noconfirm ffmpeg" ;;
    zypper:node) echo "$SUDO zypper install -y nodejs npm" ;;
    zypper:python) echo "$SUDO zypper install -y python3" ;;
    zypper:ffmpeg) echo "$SUDO zypper install -y ffmpeg" ;;
    *) if [ "$OS" = "Darwin" ]; then echo "Homebrew: $BREW_CMD   (potem init jeszcze raz)"
       else echo "zainstaluj pakiet $1 menedżerem pakietów swojego systemu"; fi ;;
  esac
}

run_install() { # $1 = opis, reszta = komenda
  local what="$1"; shift
  echo "  → instaluję: $what ($*)"
  if [ "${1:-}" = "sudo" ] && ! sudo -n true 2>/dev/null; then
    echo "    ta komenda wymaga hasła administratora. Uruchom ją samodzielnie w terminalu: $*"
    return 1
  fi
  "$@" || { echo "    instalacja nie powiodła się: $*"; return 1; }
}

node_ok()    { have node && node -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)' 2>/dev/null; }
python_ok()  { have python3 && python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)' 2>/dev/null; }
ffmpeg_ok()  { have ffmpeg && have ffprobe && ffmpeg -hide_banner -encoders 2>/dev/null | grep -q libx264; }
browser_ok() { node_ok && node "$HERE/przegladarka.mjs" sprawdz >/dev/null 2>&1; }

install_missing() {
  if [ "$OS" = "Darwin" ] && [ -z "$PM" ] && ! { node_ok && python_ok && ffmpeg_ok; }; then install_brew; fi
  [ "$PM" = "brew" ] && [ "$BREW_OFF_PATH" = "1" ] && brew_persist
  if [ -z "$PM" ] && [ "$OS" = "Darwin" ]; then
    : # komendę do instalacji Homebrew wypisał install_brew
  elif [ -z "$PM" ]; then
    echo "  Nie znalazłem menedżera pakietów (Homebrew, apt, dnf, pacman, zypper), więc Node, Pythona i ffmpeg nie zainstaluję sam."
  else
    if [ "$PM" = "apt" ] && ! { node_ok && python_ok && ffmpeg_ok; }; then
      run_install "odświeżenie listy pakietów" $SUDO apt-get update
    fi
    node_ok   || run_install "Node.js" $(pkg_cmd node)
    python_ok || run_install "Python 3" $(pkg_cmd python)
    ffmpeg_ok || run_install "ffmpeg" $(pkg_cmd ffmpeg)
  fi
  if have npm && ! browser_ok; then
    if ! have dev-browser; then
      run_install "dev-browser" npm install -g dev-browser || \
        echo "    jeśli błąd to EACCES: npm config set prefix ~/.npm-global, dodaj ~/.npm-global/bin do PATH i powtórz"
    fi
    if have dev-browser; then
      echo "  → sprawdzam przeglądarkę dla dev-browser (dev-browser install)"
      dev-browser install 2>&1 | sed 's/^/    /'
    fi
  fi
  if have npm && ! browser_ok; then # zapas: własny silnik na puppeteer-core i zainstalowanym Chrome
    mkdir -p "$DOM"
    run_install "puppeteer-core" npm install --prefix "$DOM" puppeteer-core --no-audit --no-fund
  fi
}

check_all() {
  MISSING=0; TODO=""
  if node_ok; then ok "Node.js" "$(node -v)"
  elif have node; then bad "Node.js" "jest $(node -v), potrzebna wersja 18 lub nowsza" "zaktualizuj Node.js do wersji 18+ (https://nodejs.org)"
  else bad "Node.js" "" "$(pkg_cmd node)"; fi

  if have npm; then ok "npm" "$(npm -v 2>/dev/null)"; else bad "npm" "" "$(pkg_cmd node)"; fi

  if python_ok; then ok "Python" "$(python3 --version 2>&1 | cut -d' ' -f2)"
  else bad "Python" "potrzebny python3 w wersji 3.8 lub nowszej" "$(pkg_cmd python)"; fi

  if ffmpeg_ok; then ok "ffmpeg" "$(ffmpeg -version 2>/dev/null | head -1 | cut -d' ' -f3)"
  elif have ffmpeg; then bad "ffmpeg" "jest, ale bez kodera libx264 albo bez ffprobe" "$(pkg_cmd ffmpeg)"
  else bad "ffmpeg" "" "$(pkg_cmd ffmpeg)"; fi

  if browser_ok; then ok "przeglądarka" "$(node "$HERE/przegladarka.mjs" sprawdz 2>/dev/null | head -1)"
  elif node_ok; then bad "przeglądarka" "$(node "$HERE/przegladarka.mjs" sprawdz 2>/dev/null | head -1)" "npm install -g dev-browser && dev-browser install"
  else bad "przeglądarka" "potrzebny najpierw Node.js" "$(pkg_cmd node)"; fi
}

smoke() { # próba całego łańcucha: przeglądarka w tle, nagranie ekranu, konwersja klipu
  local dir out name
  dir="$(mktemp -d 2>/dev/null || mktemp -d -t animacje-init)"
  name="animacje-init-$$" # własna nazwa, żeby równoległe sprawdzenia się nie zderzały
  cat > "$dir/proba.html" <<'HTML'
<!doctype html><meta charset="utf-8"><body style="margin:0;background:#e8590c"><h1 id="h" style="font:900 80px sans-serif">0</h1>
<script>let i = 0; setInterval(() => { h.textContent = ++i; }, 100);</script>
HTML
  cat > "$dir/proba.js" <<JS
const p = await browser.getPage("t");
await p.setViewport({ width: 640, height: 400 });
await p.goto("file://$dir/proba.html");
const rec = await p.screencast({ path: "$dir/proba.webm" });
await new Promise((r) => setTimeout(r, 1500));
await rec.stop();
console.log("nagrane");
JS
  echo "Próba działania (przeglądarka w tle, nagranie, konwersja):"
  out="$(node "$HERE/przegladarka.mjs" run "$dir/proba.js" --browser "$name" --timeout 60 2>&1)"
  node "$HERE/przegladarka.mjs" stop "$name" >/dev/null 2>&1
  if [ -s "$dir/proba.webm" ]; then ok "nagranie" "przeglądarka w tle nagrywa ekran"
  else bad "nagranie" "nie udało się nagrać ekranu: $(echo "$out" | tail -1)" "uruchom init jeszcze raz; jeśli błąd się powtarza, pokaż go asystentowi"; rm -rf "$dir"; return; fi
  if ffmpeg -v error -y -i "$dir/proba.webm" -c:v libx264 -crf 28 -pix_fmt yuv420p -an "$dir/proba.mp4" 2>/dev/null && [ -s "$dir/proba.mp4" ]; then
    ok "klip" "ffmpeg zamienia nagranie na mp4"
  else bad "klip" "ffmpeg nie przerobił nagrania na mp4" "$(pkg_cmd ffmpeg)"; fi
  rm -rf "$dir"
}

echo "Narzędzia dla skilla skopiuj-animacje ($OS${PM:+, menedżer pakietów: $PM}):"
check_all
if [ "$MISSING" = "1" ] && [ "$INSTALL" = "1" ]; then
  echo; echo "Instalacja brakujących narzędzi:"
  install_missing
  echo; echo "Stan po instalacji:"
  check_all
fi
if browser_ok && ffmpeg_ok; then echo; smoke; fi

echo
if [ "$MISSING" = "0" ]; then echo "Gotowe: wszystko działa."; exit 0; fi
echo "Brakuje narzędzi. Komendy do uruchomienia:"
printf '%b\n' "$TODO" | awk 'NF && !seen[$0]++'
[ "$INSTALL" = "0" ] && echo "Albo: bash \"$0\" --install   (zainstaluje to, co da się zainstalować automatycznie)"
exit 1
