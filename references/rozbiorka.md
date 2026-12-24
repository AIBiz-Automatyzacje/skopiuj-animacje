# Rozbiórka animacji jednej strony (nagrania, kod, spis)

Wchodzisz na stronę jak człowiek, nagrywasz jej animacje, przechwytujesz kod, który je rysuje, i oddajesz
spis animacji gotowy do raportu. Na tym etapie komponentów nie budujesz, tylko je proponujesz.

Spis treści: co oddajesz · narzędzia i pułapki · przebieg · wejścia wymagające gestu · format `animacje.json` · format `site.json` ·
znak rozpoznawczy · propozycje komponentów.

Oznaczenia: `SKILL` to folder tego skilla, `ROOT` to folder strony w bibliotece (`<biblioteka>/<strona>/`),
`ROBOCZY` to folder na surowe nagrania poza biblioteką (`~/.dev-browser/v1/tmp/animacje-<strona>/`).

## Co oddajesz (w ROOT)

1. `klipy/NN-slug.mp4`: jedno krótkie nagranie na animację (3 do 10 s, 720 px szerokości). Razem ok. 6 MB.
2. `zrodla/`: to, co udało się wyciągnąć z kodu.
   - Strona WebGL: `shadery.glsl.txt` (nagłówki `// ################ PROGRAM N: rola ################`
     i `// ----- shader i (fragment|vertex) -----`) oraz `parametry.json` (biblioteki, programy z wartościami uniformów).
   - Strona WebGPU (rozpoznanie pokazuje „WebGPU: N modułów”): `shadery.wgsl.txt` z nagłówkami `MODUŁ N: rola`.
   - Strona na HTML/CSS: `animacje-css.json` (przejścia i animacje z czasem i krzywą) i `css-wyciag.css` (istotne reguły, `@keyframes`).
3. `animacje.json`: spis animacji.
4. `site.json`: nazwa, adres, opis, technologie, mapa oryginału.
5. `mapa/kN.jpg`: klatki do mapy oryginału.
6. `ROBOCZY/PROPOZYCJE.md`: propozycje komponentów z mechanizmami (dla etapu budowy).

Poza ROOT i ROBOCZY niczego nie zmieniasz.

## Narzędzia i pułapki

- Przeglądarka: zawsze przez `node SKILL/scripts/przegladarka.mjs run /pelna/sciezka/skrypt.js --browser NAZWA --timeout 150`
  (w tle, bez okna). Własna nazwa `--browser` dla każdej rozbiórki, żeby nie kolidować z innymi sesjami.
  Na macOS i Linuksie uruchamia to CLI `dev-browser`, na Windowsie wbudowany silnik na `puppeteer-core`. W obu
  skrypt to ciało funkcji async z prawdziwymi obiektami Puppeteera: brak `require`/`import`/`process`/`fs`,
  wynik przez `console.log(JSON.stringify(…))`. Nie ma `page.waitForTimeout`, czekasz przez `sleep(ms)`.
  Nazwana strona (`browser.getPage("x")`) żyje między uruchomieniami, więc scenariusz dzielisz na etapy.
  Używaj tylko standardowych metod Puppeteera (`goto`, `evaluate`, `screenshot`, `screencast`, `mouse`,
  `createCDPSession`); dodatki dev-browsera (`page.shot()`, `page.snapshot()`) na Windowsie nie zadziałają.
- Skrypty zapisuj do plików i uruchamiaj przez `run`. Wklejanie długiego JS w wierszu poleceń psuje cudzysłowy.
- Windows: w skryptach i w ścieżkach dla ffmpeg pisz ukośniki w prawo (`C:/Users/…/a1.webm`), adresy plików
  mają postać `file:///C:/…`. Komendy z tego dokumentu działają bez zmian w Git Bash.
- Wzór scenariusza: `SKILL/scripts/scenariusz-wzor.js`. Wspólny początek `SKILL/scripts/hook.js` dokleja `nagraj.mjs`.
  Gdy uruchamiasz skrypt sam przez `przegladarka.mjs`, doklej go ręcznie (`cat hook.js scenariusz.js > run.js`; bez niego
  skrypt pada na `sleep is not defined`). `await page.evaluateOnNewDocument(HOOK)` przed `page.goto` przechwytuje
  shadery, uniformy, macierze i liczbę rysowań na program. Wynik czytasz z `window.__cap`: `shaders`, `programs`,
  `uniforms` (`last`, `min`, `max`; dla macierzy 4×4 zakres dotyczy przesunięcia), `kamera` (macierz widoku w czasie razem
  z `scrollY`: trasa kamery), `plotna` (też te w zamkniętym shadow DOM, których `querySelectorAll` nie widzi), `workery`, `tex`.
