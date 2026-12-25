# Budowa komponentów animacji

Budujesz samodzielne komponenty, które odtwarzają MECHANIZM animacji zaobserwowanych na rozbieranej stronie.
Kod piszesz od zera. Nie kopiujesz kodu ani zasobów tamtej strony: shadery i CSS z folderu `zrodla/` służą
wyłącznie do zrozumienia mechanizmu i odczytania wartości (czasy, krzywe, kolory, parametry). Modele 3D, zdjęcia,
filmy, kroje, logotypy i teksty oryginału zostają u właściciela.

Oznaczenia: `SKILL` to folder tego skilla, `ROOT` to folder strony w bibliotece, `ROBOCZY` to folder roboczy
poza biblioteką.

## Skąd bierzesz wiedzę

- Wzorzec stylu kodu: `SKILL/assets/ciecz-na-tekscie.js` (przeczytaj w całości przed pisaniem) i pokaz obok,
  `SKILL/assets/ciecz-na-tekscie.demo.html`.
- `ROOT/klipy/NN-nazwa.mp4`: nagrania oryginału. Klatkę wyciągasz tak:
  `ffmpeg -v error -y -ss 1.5 -i ROOT/klipy/02-oczy.mp4 -frames:v 1 ROBOCZY/o.png` i oglądasz ją jako obraz.
  Planszę z wielu klatek robisz filtrem `fps=2,scale=360:-1,tile=4x3`.
- `ROOT/animacje.json`: opis każdej animacji (pola `co`, `jak`, `parametry`).
- `ROOT/zrodla/`: shadery pogrupowane nagłówkami `PROGRAM N`, wartości parametrów, wyciąg CSS.
- `ROBOCZY/PROPOZYCJE.md`: mechanizmy i pomysły na pokazy z etapu rozbiórki.

## Co oddajesz na każdy komponent

Dokładnie dwa pliki w `ROOT/komponenty/`: `<slug>.js` (komponent) i `<slug>.demo.html` (samodzielny pokaz).
Slug równy polu `komponent` w `animacje.json`. Niczego innego w bibliotece nie zmieniasz.

Kod komponentu trafia potem do raportu jako paczka „Kopiuj do projektu” i jest wklejany w zupełnie innej sesji,
która nie widziała ani oryginału, ani tej rozbiórki. Komentarz na górze pliku jest dla niej jedyną instrukcją,
więc ma mówić wszystko, czego potrzeba do podłączenia.

Kolejność pracy: najpierw animacja z `wyrozniony: 1` (znak rozpoznawczy strony). Jeśli zabraknie czasu albo
limitu, lepiej oddać ją dopracowaną i mniej drobnych efektów niż odwrotnie.

## Zasady dla `<slug>.js`

- Jeden plik, zero zależności, zwykły skrypt (bez `import`/`export`), definiuje JEDNĄ funkcję globalną.
  Na końcu: `if (typeof module !== "undefined" && module.exports) module.exports = { nazwaFunkcji };`
- Na górze komentarz po polsku jak we wzorcu: nazwa, jedno zdanie co robi, blok „Użycie:” z gotowym HTML
  (3 do 10 wciętych linii, bez pustej linii w środku), potem zdania o mechanizmie i wymaganiach.
  W komentarzu zapisz też ograniczenia, o które potknie się wdrażający: limity (np. „najwyżej 8 kafli”),
  wymagany układ HTML (np. „tytuł musi być bezpośrednim dzieckiem kafla”), zachowanie na wąskim ekranie,
  rzeczy, które komponent robi przy okazji (np. „kliknięcie chowa cały panel”).
- Opcje w jednym obiekcie z wartościami domyślnymi i krótkim komentarzem po polsku przy każdej.
- Zwraca obiekt z `destroy()` (sprząta listenery, elementy, style, kontekst WebGL) i ewentualnie metodami
  sterującymi (`play()`, `setProgress()`).
- Szanuje `prefers-reduced-motion: reduce` (stan końcowy bez animacji) i działa sensownie na wąskim ekranie
  (ok. 390 px): lżejszy wariant albo statyczny układ.
- Pętla `requestAnimationFrame` stoi, gdy element jest poza ekranem (IntersectionObserver), karta w tle albo
  nic się nie dzieje.
- Kolory, kroje i treść bierze z elementu i CSS użytkownika albo z opcji. Żadnych zaszytych cudzych tekstów,
  obrazów ani nazw krojów.
