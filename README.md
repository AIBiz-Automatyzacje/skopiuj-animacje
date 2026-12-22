# Skopiuj animacje

Skill do Claude Code. Podajesz adres strony, a asystent wchodzi na nią jak człowiek, nagrywa animacje, sprawdza w kodzie, jak są zrobione, i odbudowuje je jako gotowe komponenty. Na końcu dostajesz raport HTML, z którego kopiujesz kod do swojego projektu.

## Co dostajesz

Dla każdej rozebranej strony powstaje folder z raportem `raport.html`:

- **Mapa oryginału.** Klatki kolejnych ekranów strony z numerami animacji. Najedziesz na numer i w klatce gra nagranie tej animacji.
- **Przykłady na żywo.** Odbudowane komponenty działają w raporcie, obok jest przełącznik „Nasza wersja / Oryginał”.
- **Filtr „Gdzie chcesz jej użyć?”.** Hero, menu, przyciski, napisy, karty, przewijanie, przejścia.
- **Przycisk „Kopiuj do projektu”** przy każdej animacji. Kopiuje paczkę dla asystenta AI: opis, parametry z oryginału, sposób użycia i cały kod komponentu.

Komponent to jeden plik JavaScript bez bibliotek. Ma `destroy()`, reaguje na systemowe „ogranicz ruch” i nie przechwytuje kółka myszy.

## Czego ten skill nie robi

Nie koduje w Twoim projekcie. Jego robota kończy się na raporcie i kodzie do skopiowania. Animację wstawiasz u siebie tak:

1. W raporcie klikasz „Kopiuj do projektu” przy wybranej animacji (albo „Do zestawu” przy kilku).
2. Wklejasz skopiowany tekst w sesji Claude Code otwartej w swoim projekcie.
3. Dopisujesz: „Wprowadź do mojego projektu animacje z katalogu poniżej. Dopasuj kolory i kroje do mojego designu.”

W paczce jest też lista pułapek, na które asystent trafia przy wdrożeniu: przypinanie sekcji, postój gotowej sceny, limity WebGL, wąski ekran.

## Instalacja

macOS i Linux:

```bash
git clone https://github.com/AIBiz-Automatyzacje/skopiuj-animacje.git ~/.claude/skills/skopiuj-animacje
```

Windows (PowerShell):

```powershell
git clone https://github.com/AIBiz-Automatyzacje/skopiuj-animacje.git "$env:USERPROFILE\.claude\skills\skopiuj-animacje"
```

Możesz też sklonować go do skilli jednego projektu: `<projekt>/.claude/skills/skopiuj-animacje`.

## Świeży komputer

Na komputerze, na którym nigdy nie było narzędzi programistycznych, przed instalacją skilla potrzebujesz trzech rzeczy:

1. **Claude Code**, zainstalowany i zalogowany: https://code.claude.com/docs/en/setup
2. **Git**, żeby pobrać skill.
   - macOS: wpisz w Terminalu `git --version`. Jeśli gita nie ma, system sam zaproponuje instalację narzędzi wiersza poleceń. Zgódź się i poczekaj, aż skończy.
   - Windows: `winget install --id Git.Git -e`, potem zamknij i otwórz terminal na nowo. Claude Code na Windowsie i tak korzysta z Git Bash, który przychodzi razem z gitem.
3. **Przeglądarka:** Google Chrome albo Microsoft Edge. Edge jest w Windowsie od razu.

Resztę (Node.js, Python, ffmpeg, sterowanie przeglądarką) instaluje `init`. Na Macu bez Homebrew zaczyna od instalacji Homebrew. Instalator Homebrew pyta o hasło do Maca, więc jeśli asystent nie może go podać, wypisze komendę do wklejenia w aplikacji Terminal. Po niej uruchom `init` jeszcze raz.

## Pierwsze uruchomienie

W Claude Code napisz:

```
/skopiuj-animacje init
```

Asystent sprawdzi, czy masz Node.js, Pythona, ffmpeg i przeglądarkę, którą da się sterować skryptem. Powie, czego brakuje, i po Twojej zgodzie to doinstaluje (Homebrew na macOS, winget na Windowsie, apt, dnf, pacman albo zypper na Linuksie). Na koniec robi próbę. Przeglądarka w tle nagrywa krótki film, a ffmpeg zamienia go na mp4. Dopiero gdy to się uda, asystent pisze, że można zaczynać.

