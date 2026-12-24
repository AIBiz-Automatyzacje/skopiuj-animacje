---
name: skopiuj-animacje
description: Kopiuje animacje z dowolnej strony internetowej. Wchodzi na stronę jak człowiek, nagrywa animacje, odczytuje z kodu czasy, krzywe i parametry, odbudowuje mechanizm jako samodzielne komponenty (jeden plik JS, bez bibliotek) i składa raport HTML z mapą oryginału, przykładami na żywo i paczkami kodu do skopiowania do własnej sesji kodowania. Używaj zawsze, gdy użytkownik podaje adres strony i chce „taką animację”, „taki efekt”, „skopiować ruch”, „zobaczyć, jak to jest zrobione”, „rozebrać stronę”, gdy pyta „jak oni zrobili ten scroll”, gdy chce przebudować raport biblioteki animacji albo przygotować narzędzia (init, instalacja dev-browser i ffmpeg). Także na hasła „skopiuj animacje”, „biblioteka animacji”, „animacje ze strony”, „/skopiuj-animacje”. Skill nie koduje w projekcie użytkownika, tylko oddaje raport i kod do skopiowania. Działa na macOS, Windowsie i Linuksie.
---

# Skopiuj animacje

Z dowolnej strony robisz bibliotekę: nagranie każdej animacji, opis mechanizmu, własny komponent i raport,
z którego jednym kliknięciem kopiuje się paczkę kodu dla asystenta AI.

**Gdzie kończy się ten skill.** Skill kopiuje, opisuje i generuje kod. Wstawianie animacji do czyjegoś projektu
to osobna robota w sesji tego projektu: użytkownik wkleja tam paczkę skopiowaną z raportu. Dlatego na prośbę
„wstaw mi to na moją stronę” nie edytujesz projektu, tylko prowadzisz do sekcji „Co dalej z kodem”.

**Co bierzemy z oryginału.** Mechanizm i wartości: czasy, krzywe, kolory, parametry shaderów. Kod piszemy
własny. Modele 3D, zdjęcia, filmy, kroje, logotypy i teksty zostają u właściciela strony. Na stronie zachowujesz
się jak zwykły gość: bez logowania, bez wysyłania formularzy, bez obchodzenia zabezpieczeń.

`SKILL` w tym dokumencie oznacza folder, w którym leży ten plik.

## Tryby

| Prośba użytkownika | Tryb | Co czytasz |
|---|---|---|
| „przygotuj narzędzia”, pierwsze użycie, błąd braku narzędzia | `init` | sekcja niżej |
| adres strony + „skopiuj”, „rozbierz”, „chcę taką animację”, „jak to zrobili” | `rozbierz` | `references/rozbiorka.md`, potem `references/komponenty.md` |
| „przebuduj raport”, zmiana w komponencie albo w danych | `raport` | sekcja niżej |
| „wstaw to do mojego projektu”, „przerób moją stronę w tym stylu” | poza skillem | sekcja „Co dalej z kodem” |

Pliki z `references/` czytaj dopiero wtedy, gdy wchodzisz w dany tryb. Każdy ma komplet zasad swojego etapu.

## Mac, Windows, Linux

Skill działa na wszystkich trzech. Różnice, o których musisz pamiętać:

- **Python.** W tym dokumencie komenda to `python3`. Na Windowsie zwykle jest `python` albo `py -3`
  (`init` wypisuje, która działa). Skrypty używają tylko biblioteki standardowej.
- **Powłoka.** Przykłady są w składni bash. Na Windowsie Claude Code uruchamia je w Git Bash, więc działają
  bez zmian. W czystym PowerShellu zamiast `cat a b > c` użyj `Get-Content a, b | Set-Content c`.
- **Ścieżki.** `~` to folder domowy (na Windowsie `C:\Users\<nazwa>`). W skryptach przeglądarki i w adresach
  `file:///` pisz ukośniki w prawo także na Windowsie: `C:/Users/…/plik.png`, `file:///C:/Users/…/raport.html`.
- **ffmpeg.** Komendy są te same. Nie używaj wzorców `-pattern_type glob` (na Windowsie ich nie ma) ani filtra
  `drawtext` (wiele kompilacji go nie ma).

## Gdzie leży biblioteka

1. Użytkownik podał folder: używasz go.
2. Nie podał: szukasz istniejącej biblioteki w projekcie (folder, który ma podfoldery z `animacje.json`), np.
   `find . -maxdepth 6 -name animacje.json -not -path "*/node_modules/*"`.