- Element użytkownika animujesz przez `element.animate()`, nie przez `transition` w stylach: własny `transition` wdrażającego
  (np. najazd na linki) po cichu wyłącza taki ruch. Skalę dawaj w tym samym `transform` co przesunięcie, bo osobna właściwość
  `scale` działa wcześniej i element ucieka w bok. Ruch do `scaleX(0)` zaczynaj od tych samych funkcji co cel (`translateX(…) scaleX(…)`),
  nie od `matrix(…)` z `getComputedStyle`: macierzy nieodwracalnej przeglądarka nie umie wymieszać i element przeskakuje.
- Nie przechwytuje kółka myszy i sam niczego nie dosuwa. Strona z komponentem przewija się normalnie.
- Gdy HTML nie spełnia wymagań (brak elementów z wymaganym atrybutem, za mało pozycji), komponent pisze
  jedno zrozumiałe `console.warn` zamiast milczeć. Wdrażający inaczej nie wie, czemu nic się nie dzieje.
- Elementy pomocnicze twórz pod własną nazwą znacznika (`abc-ink`), nie jako `span` ani `div`: reguły strony w rodzaju
  `h2 span:nth-of-type(2)` rozbijają układ. Wartość, którą sam ustawiasz, trzymaj w zmiennej: `getComputedStyle` przy
  `transition: all` na stronie oddaje wartość z początku przejścia.
- Ruch, który goni kursor, sprawdź przy ciągłym przesuwaniu myszy: początek ruchu bierz z czasu ostatniej klatki, a nie ze zdarzenia,
  inaczej element rusza dopiero, gdy mysz stanie. W czasie klatki trzymaj `raf = -1`, bo `wake()` w jej środku podwaja pętlę.
- `animation.finished` po `cancel()` nigdy się nie spełnia: czekaj tylko na żywe animacje i sprawdź przerwane otwarcie (klik, po 0,5 s Escape).
- Tekst dzielony przez `TreeWalker`: najpierw zbierz węzły do tablicy, inaczej spacer wchodzi w świeżo dodane litery i pętla się nie kończy.
- Taśma, która dobiera liczbę kopii do szerokości pojemnika, w gridzie albo flexie sama go rozpycha i dokłada kopie bez końca:
  pasowi daj `width: 0; min-width: 100%`. `cloneNode` oddaje puste `<canvas>`, kopie przerysuj przez `drawImage`.
- `setProgress()` wywołane, zanim układ zostanie policzony, nie może zginąć: zapamiętaj postęp i nałóż go w każdym przeliczeniu.
- Maska CSS ucina kontur, `text-shadow` i ogonki liter wystające poza pole elementu: dołóż niewidoczny cień `0 0 0 80px transparent`
  i obejrzyj wycinek w skali 1:1. Maska z pliku nie działa ze strony otwartej z dysku, z data URI działa.
- Nakładka świetlna (połysk, hologram): ciemny kontur pod nią ma zostać ciemny, a krawędź pasa miękka. Porównaj z klatką oryginału w powiększeniu.
- Kopie elementów w karuzeli bez końca: `aria-hidden` i `tabindex="-1"`, nie `inert`, bo ten wyłącza też kliknięcie.
- `showModal()` otwarte z kodu pokazuje obwódkę na pierwszym przycisku: daj oknu `tabIndex = -1` i `focus()`.
- `<dialog>`: `autofocus` ustawiaj dopiero tuż przed `showModal()`. Pokaz w pętli otwiera okno cicho (sam atrybut `open`), bo inaczej ramka raportu
  zgłasza błąd fokusu, a pętla zabiera fokus czytelnikowi.
- Zmienna CSS w `:root` liczona z innej zmiennej (`--s: var(--skala, 1)`) bierze wartość z `:root`, nie z elementu. Błąd wychodzi dopiero w małym oknie.
- Widoczność i kolor (albo inny ruch) tego samego elementu dawaj w jednym `element.animate()`: dwie animacje z tym samym opóźnieniem ruszają czasem
  w różnych klatkach i element mignie w kolorze końcowym.
- `visibility` się dziedziczy, więc przy obcej regule `*{transition:all .3s}` schowana treść znika z opóźnieniem: razem z nią ustaw `opacity:0` i `transition:none`.
- `will-change: transform` na napisie skalowanym od zera rozmazuje litery, bez niego są ostre w każdej skali.
- Skala z najazdu, `font-size` i szerokość liter: na czas pomiaru `transition:none` także na odziedziczonym tekście w środku.
- Wygląd własnego przycisku dawaj na znacznik w jego środku: reguła `button{…}` strony wygrywa z `:where()`.
- `animation.onfinish` zależy od klatek. Gdy od niego zależy odsłonięcie strony (kurtyna, loader), dołóż `setTimeout` z zapasem.
- Element przypięty (sticky) szukaj jako dziecka sekcji, nie jako `parentElement`: wdrażający dokłada opakowania i postęp kończy się w 84% drogi.
- `vector-effect: non-scaling-stroke` liczy `stroke-dasharray` w pikselach ekranu, także przy `pathLength="1"`: obwód licz z szerokości elementu, a kreskę daj
  o 3% dłuższą, żeby kontur się domknął.