- Animacje CSS: sesja CDP z `Animation.enable` i nasłuch `Animation.animationStarted` (nazwa, typ, czas, krzywa,
  opóźnienie, `backendNodeId` → `DOM.describeNode`). Jeśli przy najazdach nie ma zdarzeń CSS, ruch robi skrypt
  (np. GSAP): zapisz to wprost.
- Nagrywanie: zawsze `node SKILL/scripts/nagraj.mjs scenariusz.js wynik.mp4 --browser NAZWA`, nigdy `page.screencast` na własną
  rękę. Skrypt czeka w kolejce wspólnej dla wszystkich sesji na komputerze (naraz najwyżej dwa nagrania, przy większej
  liczbie film wychodzi poszarpany), zamienia webm (ok. 700 MB na minutę) na mp4 i ocenia płynność. W scenariuszu:
  `nagranie.start(page)`, `nagranie.przewijaj(page, { dy, kroki, ms })`, `nagranie.mysz(page, punkty, ms)`, `nagranie.stop()`.
  Jedno nagranie na scenariusz, do 60 s. Znaczniki czasu: `mark("nazwa")`, wracają w polu `marks`; sekunda filmu to
  `t` znacznika minus `t` znacznika `nagranie-start`.
- Wynik `"plynne": false` (kod wyjścia 3) oznacza, że z tego filmu nie robisz klipu: przeczytaj `powody` i nagraj jeszcze
  raz, najwyżej dwa razy. Jeśli strona sama z siebie rysuje mniej niż 20 klatek na sekundę, zapisz to w `PROPOZYCJE.md`.
- Pole `uwagi` w wyniku czytaj także przy `"plynne": true`: mało różnych klatek przy ciągłym ruchu to poszarpany film, a film dłuższy
  od scenariusza ma rozciągnięty czas. Ciężką scenę nagraj w zwolnieniu (CDP `Animation.setPlaybackRate` 0.25, `video.playbackRate` 0.25,
  przewijanie cztery razy wolniej) i przyspiesz klip przez `setpts=PTS/4`.
  Gdy ruch liczy skrypt, zwolnij cały zegar strony: przed startem podmień `performance.now`, `Date.now`, `requestAnimationFrame` i `setTimeout`
  na wersje z mnożnikiem. Przy tempie 0 wstrzymaj też wywołania rAF, bo skrypty dzielą przez czas klatki. Rytm dla `nagraj.mjs` licz prawdziwym zegarem.
- `evaluateOnNewDocument` zostaje w nazwanej karcie na stałe i stara wersja skryptu rusza pierwsza: po każdej poprawce daj nową nazwę karty.
- Strona na webpacku albo Next.js: `self.webpackChunk_N_E.push([["szpieg"],{},(r)=>{window.__r=r}])` daje dostęp do jej modułów (GSAP, ScrollTrigger,
  trasa kamery, wymiary modeli). W `goto` nie ma `waitUntil: "commit"`: rzuca błąd, a z `.catch` film nagrywa pustą stronę.
- Stan pośredni najdokładniej oglądasz na zatrzymanej animacji: CSS przez `document.getAnimations()`, `pause()` i `currentTime`, GSAP przez
  `globalTimeline.timeScale(0.1)`. Gdy GSAP nie wisi w `window`, `import()` adresu modułu z `performance.getEntriesByType("resource")`
  zwraca tę samą instancję, także ScrollTrigger z `getAll()`.
- Przed pomiarem na stronie `page.bringToFront()`: karta w tle nie liczy scen z przewijania. Po zmianie rozmiaru okna odśwież stronę.
- Lenis 0.2 przesuwa stronę o tyle samo przy każdym zdarzeniu kółka, bez względu na `deltaY`: tempo ustawiasz liczbą kroków i odstępem. Obiekt Lenisa bywa pod
  własną nazwą (`window.SScroll`), wtedy najwygodniejsze jest `SScroll.scrollTo(y, { immediate: true })`. Strona z ciężkim filmem wraca na górę po późnym `load`:
  przed skokiem poczekaj na `document.readyState === "complete"`.