3. Nie ma żadnej: zakładasz `animacje-stron/` w bieżącym folderze i mówisz użytkownikowi, gdzie powstała.

Układ: `<biblioteka>/index.html` (spis stron) oraz `<biblioteka>/<strona>/` z plikami `animacje.json`, `site.json`,
`klipy/`, `komponenty/`, `zrodla/`, `mapa/`, `raport.html`, `dla-ai.md`. Nazwa folderu strony to krótki slug
z domeny (`lusion`, `dropbox-brand`).

Surowe nagrania i pliki robocze trzymasz poza biblioteką, w `~/.dev-browser/v1/tmp/animacje-<strona>/`.
Ważą setki megabajtów i nie powinny trafić do repozytorium ani do synchronizacji. Po akceptacji raportu
zaproponuj ich usunięcie.

## Tryb `init`: narzędzia

Skill potrzebuje Node.js 18+, Pythona 3.8+, ffmpeg (z koderem libx264) i przeglądarki sterowanej skryptem.
Przeglądarką zawsze sterujesz przez `node SKILL/scripts/przegladarka.mjs run <skrypt.js> --browser <nazwa>`.
Na macOS i Linuksie uruchamia on CLI `dev-browser`, a na Windowsie (którego dev-browser nie obsługuje) własny
silnik na bibliotece `puppeteer-core` i zainstalowanym Chrome albo Edge. Skrypty piszesz tak samo w obu przypadkach.

1. Sprawdź stan (niczego nie instaluje):
   - macOS i Linux: `bash SKILL/scripts/init.sh`
   - Windows: `powershell -ExecutionPolicy Bypass -File SKILL/scripts/init.ps1`
     (uruchomienie `bash SKILL/scripts/init.sh` w Git Bash samo przekazuje robotę do `init.ps1`)
2. Jeśli czegoś brakuje, powiedz użytkownikowi, co zostanie zainstalowane i czym (Homebrew na macOS, apt, dnf,
   pacman albo zypper na Linuksie, winget na Windowsie, do tego npm), i po jego zgodzie uruchom to samo
   z `--install` (Windows: `-Install`). Instalacja zmienia system użytkownika, dlatego nie robisz jej bez pytania.
3. Skrypt kończy próbą całego łańcucha: przeglądarka w tle nagrywa krótki film, ffmpeg zamienia go na mp4.
   „Gotowe: wszystko działa” oznacza, że można zaczynać.
4. Na Macu bez Homebrew `--install` najpierw instaluje Homebrew oficjalnym instalatorem z https://brew.sh,
   więc w kroku 2 wymień go na liście razem z resztą. Instalator potrzebuje hasła do Maca. Gdy nie da się go
   podać w tym oknie, skrypt wypisuje komendę do wklejenia w aplikacji Terminal. Przekaż ją i poproś
   o ponowne uruchomienie `init` po instalacji.
5. Czego skrypt nie umie zainstalować sam (brak winget, komenda wymagająca hasła administratora),
   wypisuje jako gotowe komendy. Przekaż je użytkownikowi dokładnie w tej postaci.
6. Na Windowsie po instalacji przez winget trzeba otworzyć nowe okno terminala, żeby system zobaczył nowe programy.

Przed trybem `rozbierz` uruchom sprawdzenie (krok 1), chyba że w tej rozmowie już przeszło.

## Tryb `rozbierz`: od adresu do raportu

Zanim zaczniesz, powiedz użytkownikowi, ile to kosztuje, i ustal zakres:

- **pełna rozbiórka**: 12 do 22 animacji, komponent dla każdej, którą da się odbudować. To długa praca:
  jedna sesja na nagrania i spis, dwie na komponenty, potem złożenie. Zużywa dużo limitu;
- **szybka rozbiórka**: do 6 najważniejszych animacji i 3 do 4 komponenty, w jednej sesji, zwykle
  kwadrans do pół godziny. Wybierz ją, gdy użytkownik chce „kilka najlepszych”, „na próbę” albo wskazał
  konkretną animację.

### Strona, która już jest w bibliotece

Zanim cokolwiek zapiszesz, sprawdź, czy `<biblioteka>/<strona>/` już istnieje (ten sam slug z domeny). Jeśli tak,
nie nadpisujesz jej bez pytania. Powiedz, co tam jest (liczba animacji i komponentów z `animacje.json`, data
ostatniej zmiany) i zapytaj, co zrobić:

- **nadpisać**: stary folder znika, rozbiórka idzie od zera w tym samym miejscu;
- **uzupełnić** (gdy to szybka rozbiórka, zwykle 6 animacji): zostają numery, nazwy, klipy i nazwy funkcji z opcjami, nowe animacje idą od
  następnego numeru, a stare pokazy przechodzą tę samą kontrolę co nowe. Etap 1 robisz od nowa na całej stronie, propozycje zapisujesz
  w osobnym pliku, a każdy stary plik przed zmianą kopiujesz do `ROBOCZY/stare/`. Zmianę domyślnego działania starego komponentu zgłaszasz.
  Najpierw sprawdź, czy pod adresem jest wciąż ta sama strona (tytuł, nazwy skryptów i stylów, ekran startowy obok starego klipu). Gdy zbudowano ją
  od nowa, stare animacje zostają z dopiskiem „z wersji strony z <data>”, nowe opisują obecną, a mapa pokazuje najpierw obecną, potem dawną;
- **zapisać obok**: nowy folder `<strona>-2` (albo kolejny wolny numer), stary zostaje nietknięty;
- **przerwać**.

Pytasz także wtedy, gdy użytkownik z góry poprosił o całość bez przerw, chyba że wprost kazał nadpisać.
Przy nadpisaniu najpierw przenieś stary folder do kosza albo do `~/.dev-browser/v1/tmp/animacje-<strona>-stare/`,
dopiero potem zapisuj nowe pliki.

### Etapy

0. **Komputer nie może zasnąć**: na macOS uruchom w tle `caffeinate -i -t 14400`, na Windowsie wyłącz usypianie, klapa laptopa otwarta
   (uśpiony komputer zatrzymał nam wszystkich autorów na 24 minuty).
1. **Rozbiórka** wg `references/rozbiorka.md`: nagrania, kod, klipy, `animacje.json`, `site.json` z mapą,
   propozycje komponentów w dwóch partiach.
2. **Punkt kontrolny.** Pokaż użytkownikowi spis animacji (numer, nazwa, czy będzie komponent) i wskaż znak
   rozpoznawczy strony. Zapytaj, czy czegoś brakuje. Pomiń pytanie tylko wtedy, gdy użytkownik z góry poprosił
   o całość bez przerw.
3. **Komponenty** wg `references/komponenty.md`. Znak rozpoznawczy powstaje pierwszy.
4. **Porównanie z oryginałem**, obowiązkowe:
   `node SKILL/scripts/porownaj.mjs <biblioteka> <strona> ROBOCZY --browser <nazwa>` (z `--ruch`, gdy pokazy czekają na gest).
   Obejrzyj każdą planszę sam, także gdy komponenty budowali subagenci: autor widzi, co chciał zrobić, a nie co wyszło.
   Każdemu komponentowi dajesz własną ocenę od 1 do 10 za wygląd i mechanizm. Poniżej 8,5 wraca do poprawki z opisem
   konkretnej różnicy. Plansza jest mała, więc komponenty wyróżnione i wszystkie na WebGL obejrzyj też w pełnym oknie:
   to samo polecenie z `--pelne`. Sprawdź, czy w pokazach nie ma logo, nadruków ani nazw podobnych do oryginału. Po dwóch poprawkach bez skutku zostaje z oceną, a Ty mówisz o tym użytkownikowi.
   Na koniec `node SKILL/scripts/proba.mjs <biblioteka> <strona> ROBOCZY --browser <nazwa>` (mały pokaz, ramka raportu, telefon,
   telefon z suwakiem na końcu, ograniczony ruch, brak WebGL, stan po kilku sekundach) i `python3 SKILL/scripts/sprawdz.py <biblioteka> <strona>`: błędy poprawiasz, uwagi oceniasz.
5. **Raport**: `python3 SKILL/scripts/zbuduj-raport.py <biblioteka> <strona>`.
6. **Obejrzyj raport** na zrzutach: górę, mapę oryginału (czy numery stoją na elementach), wszystkie duże
   przykłady i karty ze spisu po kliknięciu „Zobacz na żywo” (pokaz w ramce potrafi wyglądać inaczej niż w oknie). Otwórz użytkownikowi `<strona>/raport.html` w przeglądarce.