- Wypełnianie akapitu wierszami: jeden `clip-path: polygon()` ze schodkiem, bez cięcia tekstu. `Range.getClientRects()` oddaje prostokąty wyróżnień
  przed ich tekstem, więc połącz je po wysokości i posortuj.
- Dwie warstwy o tym samym układzie: pierwszej daj `display: flow-root`, bo margines pierwszego bloku przesuwa tylko jedną. `overflow: hidden` wyłącza
  w środku `position: sticky`, `overflow: clip` nie.
- Kształt obracany i powiększany do zakrycia okna: skalę licz z punktów krawędzi dla wszystkich kątów, promień ze środka zawyża ją prawie dwa razy.
- Nazwy w kodzie po angielsku, komentarze po polsku, bez półpauz i myślników jako przerywników zdań.

### Style, które nie psują strony

Komponent wstrzykuje potrzebny CSS sam, ale tak, żeby zawsze przegrywał ze stylami strony. Inaczej jego reguła
po cichu wyłącza np. `position: sticky` albo ukrywanie na telefonie ustawione przez wdrażającego:

```js
if (!document.getElementById("abc-style")) {
  const st = document.createElement("style");
  st.id = "abc-style";
  st.textContent = `:where(.abc-root){position:relative;overflow:hidden}
:where(.abc-item){position:absolute;will-change:transform}`;
  document.head.insertBefore(st, document.head.firstChild); // na początku <head>, przed stylami strony
}
```

Każdy selektor w `:where(...)` (zerowa waga), unikalny prefiks klas, bez `!important`. Styl bez `:where()` to błąd
w `sprawdz.py`, nie uwaga. Kilka instancji dzieli jeden `<style>`: licz użycia (np. `data-uses`), a usuwa go dopiero ostatnie `destroy()`. To, co musi wygrać
(transformacja liczona co klatkę, a także `position` i `transition:none`, bez których komponent nie działa), ustawiasz stylem inline
na elemencie. Na czas pomiaru układu `transition:none` dostają też elementy użytkownika: reguła `*{transition:all .2s}` na stronie fałszuje
liczenie położeń i odbiera fokus. To samo dotyczy elementów, które tworzy komponent (także `path` w SVG), jego pojemnika i przyklejonego nagłówka.
- Marginesy i odstępy wewnętrzne części, które tworzy komponent, też idą inline: reguła `*{margin:0;padding:0}` na stronie wygrywa z `:where()`
  i skleja etykiety z brzegiem. Odstępy elementów użytkownika zostają w `:where()`.
- Tło i kolor napisu zawsze w parze: komponent, który ustawia elementowi tło, ustawia też kolor napisu, inaczej ciemny napis strony znika na ciemnym tle.
- Styl po najechaniu nie nadpisze stylu inline, więc inline dajesz zmienną (`opacity:var(--abc-now)`), a reguły `:where(.abc-item:hover)` zmieniają tylko tę zmienną.
- Wartości z opcji (czas, odstęp, kolor) nie wchodzą do tekstu arkusza, bo jest wspólny dla wszystkich instancji: druga taśma na stronie zmieniałaby
  ustawienia pierwszej. Ustawiasz je jako zmienne CSS na elemencie instancji.
- `destroy()` ma oddać HTML bez śladu: Chrome zostawia puste `style=""` po `removeAttribute("style")`, więc tuż przed usunięciem odczytaj
  `getAttribute("style")`. Funkcje pomocnicze nie nazywają się `target`, `options` ani `root`, bo po cichu nadpisują parametr komponentu.
- Tekst dzielisz na słowa przez `[ \t\r\n]+`, nie `\s+`: ten drugi rozrywa twardą spację. Małe drgnięcie dokładaj przez
  `element.animate(…, { composite: "add" })`, wtedy własny obrót elementu zostaje.
- Komponent sam nie dosuwa strony do karty, chyba że wdrażający włączy opcję (`snap: false` domyślnie). Przy `position: sticky` odstęp pod
  przyklejonym elementem daje osobny element, bo `margin-bottom` odkleja go za wcześnie.

### Sceny sterowane przewijaniem

- Postęp liczysz z przewinięcia wskazanego elementu (opcja `track`) i dajesz też `setProgress(0..1)`.
- Dodaj opcję postoju (`hold`, domyślnie jedna wysokość okna), przez którą gotowy stan stoi w miejscu,
  zanim sekcja odjedzie. Bez postoju złożony układ znika w chwili, gdy się ułożył, i nikt go nie zobaczy.
  Scena z wieloma pozycjami (karty po kolei) ma postój na każdej.