- Mały element nagłówka nagraj w oknie 2880 × 1800 i wytnij kadr. Widżet z ukrytymi stanami: podmień linijkę skryptu w locie (CDP `Fetch`), zamiast wysyłać
  zapytania do cudzego asystenta. Średnicę obracanego koła bierz z `offsetWidth` razy skala, bo `getBoundingClientRect` zawyża ją do 41%.
- GSAP: `power1` to kwadrat, `power2` sześcian. `elastic.out(a, p)` z `a` poniżej 1 dzieli okres przez `a`.
- Mapa źródeł bywa starsza od żywego skryptu: wartości z niej porównaj z plikiem, który strona naprawdę ładuje.
- Pierwsze nagranie może być płynne, a sceny puste: strona daje filmom kilka sekund na wczytanie (`setTimeout(…, 5000)`). Objaw to setki błędów GL w konsoli.
  Pomaga wydłużenie tego czasu w `evaluateOnNewDocument`. Ukryte slajdy z `loading="lazy"` ustaw na `eager` przed nagraniem.
- GSAP po cichu ignoruje krzywą podaną jako tekst `cubic-bezier(…)` i używa `power1.out`: wierz klatkom, nie zapisowi. Przy symulacji na teksturach zapisz rozmiar
  KAŻDEGO bufora i filtr, bo od nich zależy grubość fałd. Wypis powyżej 50 000 znaków leży w całości w `~/.dev-browser/v1/tmp/out-….txt`.
- Lenis mnoży kółko (u nas 1,6 raza), a dociąganie do kart przesuwa stronę po zatrzymaniu: przed długim filmem zmierz, ile pikseli daje jeden krok.
- Film ma zawsze rozmiar okna, `deviceScaleFactor: 2` go nie wyostrzy, a zrzut w trakcie nagrania psuje kilka klatek. Mały element
  nagrywasz ze stylem `zoom` wstrzykniętym na czas filmu.
- Element z nagłówka, który ma `backdrop-filter`, ucieka z kadru mimo `position: fixed` (położenie liczy się od nagłówka). Na czas filmu
  przenieś go do `body`.
- Długą stronę z rozdziałami nagrywaj odcinkami do 40 s. Poszukaj w kodzie `sessionStorage`: bywa tam zapamiętany rozdział, a klucz ustawiony
  w `evaluateOnNewDocument` otwiera stronę od razu w tym miejscu. Efekt „przytrzymaj” znajdziesz po słowach hold, pointerdown, holdDuration.
- Zanim wpiszesz do spisu efekt znaleziony w kodzie, sprawdź na klatce, że go widać: bywa wyłączony przez `display:none` w stylach.
- Rzadkie animacje (raz na minutę) poszukaj w obiektach `window.__…` w kodzie strony: bywa tam gotowa funkcja, która je odpala.
- Czekanie w kolejce liczy się do limitu czasu Twojego narzędzia do poleceń: ustaw 10 minut albo uruchamiaj w tle.
- Okno 1440×900 (`page.setViewport`). WebGL działa w trybie headless.
- Zrzuty: `page.screenshot({ path })` zawsze całego okna (opcja `clip` liczy współrzędne od góry dokumentu
  i daje błędne kadry). Zrzut oglądasz narzędziem do czytania obrazów.
- Plansza klatek: `ffmpeg -v error -y -i x.mp4 -vf "fps=1,scale=360:-1,tile=6x4" -frames:v 1 -q:v 5 plansza.jpg`.
  Zbliżenie: dodaj `crop=szer:wys:x:y` przed `scale`. Nie zakładaj filtra `drawtext`, wiele kompilacji ffmpeg go nie ma.
  Liczbę wierszy dobierz do długości filmu, żeby połowa planszy nie była czarna.