To samo bez asystenta:

```bash
bash ~/.claude/skills/skopiuj-animacje/scripts/init.sh            # sprawdza
bash ~/.claude/skills/skopiuj-animacje/scripts/init.sh --install  # instaluje braki
```

```powershell
powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\.claude\skills\skopiuj-animacje\scripts\init.ps1"           # sprawdza
powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\.claude\skills\skopiuj-animacje\scripts\init.ps1" -Install  # instaluje braki
```

## Użycie

```
Skopiuj animacje ze strony https://example.com, na szybko.
```

- **Szybka rozbiórka:** do 6 najważniejszych animacji i 3 do 4 komponenty, w jednej sesji. W naszym teście na jednej stronie trwała ok. 15 minut.
- **Pełna rozbiórka:** 12 do 22 animacji i komponent dla każdej, którą da się odbudować. To kilka sesji pomocniczych i dużo limitu.

Inne zdania, na które skill reaguje: „rozbierz stronę…”, „chcę taką animację jak na…”, „jak oni zrobili ten scroll”, „przebuduj raport biblioteki animacji”.

Biblioteka powstaje w folderze `animacje-stron/` w bieżącym projekcie. Kolejne strony trafiają do tej samej biblioteki, a `index.html` jest ich spisem.

## Wymagania

- Claude Code
- Node.js 18 lub nowszy, Python 3.8 lub nowszy
- ffmpeg z koderem libx264
- Google Chrome albo Microsoft Edge oraz [dev-browser](https://www.npmjs.com/package/dev-browser) na macOS i Linuksie, a na Windowsie biblioteka `puppeteer-core` (dev-browser nie działa jeszcze na Windowsie)

Wszystko poza Claude Code sprawdza i instaluje `init`.

## Zasady

Z oryginału skill bierze mechanizm i wartości: czasy, krzywe, kolory, parametry shaderów. Kod komponentów powstaje od zera. Modele 3D, zdjęcia, filmy, kroje, logotypy i teksty zostają u właściciela strony. Asystent zachowuje się na stronie jak zwykły gość: nie loguje się, nie wysyła formularzy, nie obchodzi zabezpieczeń.

Nagrania oryginału w raporcie pokazują cudzą stronę. Są do Twojego wglądu, nie do publikacji.

## Ograniczenia

- Animacja, która jest samą treścią (film, rzeźbiony model 3D), zostaje w raporcie jako opis bez komponentu.
- Zrzuty ekranu, na których asystent sprawdza swoją robotę, pokazują pojedyncze chwile. Płynność ruchu oceniasz Ty.
- Strony z bramką na wejściu (ekran „Enter”, baner cookies) i strony zbudowane w całości na WebGL rozbierają się dłużej, a wynik bywa dalszy od oryginału.

## Pliki

| Plik | Rola |
|------|------|
| `SKILL.md` | Definicja skilla: tryby `init`, `rozbierz`, `raport` |
| `references/rozbiorka.md` | Nagrania, odczyt kodu, spis animacji, mapa oryginału |
| `references/komponenty.md` | Zasady budowy komponentów i pokazów |
| `scripts/init.sh`, `scripts/init.ps1` | Sprawdzenie i instalacja narzędzi |
| `scripts/rozpoznanie.mjs` | Pierwsze wejście na stronę: biblioteki, skrypty, style, płótna, klatki z przewijania |
| `scripts/nagraj.mjs` | Nagranie z kolejką (naraz najwyżej dwa), zamianą na mp4 i kontrolą płynności |
| `scripts/porownaj.mjs` | Plansze „oryginał i nasza wersja” dla każdego komponentu |
| `scripts/hook.js`, `scripts/scenariusz-wzor.js` | Przechwytywanie shaderów i wzór scenariusza nagrania |
| `scripts/przeglad-demo.js`, `scripts/sprawdz.py` | Kontrola pokazów i danych przed złożeniem raportu |
| `scripts/zbuduj-raport.py` | Składa raporty, katalogi dla AI i spis biblioteki |
| `assets/` | Szablon raportu, wzorzec komponentu, przykładowe dane |

---

Zrobione w [Akademii Automatyzacji](https://akademiaautomatyzacji.com).