- W bloku „Użycie:” pokaż wysoką sekcję z przypiętym środkiem (`position: sticky` inline w przykładzie).

### WebGL

- Jeden kontekst na komponent. Przeglądarka utrzymuje naraz około 16, więc efekt nakładany na wiele elementów
  (karty, kafle) rysuj jednym płótnem albo opisz w komentarzu, że wdrażający ma tworzyć i niszczyć instancje
  przy ekranie.
- Nie wczytuj tekstur z plików przez WebGL, jeśli da się tego uniknąć: ze strony otwartej z dysku (`file://`)
  kończy się to błędem bezpieczeństwa. Treść użytkownika (obrazki, tekst) najlepiej zostawić w DOM
  i pozycjonować tą samą macierzą co scenę. Gdy tekstura jest konieczna, przyjmij też `ImageBitmap`, płótno albo data URI.
- Kontekst bywa odbierany (uśpienie, dużo kart): na `webglcontextlost` wywołaj `preventDefault()`, a na `webglcontextrestored`
  zbuduj wszystko od nowa, łącznie z włączeniem rozszerzeń (`EXT_color_buffer_float`). Inaczej po powrocie obraz jest czarny.
- Na czas utraty kontekstu ustaw `canvas.style.visibility = "hidden"`: Chrome rysuje w tym miejscu biały prostokąt, który zasłania układ zapasowy.
- Karta w tle nie dostaje `requestAnimationFrame`, więc pierwszą klatkę rysuj od razu przy układaniu, a kroki budowy dziel przez `setTimeout`.
- Przedmiot zza krawędzi: jedno robocze płótno WebGL poza stroną i zwykłe płótna 2D w treści (`drawImage`) jadą równo z przewijaniem.
- Najpierw próba w barwach oryginału (plik tylko w ROBOCZY), potem własna paleta: oddziela błąd mechanizmu od różnicy koloru.
- Scena CSS 3D: elementy z dodatnim `translateZ()` Chrome przycina przy brzegach, a z ujemnym nie łapią kursora. Cofnij całą scenę
  w głąb, a rodzicowi daj `pointer-events: none`.
- Symulację licz stałym krokiem 1/60 s, bo liczona „na klatkę” działa na ekranie 120 Hz dwa razy mocniej. W shaderze `pow()` dostaje
  `max(0., …)`: ujemna podstawa daje czarne kwadraty. Jasne nitki na brzegu ugiętego obrazu znikają po `textureLod`.
- Obrazki w scenie 3D rysuj od tyłu: rdzeń zapisuje głębię, półprzezroczysty brzeg idzie w drugim przejściu bez zapisu. Efekt pod kursorem
  ignoruje przeskok myszy większy niż ok. 30% ekranu.
- `texture()` i `fwidth()` wewnątrz `if` zależnego od piksela biorą zły poziom mipmapy i dają kropkowaną obwódkę: licz poziom w JS i czytaj
  przez `textureLod`. Warunek na sinus albo cosinus równy zero musi mieć próg.
- Tekst przerysowywany z HTML na płótno potrzebuje ok. 40 px zapasu poza polem elementu, inaczej ginie kreska nad „Ś”. Krój wczytuj
  z polskimi literami w drugim argumencie `document.fonts.load`.
- Gdy WebGL jest niedostępny, komponent pokazuje statyczny, czytelny układ.

## Zasady dla `<slug>.demo.html`

- Kompletny dokument HTML, ładuje komponent przez `<script src="<slug>.js"></script>` (ścieżka względna).
- Pokaz będzie osadzony w `<iframe>` o proporcjach 16:10. Musi dobrze wyglądać przy 560×350 ORAZ 1100×690:
  `html,body{margin:0;height:100%;overflow:hidden}`, scena wypełnia całe okno, rozmiary w `vw`/`vh`/`clamp()`.
- Scena żyje do końca trasy: ostatnia trzecia przewijania nie może być pusta ani nieruchoma, a miejsca docelowe cząstek omijają
  przedmiot i tekst. Liczbę, wielkość i kontrast elementów mierzysz na klatce oryginału, nie na oko.
- Suwak ma osobny pas u dołu w kolorze strony, a scena kończy się nad nim i liczy niższe okno. Suwak położony na scenie zasłaniał
  tekst w kilkunastu pokazach i był głównym powodem poprawek. Podpowiedź bez suwaka leży poza trasą bohatera.