- Klip do raportu:
  `ffmpeg -v error -y -ss START -t CZAS -i x.mp4 -vf "hqdn3d=3:3:6:6,scale=720:-2" -r 30 -c:v libx264 -crf 29 -preset slow -pix_fmt yuv420p -movflags +faststart -an ROOT/klipy/NN-slug.mp4`
  Cienkie linie 1 px (rysunek techniczny) giną przy tym filtrze: daj `hqdn3d=1.5:1.5:4:4` i `-crf 24`.
  Szybko jadące zdjęcia ten filtr smuży (zostaje ślad poprzedniej klatki): wtedy bez `hqdn3d` i `-crf 23`.
  Długi odcinek przewijania przyspiesz, żeby zmieścił się w 10 s: `setpts=PTS/1.8` na początku `-vf`.
  Kadr zostaw w proporcjach 16:10, takich jak pokaz, inaczej na planszy porównania są czarne pasy.
  Dla małego elementu (przycisk, link) kadruj: `-vf "crop=500:312:x:y,hqdn3d=3:3:6:6,scale='min(720,iw)':-2"`.
- `saveFile(nazwa, dane)` w skrypcie zapisuje do wspólnego `~/.dev-browser/v1/tmp/`, nie do ROBOCZY, i nie
  przyjmuje ścieżek. Nadawaj plikom nazwy z przedrostkiem strony (`locomotive-cap.json`) i przenieś je potem
  do ROBOCZY, inaczej równoległe rozbiórki nadpiszą sobie wyniki.
- Plansza wejścia i loader bywają pokazywane tylko przy pierwszej wizycie. Żeby nagrać je ponownie, wyczyść
  dane strony: `await cdp.send("Storage.clearDataForOrigin", { origin: "https://…", storageTypes: "all" });`.
- Na koniec `node SKILL/scripts/przegladarka.mjs stop NAZWA`.

## Przebieg

1. **Rozpoznanie.** Jedno polecenie zamiast ręcznego składania:
   `node SKILL/scripts/rozpoznanie.mjs https://… ROBOCZY --browser NAZWA`. Przeczytaj `ROBOCZY/rozpoznanie/ROZPOZNANIE.md`
   i obejrzyj `plansza.jpg`. Masz tam: ekran wejścia, baner i bramkę, sposób przewijania, biblioteki, pobrane skrypty
   i style, mapy źródeł (bywają puste), płótna, programy WebGL, animacje CSS, elementy klikalne, przypięte i podstrony.
   Dopiero z tego układaj scenariusze nagrań. Plików `shadery.glsl.txt` i dużych skryptów nie czytaj w całości, przeszukuj je.
   Podstrony oznaczone „obejrzyj też” przejedź osobnym rozpoznaniem (na ente.com/rewind dały cztery z 22 animacji). Program WebGL, który rysuje
   najczęściej, bywa w całości zasłonięty: potwierdź na klatce, że jego efekt widać.
   Jeśli klatki pokazują, że strona dalej stoi na ekranie wejścia, patrz „Wejścia wymagające gestu”.
   Obejrzyj stronę także w oknie 390 × 844, gdy rozpoznanie wypisuje progi wąskiego okna: menu na telefon bywa osobną, efektowną
   animacją. Nagrywasz ją w oknie tuż poniżej progu, w proporcjach 16:10 (np. 760 × 475).
   Bez progów w stylach strona może mieć osobny kod na telefon, wybierany po nagłówku przeglądarki (obys.agency). Wejdź wtedy z nagłówkiem
   telefonu (`page.setUserAgent`, `isMobile: true, hasTouch: true`) i porównaj adresy skryptów. Nagranie zacznij po `goto`, potem
   `page.reload()`: film zaczęty na pustej karcie ma zły kadr.
   Podstrony otwieraj pojedynczo i sprawdzaj status po każdej. 403 albo kontrola „jesteś człowiekiem” (`rozpoznanie.mjs` staje wtedy
   z kodem 4) kończy wejścia na tę stronę: zgłaszasz to i czekasz na decyzję. Adres podstrony, który wpisany wprost daje 404, sprawdź jeszcze przez kliknięcie w menu (dontboardme.com). Podstron ukrytych przed
   menu szukaj w skryptach, w obiekcie z trasami: na matvoyce.tv był tam /playground z trzema animacjami. Każda podstrona dostaje własny folder
   roboczy, bo rozpoznanie zapisuje zawsze do `<folder>/rozpoznanie/` i nadpisałoby stronę główną.
   Przejrzyj też adresy z mapy strony wypisane w rozpoznaniu i otwórz jeden nieistniejący adres: strona błędu miewa własną animację 3D albo całą grę
   (m0r1m1ch1.com, 6g-studio.com), a jej skrypt dociąga się dopiero tam.
   Ruch odpalany własnym zdarzeniem (atrybuty `data-*-on`, `dispatchEvent` w kodzie) wywołasz przez `document.dispatchEvent(new Event("…"))`,
   bez wysyłania formularza.
   Napis „sound on” w nagłówku to przełącznik, nie bramka: pierwsze kliknięcie tylko włącza dźwięk, więc kliknij raz w puste miejsce przed nagraniem.
   Plik Lottie (`.json` w zasobach albo wskazany w kodzie) ma warstwy i klucze dokładniejsze niż klatki. Pole `sr` warstwy to tempo (przy 0,75 mnożysz czasy kluczy),
   a obrót warstwy nadrzędnej (`ks.r`) dokłada się do dziecka. Animowany GIF rozłóż na klatki (`tile`).
   Plik `*.theatre-project-state*.json` w zasobach (Theatre.js) zawiera wszystkie klucze kamery i krzywe, dokładniej niż nagranie.