### Praca z sesjami pomocniczymi

Przy **pełnej rozbiórce**, jeśli masz narzędzie do uruchamiania subagentów, zleć im etapy 1 i 3, bo nagrania
i kod oryginału zapchałyby główną rozmowę: jeden subagent na etap 1, dwa równolegle na etap 3 (partia A: interfejs
w HTML/CSS/JS, partia B: canvas i WebGL), na najmocniejszym dostępnym modelu. Każdy dostaje ścieżkę do swojego
pliku z `references/`, folder strony, folder roboczy, unikalną nazwę przeglądarki i listę slugów. Ich pracy nie
powtarzasz. Po etapie 1 sprawdź tylko, że każdy proponowany slug trafił do którejś partii: slug bez partii to
komponent, którego nikt nie zbuduje, a bywa nim właśnie najważniejsza animacja.

Przy stronie z wieloma scenami 3D partię B dziel na dwóch subagentów (razem trzech w etapie 3): jeden autor
jedenastu scen WebGL wyznaczał u nas czas całej rozbiórki. Partię A powyżej ok. 10 komponentów też dziel na dwie osoby:
jednemu autorowi czternastu zabrakło kontekstu w środku poprawek. Zanim przejmiesz jego pliki, sprawdź, czy na pewno stoi.
Gdy strona nie ma płócien, partia B to sceny z przewijania i bryły w CSS, a gdy i tych brak, dzielisz partię A na dwie.

**Wspólne rzeczy powstają raz, przed podziałem.** Gdy pokazy kilku partii dzielą scenę (niebo, woda, meble) albo bohatera,
zrób je sam przed startem autorów i połóż w `ROBOCZY/wspolne/` razem z krótką notatką: paleta, kreska, bohater, znak marki, pas z suwakiem (patrz „Zasady dla demo” w `komponenty.md`)
osobny tytuł dla każdego pokazu i lista haseł, liczb oraz układów oryginału, których nie wolno powtórzyć ani przetłumaczyć. Bohatera ze zdjęć albo modelu 3D
najlepiej wyrenderować raz (np. Blenderem, jeśli jest) i wbudować w pokazy jako data URI, do ok. 700 KB na pokaz. Bez tego dwóch
autorów maluje to samo niebo i wychodzi różnie. Gotowy znak, bohatera i każdy obraz
z napisem obejrzyj na całym ekranie przed startem autorów: ich wada wraca później w kilkunastu pokazach. Strona rysunkowa albo malarska ma pokazy w swoim charakterze, nie w „papierze
i tuszu”: przed startem autorów zrób wspólny zestaw rysunków, jeden plik SVG na rysunek.
Obrazy, które przejdą przez efekt (kreski, raster, próg), oceniaj po efekcie, nie na renderze: osobne przedmioty mają różną jasność
i stoją obok siebie, a do odwróconego kontrastu robisz osobny, ciemny wariant.

Poniższy zakaz wpisz dosłownie w pierwszych linijkach zlecenia. Zapisany tylko w osobnym pliku z granicami nie zadziałał. Pytanie o zgodę nie zawsze wygasa samo,
a zawieszony subagent nie czyta wiadomości: zatrzymaj go i wznów z opisem, od którego pliku wraca i że ma zrobić to samo krótkimi poleceniami.

W instrukcji dla każdego subagenta zapisz: niczego nie kasuj w trakcie pracy. Polecenie z `rm`, zwłaszcza razem z długim
blokiem `<<`, wywołuje pytanie o zgodę i zatrzymuje całą sesję w tle. Pliki robocze nadpisujesz (`ffmpeg -y`), a skrypty
zapisujesz narzędziem do zapisu plików i uruchamiasz osobnym krótkim poleceniem. Bez zmiennych i skrótów powłoki w poleceniach
(`$SK`, `${(f)L}`), bez pętli i bez `cd` na początku (`cd folder; grep …`), z pełnymi ścieżkami: to samo pytanie wywołuje polecenie,
którego zabezpieczenie nie umie odczytać. Wiadomość do pracującego subagenta dochodzi dopiero po jego turze, więc wszystkie zakazy są w pierwszym zleceniu.
Zakaz obowiązuje też Ciebie: pytanie w głównej sesji zatrzymuje całą robotę.