- Suwak na zerze pokazuje stan przed ruchem, a ruch zajmuje większość jego drogi. Pierwsza połowa suwaka, która nic nie zmienia,
  albo efekt gotowy już na starcie wygląda jak usterka. Ruch z doganianiem (wykładniczy) przelicz nierówno na czas, bo inaczej ostatnie
  15 do 30% suwaka stoi. Na zerze jest widać treść (napis, poprzednia sekcja), a nie gładki kolor, przy 0,14
  coś już wyraźnie się rusza, a na końcu żadna połowa ekranu nie zostaje pusta, nawet gdy oryginał kończy pustką. Przejdź osiem pozycji:
  0, 0,14, 0,28, 0,42, 0,56, 0,7, 0,85, 1.
- Bohater efektu (znak na linii, kursor, przedmiot) jest widoczny już na zerze, a treść nie jest wtedy cała wyblakła: taki pokaz wygląda na
  niezaładowany. Tekst nieaktywny ma kontrast co najmniej 4,5:1, duży tytuł 3:1.
- Gdy w oryginale efekt dzieje się NA czymś (znak na wielkim napisie, etykieta na zdjęciu), pokaz też ma to coś, widoczne od zera.
  Sam znak na pustym tle nie mówi, co się wydarzy.
- Karta albo przedmiot w locie mieści się nad pasem suwaka w każdej pozycji. Najprościej, gdy startuje z górnego rzędu.
- Efekt, który rośnie z punktu, na zerze pokazuje mały początek, a nie od razu wielką plamę.
- Krój tytułów obejrzyj z ą, ę, ł, ś, ż, zanim go wybierzesz: w grubym kroju z obwódką „ł” czyta się jak „t”, tak samo „ił” przy ciasnych odstępach („zapalił” jako „zapalit”). Napis z obwódką mniejszy
  niż ok. 40 px zlewa się w plamę, wtedy zwykły ciemny tekst. Znak zasłonięty do połowy (rok za kartami) ma być czytelny po widocznej części.
- Krój ze zmienną szerokością: zwężone N i M w grubej odmianie robią się pełnym klockiem i czytają jak H („RANA” jako „RAHA”). Daj im większą
  najmniejszą szerokość i oceń napis w wielkości karty raportu, nie w pełnym oknie. Litery w osobnych polach tracą odstępy z kroju, więc zmierz prześwity.
- Ekran dotykowy: podpowiedź mówi o palcu („przesuń palcem w bok”, „dotknij nazwy”), nie o kursorze, kółku ani spacji, a gest naprawdę uruchamia efekt
  i po puszczeniu palca efekt wraca do spoczynku. Sprawdź to prawdziwym dotykiem (`Input.dispatchTouchEvent`), bo najazd na telefonie nie działa.
  Efekt idący za palcem słucha `touchmove` (passive) i `touchend`: `pointermove` po kilku pikselach kończy się na `pointercancel`, bo przeglądarka
  przejmuje przewijanie. Gest na przytrzymanie nie liczy przypadkowego stuknięcia (poniżej ok. 0,3 s).
- Tekst nad rosnącym zdjęciem gaśnie w całości, zanim zdjęcie do niego dojdzie, a gdy tło zmienia się z ciemnego na jasne, tekst zmienia kolor razem z nim:
  sprawdź kontrast w środku przejścia, nie tylko na końcach. Przewijana treść nie przejeżdża pod stałym napisem w rogu.
- Krzywe GSAP w CSS (numer w nazwie jest o jeden mniejszy niż potęga: power2 to sześcian):
  power1 in (.11,0,.5,0), out (.5,1,.89,1), inOut (.45,0,.55,1) · power2 in (.32,0,.67,0), out (.33,1,.68,1), inOut (.65,0,.35,1) ·
  power3 in (.5,0,.75,0), out (.25,1,.5,1), inOut (.76,0,.24,1) · power4 in (.64,0,.78,0), out (.22,1,.36,1), inOut (.83,0,.17,1).
- Karty i zdjęcia na 390 px nie stykają się w żadnej pozycji suwaka: dwa żółte tła zlały się w jedną plamę. Cyfry z ogonkiem (3, 4, 7, 9 w kroju
  nautycznym) potrzebują odstępu od wiersza pod spodem.
- Obraz z kresek albo rastra nie zostawia oderwanych kawałków (czubek masztu nad żaglem), a element chowany za krawędź znika cały, bez jasnego paska.
- Bohater ma inny odcień niż tło (musztardowy kłębek na jasnożółtym ginie). Pary kolorów rozpisz przed budową.
- Stałe podpisy u góry i przewijana treść nie spotykają się, także na telefonie z suwakiem na końcu. Naklejki przy haśle nie zasłaniają pierwszej
  ani ostatniej litery.