2. **Nagrania.** Wejście strony nagraj przy pierwszym załadowaniu, bo odświeżenie bywa odrzucane (follow.art). Przy efekcie zależnym od
   kursora zapisz dwie klatki, z kursorem po lewej i po prawej: kierunek przepisany z samego wzoru wyszedł nam odwrotny. Pokryj: ładowanie i wejście, ruch myszy wolny i szybki, najazd na każdy rodzaj elementu, menu,
   przewijanie wolne i szybkie (`page.mouse.wheel({ deltaY: 60 })` co 25 ms), przeciąganie, przejścia między
   podstronami przez kliknięcie w nawigację, 2 do 4 podstron, prawy przycisk myszy na logo (bywa tam własne menu).
   Zachowujesz się jak gość: nie logujesz się, nie wysyłasz formularzy, nie podajesz żadnych danych,
   nie obchodzisz zabezpieczeń ani płatnych treści.
3. **Oglądanie.** Z plansz klatek wypisz odrębne animacje. Rób zbliżenia, żeby zrozumieć, co się dzieje.
   Każde stwierdzenie w spisie ma wynikać z klatek albo z kodu. Czego nie widać albo nie jesteś pewien,
   nie wpisujesz jako faktu. Kierunek i głębię (co jest bliżej, w którą stronę wygina się łuk) mierzysz w pikselach na klatce.
4. **Kod.** Zrzuć `window.__cap` ze wszystkich podstron, przypisz programom role (po nazwach uniformów i po tym,
   gdzie rysują), wypisz wartości parametrów i to, w którą stronę rośnie oś y (w WebGL zwykle w górę). Dla HTML/CSS: czasy, krzywe, reguły.
   Na stronie bez WebGL (albo z ruchem sterowanym skryptem) poszukaj logiki animacji w skryptach i stylach
   pobranych przez rozpoznanie (`ROBOCZY/rozpoznanie/skrypty/`, `style/`; skrypty wpisane w HTML są w `skrypty/_w-dokumencie.js`).
   Gdy strona ma ScrollTrigger, `ScrollTrigger.getAll()` po przejechaniu strony daje początek i koniec każdej sceny w px. Zminifikowany plik potnij na linie po `;` i `class `: często daje to dokładniejsze liczby niż nagranie. Sprawdź koniec pliku:
   wpis `sourceMappingURL` oznacza, że strona udostępnia mapę źródeł z czytelnymi plikami. Z kodu strony
   bierzesz wartości i zrozumienie mechanizmu (czasy, krzywe, kolejność kroków). Wartości z kodu potwierdź na klatkach, bo
   biblioteka potrafi zmienić efekt (GSAP zaokrąglał rysowanie ścieżki i skakała). W anime.js lista kroków bez własnych czasów
   dzieli `duration` po równo: 750 ms i dwa kroki to 375 ms na krok. GSAP bez podanych wartości to `power1.out` i 0,5 s,
   a `power1` do `power4` to kolejno potęga druga, trzecia, czwarta i piąta. Samego kodu nie przepisujesz,
   komponent powstaje od zera.
5. **Klipy.** Jeden na animację, numer w nazwie zgodny ze spisem.
6. **Spis, opis strony, mapa.** Zapisz `animacje.json` i `site.json`, wytnij klatki mapy.
7. **Kontrola.** `python3 SKILL/scripts/sprawdz.py <biblioteka> <strona> --etap 1` i popraw wszystkie błędy (przełącznik pomija
   pliki komponentów, których jeszcze nie ma).