W tym samym zleceniu zapisz: pełny raport idzie do `ROBOCZY/<partia>/RAPORT.md`, a w odpowiedzi tylko ścieżka i oceny (długie odpowiedzi
dochodzą ucięte), najwyżej jeden Blender na całym komputerze i jedna przeglądarka na autora. Wspólne pliki (style, sceny, przedmioty)
obejrzyj sam na stronie próbnej w kilku chwilach ruchu, w poziomie i w pionie, zanim dostaną je autorzy: błąd wraca potem w każdym pokazie.

Etap 4 zostaje w głównej rozmowie: to Ty oglądasz plansze i odsyłasz komponenty do poprawki (temu samemu
subagentowi, bo zna już oryginał).

**Szybką rozbiórkę** robisz sam, etap po etapie. Tak samo pełną, gdy nie masz subagentów; wtedy tym bardziej
zacznij od szybkiej.

### Kilka stron naraz

- Każda strona ma własny folder, własny `ROBOCZY` i własne nazwy przeglądarek (`lusion-a`, `lusion-b`). Dwie sesje
  nigdy nie dzielą nazwy przeglądarki.
- Nagrań pilnuje kolejka w `nagraj.mjs` i `rozpoznanie.mjs`: naraz najwyżej dwa na całym komputerze, reszta czeka sama.
  Komponenty możesz budować równolegle z nagraniami następnej strony. Najwyżej trzy strony w robocie naraz.
- `index.html` biblioteki powstaje od nowa przy każdej przebudowie raportu, więc raporty składasz po kolei, nie równolegle.
- Strona, która nie wychodzi po dwóch próbach (captcha, pusty ekran, ciągle poszarpane nagrania), wypada z listy.
  Użytkownik dostaje jej nazwę i powód.
- Długa robota: laptop na zasilaczu (rozbiórka dwóch stron zjada ok. 60% baterii w półtorej godziny), komputer nie może zasnąć
  (macOS: `caffeinate -i`, Windows: ustawienia zasilania). Przy przerwie zapisz `ROBOCZY/STAN.md`: co gotowe, co czeka, następny krok.
- Świat pokazów (temat, przedmiot, tła) zaczynasz, gdy są klatki, nie gdy jest spis: rendery liczą się wtedy równolegle z opisem. Zamów od razu
  komplet: ujęcie puste i pełne, maskę, wycinek, trzy zdjęcia i rzut równoległy.
- Rendery w Blenderze puszczasz po jednym na całym komputerze: trzy naraz zbiły wolną pamięć do 9%.

### Gdzie uruchomić sesję

Pełną rozbiórkę prowadź w sesji otwartej w folderze, w którym leży biblioteka, a nie w dużym projekcie z długim
`CLAUDE.md`, regułami i dziesiątkami skilli. Każdy subagent wczytuje je na starcie, choć do rozbiórki nie są potrzebne:
u nas był to start od ok. 90 tys. tokenów zamiast 26 tys., czyli ok. 20% większe zużycie całej rozbiórki. Jeśli
użytkownik prosi o pełną rozbiórkę w takim projekcie, powiedz mu o tym przed startem.

### Co mówisz na koniec

Ścieżkę do raportu, liczby (animacji, komponentów, które zostały samym opisem i dlaczego), własną ocenę
zgodności z oryginałem dla znaku rozpoznawczego, to, czego nie sprawdziłeś, oraz jak zabrać kod do projektu
(sekcja niżej). Zrzuty pokazują pojedyncze chwile, więc płynność ruchu ocenia użytkownik: poproś go o to wprost.

## Co dalej z kodem

Skill kończy pracę na raporcie. Animację do projektu zabiera się tak:

1. Otwórz `<strona>/raport.html`, przy wybranej animacji kliknij **„Kopiuj do projektu”**. Kilka naraz:
   „Do zestawu” przy każdej, potem „Kopiuj zestaw dla AI” na pasku u dołu.
2. Wklej skopiowany tekst w sesji asystenta otwartej w swoim projekcie, z prośbą w rodzaju:
   „Wprowadź do mojego projektu animacje z katalogu poniżej. Dopasuj kolory i kroje do mojego designu.”
3. Zamiast wklejania można podać tamtej sesji ścieżkę do `<strona>/dla-ai.md` i numery animacji.

Paczka zawiera wszystko, czego potrzebuje sesja kodująca: opis, parametry z oryginału, sposób użycia, pełny kod
komponentu i listę pułapek przy wdrożeniu (przypinanie sekcji, postój gotowego stanu, limity WebGL, wąski ekran).