- Odręczna podpowiedź ma `pointer-events:none`, a pokaz na kliknięcie sprawdzasz prawdziwym `page.mouse.click`, bo podpowiedź nad przyciskiem zabiera klik.
- Obrazy z modelu 3D obejrzyj w pełnym oknie: kanciaste schodki na brzegu drogi albo wody, wygięte deski, kulki bez łodygi. Brzeg zasłoń trawą
  albo zaokrąglij siatkę. Renderuj w rozmiarze okna 1440 px, przedmiot od razu na przezroczystym tle.
- Obracany przedmiot, o który chodzi w scenie, jest rozpoznawalny w każdej pozycji od 0,28 do 1: obrót najwyżej ok. 35 stopni od przodu,
  nic nie przykrywa jego środka. Podpis czytasz we wszystkich ośmiu pozycjach, bo tło pod nim jaśnieje w trakcie ruchu.
- Pokaz sceny z przewijania buduj na prawdziwym przewijaniu: `.scena` z `overflow:hidden`, suwak ustawia jej `scrollTop`, komponent ma
  opcję `scroller`. Działa wtedy `position: sticky` i ten sam kod co na stronie. Po zmianie wysokości treści (kroje) ustaw przewinięcie ponownie.
- Tytuł nie leży na trasie bohatera ani jasnych elementów, także na telefonie, gdzie stały znak w rogu nachodzi na przewijany nagłówek.
- Efekt odsłaniania (dziura, mgła, wypalanie) od pierwszej chwili pokazuje swój brzeg, a przedmiot widać tylko tam, gdzie warstwa już zniknęła.
  Oderwane kawałki przedmiotu bez brzegu wyglądają jak błąd rysowania. Zmiana tła (dzień i noc) idzie razem ze zmianą tekstu.
- Przy mieszaniu dwóch obrazów najpierw zrównaj ich tło, bo różnica odcienia zdradza brzeg. Brzeg oceniaj w powiększeniu (`porownaj.mjs --zostaw`).
- Pełnoekranowe obrazy przewijane jeden pod drugim nie stykają się twardą linią: tło stoi, a obrazy podmieniają się w przenikaniu albo
  krótkim przyciemnieniu. Panel z tekstem na rysunku nie ucina go prostokątem: rysunek zanika miękko przed panelem, a treść wchodzi dopiero,
  gdy ma pod sobą czytelne tło.
- Drobny podpis nie leży na wzorze (dywan, pierścień, faktura): przenieś go na gładkie miejsce albo przyciemnij tło.
- Efekt konturów (kreda, szkic) na ciemnym obrazie gubi przedmioty z cienia: licz kontur z jasności po podniesieniu cieni.
- Na styku dwóch elementów nie mogą leżeć dwa takie same kolory z palety (wstęga i doniczka, postać i karta): kształt znika.
- Jasny metal nie jest czystą bielą: najjaśniejsze miejsca trzymaj ok. `#E6E6E2`, a szarości rozciągnij na całą bryłę. Prześwietlona wygląda od tyłu
  jak wycinanka. W napisie 3D przód, boki i krawędź mają trzy różne jasności, inaczej przy obrocie cyfra zlewa się w klocek.
- Przedmiot rozcięty na połówki dostaje własne zakończenia (zaokrąglone końce), bo proste cięcie wygląda w drodze jak ucięty obrazek.
- Podpisy scen, które mieszają się plamami albo pasami, stoją w różnych miejscach kadru: „5:40” i „12:15” w tym samym rogu dawały fałszywe „5:45”.
- Postać obok listy nie zasłania nazw w żadnej chwili pętli. Kadr na telefonie nie ucina napisu na obrazku w połowie: cały albo wcale.
- Dół zdjęcia albo filmu sięga krawędzi okna albo gaśnie miękko w tło. Noga mikrofonu ucięta na płasko nad pustym pasem wyglądała na błąd, a na ciemnym
  zdjęciu widać to dopiero w pełnym oknie.
- Nagłówek, w którym zmienia się słowo, ma stałą wysokość przy każdej nazwie, także na 390 i 360 px: inaczej treść pod nim podskakuje.
- Gdy klip oryginału jest zbliżeniem małego elementu (menu w rogu), pokaz ma tę samą wielkość elementu względem okna co klip, bo inaczej ruch ginie.
- Kursor pokazowy, dopóki jest ukryty, nie wykrywa celu (sam najeżdżał przycisk), a przy pierwszym ruchu myszy wysyła `pointerout`. Pomiń też zaufane
  `pointermove`, które przeglądarka wysyła po ułożeniu strony: użytkownik to dopiero przesunięcie ponad 4 px.