## Wejścia wymagające gestu

Niektóre strony wpuszczają dopiero po geście: kliknięciu, narysowaniu koła, przytrzymaniu, kilku trafieniach w obiekt.
Najpierw zobacz na klatkach, o co strona prosi, potem zapisz gest w małym pliku i powtórz rozpoznanie:

```bash
echo 'await kolo(page, { x: 720, y: 450, r: 250 });' > ROBOCZY/wejscie.js
node SKILL/scripts/rozpoznanie.mjs https://… ROBOCZY --browser NAZWA --wejscie ROBOCZY/wejscie.js
```

Gotowe funkcje z `hook.js`: `baner(page)`, `bramka(page)` („Enter”, „Start”, „bez dźwięku”), `klik(page, "^wzór tekstu$")`,
`kolo(page, { x, y, r, razy })`. Resztę piszesz zwykłym `page.mouse`. Te same linie wstawiasz potem do scenariuszy nagrań.
Długi loader: `--czekaj 20`. Strona, która w tle pokazuje pusty ekran, bywa w porządku w widocznym oknie (`--okno`).
Strona na Next.js z App Router ma wartości animacji wprost w dokumencie, w `self.__next_f.push([1,"…"])`: sklej te teksty i wypisz pola
`from`, `transition`, `threshold`, `speed`.

Captcha, logowanie i płatna treść to nie jest wejście wymagające gestu: tam kończysz i zgłaszasz to prowadzącemu.

## Format `animacje.json`

Tablica obiektów, przy pełnej rozbiórce 12 do 22, przy szybkiej do 6 (szybka rozbiórka oddaje te same pliki,
tylko dla mniejszej liczby animacji; `zrodla/` mogą wtedy zawierać sam wyciąg dotyczący wybranych animacji):

```json
{"nr": 4, "klip": "04-ciecz-na-tekscie", "nazwa": "Ciecz na tekście", "komponent": "ciecz-na-tekscie", "wyrozniony": 1,
 "pasuje": ["Hero", "Napisy"],
 "co": "Co znajduje się na animacji: 1 do 3 zdań o tym, co widzi człowiek.",
 "jak": "Jak to jest zrobione: 1 do 3 zdań o mechanizmie, prostym językiem.",
 "parametry": "Konkretne wartości odczytane z oryginału: czasy, krzywe, kolory, rozmiary, liczby."}
```

- Efektów jest więcej niż 22: łącz pokrewne w jeden komponent z opcjami, a resztę wypisz w `PROPOZYCJE.md` jako „poza limitem”.
- `nr` rosnąco od 1, `klip` bez rozszerzenia.
- `komponent`: proponowany slug (małe litery, myślniki, bez znaków diakrytycznych) dla animacji, którą da się
  odbudować jako samodzielny komponent bez cudzych zasobów (modeli 3D, zdjęć, krojów); inaczej `null`.
- `wyrozniony`: kolejne liczby od 1 (najwyżej 9) dla najbardziej efektownych komponentów, w kolejności pokazu.
  Numer 1 dostaje znak rozpoznawczy strony (patrz niżej). Reszta ma 0.
- `pasuje`: 1 albo 2 miejsca, w których taką animację stosuje się na własnej stronie. Tylko wartości ze słownika:
  „Wejście strony”, „Hero”, „Menu”, „Przyciski”, „Napisy”, „Karty i listy”, „Ilustracje i ikony”, „Przewijanie”,
  „Przejścia”, „Tło i kursor”. Raport robi z tego filtr „Gdzie chcesz jej użyć?”.
- Język: prosta polszczyzna dla osoby nietechnicznej, pełne zdania, poprawne znaki diakrytyczne.
  Zakresy piszesz „od 1 do 5,8”, liczby po polsku (przecinek dziesiętny). Bez półpauz i myślników jako
  przerywników, bez przesady i ocen. Nazwy techniczne tylko tam, gdzie są konieczne (nazwa biblioteki,
  parametr w polu `parametry`).

## Format `site.json`

Przykład: `SKILL/assets/przyklad-site.json`. Pola:

- `nazwa` (jak strona się nazywa), `url` (pełny adres z `https://`), `opis` (2 zdania: czyja to strona i co ją wyróżnia).
- `technologie_opis` (2 zdania: z czego strona jest zbudowana) i `technologie`: 4 do 6 pozycji
  `{"nazwa", "etykieta", "opis"}`, gdzie etykieta to krótki konkret („wersja 3.12”, „78 shaderów”, „bez GSAP”).