Gdy użytkownik prosi ten skill o wstawienie animacji do projektu albo o przerobienie strony „w stylu” innej,
powiedz mu to wprost i podaj trzy kroki powyżej razem ze ścieżką do raportu i numerami pasujących animacji
(filtr „Gdzie chcesz jej użyć?” i pole „Gdzie pasuje” pomagają je dobrać). Przy prośbie „w stylu strony” wskaż
znak rozpoznawczy strony (animacja z `wyrozniony: 1`): bez niego wynik wyjdzie jak inny projekt z podobnymi
ozdobnikami. Jeśli znak rozpoznawczy nie ma jeszcze komponentu, zaproponuj dobudowanie go w tym skillu.

## Tryb `raport`: przebudowa

Po każdej zmianie komponentu, `animacje.json` albo `site.json`:

```bash
python3 SKILL/scripts/sprawdz.py <biblioteka> [strona]
python3 SKILL/scripts/zbuduj-raport.py <biblioteka> [strona ...]
```

Skrypt składa `raport.html` i `dla-ai.md` każdej wskazanej strony oraz `index.html` całej biblioteki.
Raportów i katalogów nie edytujesz ręcznie, bo następna przebudowa je nadpisze. Szablon raportu to
`SKILL/assets/szablon.html`, a słownik miejsc użycia (`pasuje`) jest w nim zapisany jako `FIT_ORDER`.

## Co jest w raporcie

- **Mapa oryginału**: klatki kolejnych etapów wizyty z numerami animacji. Najazd na numer odtwarza w klatce
  nagranie tej animacji, kliknięcie przewija do jej karty.
- **Przykłady na żywo**: duże okna z działającymi komponentami, z przełącznikiem „Nasza wersja / Oryginał”.
- **Filtr „Gdzie chcesz jej użyć?”**: hero, menu, przyciski, napisy, karty, przewijanie i pozostałe grupy.
- **Spis pozostałych animacji**, technologie strony i sekcja dla asystenta AI.
- Przy każdej animacji przycisk „Kopiuj do projektu” (paczka dla asystenta: opis, parametry, użycie, kod)
  i „Do zestawu” (kilka animacji naraz).
- Pole `w_akcji` w `site.json` dodaje przycisk prowadzący do strony zbudowanej z tych komponentów.

## Pliki skilla

- `scripts/init.sh`, `scripts/init.ps1`: sprawdzenie i instalacja narzędzi (macOS i Linux, Windows).
- `scripts/rozpoznanie.mjs`: jedno uruchomienie na start (wejście, biblioteki, skrypty, style, płótna, shadery, klatki).
- `scripts/nagraj.mjs`: nagranie scenariusza z kolejką, zamianą na mp4 i oceną płynności.
- `scripts/porownaj.mjs`: plansze „oryginał nad naszym pokazem” dla każdego komponentu, z `--pelne` sam pokaz w oknie 1440×900,
  z `--osiem` osiem równych pozycji suwaka w pełnym oknie.
- `scripts/proba.mjs`: próba końcowa pokazów (mały, ramka raportu, telefon, telefon z suwakiem na końcu, ograniczony ruch, brak WebGL, stan po kilku sekundach), po jednym arkuszu na próbę. Sam zamyka swoje przeglądarki.
- `scripts/hook.js`: przechwytywanie shaderów (WebGL i WebGPU), uniformów, macierzy i płócien oraz funkcje wejścia na stronę.
- `scripts/wspolne.mjs`: kolejka nagrań, ffmpeg i uruchamianie przeglądarki dla powyższych.
- `scripts/scenariusz-wzor.js`: wzór scenariusza nagrywającego (wejście, mysz, przewijanie, animacje CSS).
- `scripts/przeglad-demo.js`: zrzut każdego pokazu i lista błędów konsoli.
- `scripts/sprawdz.py`: kontrola danych strony i komponentów przed złożeniem raportu.
- `scripts/zbuduj-raport.py`: raporty, katalogi dla AI i spis biblioteki.
- `assets/szablon.html`: szablon raportu. `assets/ciecz-na-tekscie.js` i `.demo.html`: wzorzec komponentu i pokazu
  (ten sam efekt animuje tytuł raportu).
- `assets/przyklad-site.json`, `assets/przyklad-animacje.json`: wzory danych.