- Wspólny element zastępczy (kula z gradientów) po zbudowaniu komponentu wymień na jego zdjęcie i złóż pokazy ponownie.
- Linie etykiet i podpisy przy obracanym przedmiocie sprawdź na całej trasie: przy części kątów punkty zaczepienia wypadają na jednej prostej
  i linie zlewają się w jedną.
- Wielkie napisy z ciasną interlinią: od drugiej linii w dół słowa bez kresek i kropek nad literami, ogonki tylko w ostatniej linii.
- Wspólny wygląd pokazów biblioteki („papier i tusz”), dzięki któremu raport jest spójny:
  tło `#FAF8F4` z kratką 32 px (`linear-gradient(rgba(20,20,20,.045) 1px,transparent 1px)` w obu kierunkach),
  tusz `#141414`, jedyny akcent pomarańcz `#E8590C`, szarość `#6E6A61`, linie `#E5E1D8`, karty białe z promieniem 14 px.
  Nagłówki: Archivo Black wersalikami. Tekst: Inter. Odręczna podpowiedź: Caveat 700 w pomarańczu
  (np. „← rusz kursorem”, „kliknij”). Fonty z Google Fonts:
  `https://fonts.googleapis.com/css2?family=Archivo+Black&family=Caveat:wght@700&family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&display=swap`
- Efekt świetlny (szkło, poświata, cząsteczki) pokazujesz na ciemnej karcie `#141414` leżącej na papierze.
  Tło całej strony pokazu zostaje jasne.
- Treść po polsku, krótka, wymyślona na potrzeby pokazu (to wypełniacz, nie treść oryginału).
  Żadnych znaków, nadruków ani nazw podobnych do oryginału, także na rysowanych przedmiotach. Tłumaczenie to za mało: inny temat,
  inna budowa tekstu, inna kompozycja znaku. Słowa w pokazie nie są nazwami znanych firm (np. „ZOOM”) i dają się przeczytać
  po efekcie: litery z ogonkiem i kreską giną w poszarpanym brzegu.
  Jedna odręczna podpowiedź mówi, co zrobić (ruszyć myszą, kliknąć, przewinąć).
- Obrazy do pokazu generujesz proceduralnie w samym demo (canvas albo SVG): „plakaty” w palecie pokazu z wielkimi
  cyframi lub słowami, rastrem z kropek, kratką. Sam komponent ma przyjmować obrazy użytkownika.
- Demo startuje samo i od razu coś pokazuje, a potem reaguje na użytkownika.
- Animację zależną od przewijania steruje w pokazie suwak `input type="range"`, a gdy nikt go nie rusza, pętla automatyczna.
  Pętlę zatrzymuje `pointerdown`, nie samo `input`: kliknięcie w uchwyt nie wysyła `input` i pętla jechałaby dalej.
- Układ na telefon wybierasz po `innerHeight > innerWidth` i jeszcze raz przy `resize`. `matchMedia("(max-aspect-ratio:1/1)")` przy starcie w ramce
  raportu odpowiadało „tak”, zanim ramka dostała rozmiar, i pokaz zostawał w układzie na telefon.
- Raport pokazuje ramki węższe niż 720 px pomniejszone, więc w karcie spisu pokaz widzi okno 720×450.
- Reguły `@media` widzą szerokość ramki pokazu (560 px), więc układ „na telefon” włącza się w małym pokazie. Mierz szerokość
  własnego elementu albo nadpisz regułę w pokazie.
- Ilustracje rysuj jako SVG z fakturą i światłem (`feTurbulence`, `feDiffuseLighting`, gradienty) w data URI:
  wyglądają dużo lepiej niż płaskie kształty i działają z dysku.
- Demo nie przechwytuje kółka myszy, dopóki użytkownik w nie nie kliknie (raport musi dać się przewijać).
  Animację zależną od przewijania pokaż pętlą automatyczną, suwakiem albo przeciąganiem.

## Testowanie (obowiązkowe)

Skrypt zapisujesz do pliku i uruchamiasz:
`node SKILL/scripts/przegladarka.mjs run /pelna/sciezka/t.js --browser <UNIKALNA-NAZWA> --timeout 60`

```js
const page = await browser.getPage("t");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.setViewport({ width: 1100, height: 690, deviceScaleFactor: 1 });
const errs = [];
page.on("pageerror", (e) => errs.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await page.goto("file:///…/komponenty/<slug>.demo.html", { waitUntil: "load" });
await sleep(1200);
await page.mouse.move(300, 200, { steps: 10 });
await page.screenshot({ path: "/…/s1.png" });
console.log(JSON.stringify({ errs }));
```