- `mapa`: kolejne etapy wizyty na stronie (5 do 12, tyle, ile ekranów naprawdę coś pokazuje), od wejścia do ostatniego ekranu. Pierwszy to prawdziwy ekran startowy z nagłówkiem i znakiem rozpoznawczym, nie moment z przewijania. Raport pokazuje je jako
  klatki z numerami animacji, a najazd na numer odtwarza w klatce klip tej animacji.

```json
"mapa": [{"nazwa": "Ekran startowy", "klatka": "mapa/k2.jpg",
          "punkty": [{"nr": 2, "x": 43, "y": 43}, {"nr": 5, "x": 83, "y": 14}]}]
```

- `klatka`: zrzut całego okna 720 × 450 (klatka z klipu albo z surowego nagrania), np.
  `ffmpeg -v error -y -ss 2 -i ROOT/klipy/02-wejscie.mp4 -frames:v 1 -vf scale=720:450 -q:v 3 ROOT/mapa/k2.jpg`.
- `punkty`: każda animacja ze spisu dokładnie raz, `x` i `y` w procentach szerokości i wysokości klatki,
  w miejscu, gdzie animację widać. Numery nie mogą na siebie nachodzić (odstęp co najmniej 8 punktów procentowych).
- Jeden krok to jeden pełny ekran. Kolaż 2 × 2 ma w raporcie ćwiartki po ok. 190 px i nic na nich nie widać: dołóż krok zamiast kolażu.
  Wyjątek: dwa ekrany telefonu obok siebie.
- Numer stoi obok liter nagłówka, przycisku i podpisu, nie na nich.
- Pozycje licz na samej klatce (720 × 450), nie na pomniejszonej planszy z wielu klatek: `x = lewa krawędź
  elementu / 720 × 100`. Najpewniej zmierzyć element w czasie nagrania (`getBoundingClientRect()` w oknie
  1440 × 900 daje te same procenty).
- Po złożeniu raportu obejrzyj sekcję „Mapa oryginału” na zrzucie i popraw numery, które stoją obok elementu.

## Znak rozpoznawczy strony

Każda dobra strona ma jedną albo dwie animacje, po których się ją poznaje (np. karty krążące wokół kolumny przy
przewijaniu, mozaika składana przewijaniem). Bez nich strona zbudowana z pozostałych komponentów wygląda jak inny
projekt, nawet gdy drobne efekty są wierne. Dlatego:

- wskaż znak rozpoznawczy wprost w `PROPOZYCJE.md` i daj mu `wyrozniony: 1`;
- zaproponuj dla niego komponent zawsze, gdy da się odtworzyć mechanizm na własnych zasobach. Cudzy model 3D
  zastępujesz bryłą generowaną kodem o pokrewnym charakterze, cudze zdjęcia i filmy treścią użytkownika;
- `komponent: null` zostaje tylko wtedy, gdy animacja jest samą treścią (film, rzeźbiona postać) i bez niej nie ma mechanizmu.

Bywa, że efekt nie jest rysowany przez stronę, tylko wmontowany w film albo sekwencję obrazów (w kodzie widać
samo `<video>`, a `__cap` i zdarzenia CSS są puste). Jeśli wygląd da się uzyskać kodem na treści użytkownika
(mozaika, ziarno, przesunięcia pasków), zaproponuj komponent i napisz w polu `jak` wprost, że oryginał to film,
a komponent odtwarza wygląd. Parametry odczytane z klatek oznacz jako przybliżone.

## Propozycje komponentów (`ROBOCZY/PROPOZYCJE.md`)

Dla każdej animacji z proponowanym komponentem: numer, slug, mechanizm w 3 do 6 liniach z konkretnymi wartościami,
klip do obejrzenia, miejsce w `zrodla/` do sprawdzenia (PROGRAM N albo reguła CSS), pomysł na pokaz.
Podziel je na dwie partie podobnej wielkości (A: elementy interfejsu w HTML/CSS/JS, B: efekty na canvasie albo
WebGL) i sprawdź, że każdy slug z `animacje.json` trafił do którejś partii. Slug bez partii oznacza komponent,
którego nikt nie zbuduje. Na końcu wypisz wprost, czego nie udało się nagrać albo odczytać.