- Zrzuty zawsze całego okna (bez `clip`), oglądasz je jako obrazy. Kółko: `await page.mouse.wheel({ deltaY: 120 });`.
- Sprawdzasz trzy rozmiary okna (1100×690, 755×472 jak ramka w raporcie i 560×350) oraz telefon (390×780), brak błędów w konsoli, stan spoczynku i stan w ruchu
  (kilka zrzutów w trakcie animacji), `node --check` na pliku, a wynik zestawiasz z klatkami oryginału.
- Komponent przewijany sprawdź dodatkowo na pełnoekranowej stronie próbnej z prawdziwym przewijaniem
  (zapisanej w ROBOCZY): seria zrzutów co kilka procent trasy obok klatek oryginału.
- Komponent na WebGL przechodzi jeszcze cztery próby: brak WebGL (`getContext` zwraca `null`: układ zapasowy ma być czytelny,
  a nie pusty), utrata i powrót kontekstu (`WEBGL_lose_context`), pętla stojąca poza ekranem, brak płótna po `destroy()`.
- Układ zapasowy bez WebGL obejrzyj w oknie 1100 px: na małym arkuszu nie widać prostokąta wokół przedmiotu.
- Zanim sięgniesz po WebGL, sprawdź, czy ten sam obraz daje CSS: szarość, kontrast, krycie i negatyw (`mix-blend-mode`) nie potrzebują płótna.
- Przy ponad sześciu pokazach `porownaj.mjs` i `proba.mjs` dziel przez `--tylko`, każde uruchomienie z własnym folderem roboczym i przeglądarką.
- Bryłę 3D dopasuj do oryginału światłem, nie tylko kształtem: porównaj jasność tych samych miejsc na kilkunastu klatkach.
- Komponent, który zależy od `z-index` (przedmiot przed napisem), porównaj w zbliżeniu z oryginałem i ostrzeż w komentarzu: `transform` na
  elemencie nadrzędnym tworzy osobną warstwę i przedmiot ląduje pod tytułem.
- Zrzut pokazuje pojedynczą chwilę. Płynności ruchu z niego nie ocenisz, więc zmierz czas klatki
  (`performance.now()` w pętli) i napisz wprost, czego nie widziałeś.
- Przejdź też próbę „obcego wdrożenia”: podłącz komponent na pustej stronie z regułami `*{transition:all .3s}` i `img,svg{max-width:100%;height:auto}` (druga chowa rysunek w pojemniku o szerokości 0) wyłącznie według swojego bloku
  „Użycie” (bez podglądania pokazu) i porównaj HTML przed startem i po `destroy()`. Jeśli to nie wystarcza, popraw blok albo komentarz.
- Zestaw pokaz z oryginałem na jednej planszy:
  `node SKILL/scripts/porownaj.mjs <biblioteka> <strona> ROBOCZY --browser <UNIKALNA-NAZWA> --tylko <slug>`.
  Pokaz, który czeka na kliknięcie, przeciąganie albo kółko, dostaje kroki w `ROBOCZY/ruch-<partia>.json` (format na górze
  skryptu, opcja `--ruch`), tak żeby zrzuty pokazały ten sam moment animacji co klip. Oddaj ten plik prowadzącemu.
  Krótki ruch w dłuższym klipie: krok `["klip", 0.5, 0.65, …]` wybiera chwile oryginału na planszę.
- Obejrzyj swój pokaz także w pełnym oknie (`porownaj.mjs … --pelne`): na planszy nie widać wzoru, obwódek ani kroju.
  Pokaz z suwakiem przejdź przez `--osiem`, a potem przez `--osiem --telefon`: znak ucięty do kilku elementów i podpis pod kartą widać dopiero tam.
- Pokaz, który sam coś wybiera (zdjęcie, kafel), oddaje wybór widzowi: pierwsze stuknięcie w podświetlony element zostawia go podświetlonym,
  dopiero następne gasi. Dotknięcie elementu z `tabindex` daje też fokus, pomiń go przez 600 ms od `pointerdown`.
- Poprawiasz w pętli, aż uczciwie dasz co najmniej 8,5/10 za wygląd i zgodność mechanizmu. Jeśli się nie da,
  napisz, co blokuje, zamiast zawyżać ocenę. Te same plansze ogląda potem prowadzący i wystawia własną ocenę.
- Na koniec `node SKILL/scripts/przegladarka.mjs stop <UNIKALNA-NAZWA>`.

## Co zwracasz na koniec

Zwięzła lista, dla każdego komponentu: numer animacji, slug, nazwa funkcji globalnej, użycie w 3 do 6 liniach,
opcje z wartościami domyślnymi, ocena 1 do 10 zgodności z oryginałem z jednym zdaniem o różnicy,
oraz to, co nie działa albo czego nie sprawdziłeś.
