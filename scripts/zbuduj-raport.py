#!/usr/bin/env python3
"""Składa raporty biblioteki animacji.

Dla każdej rozebranej strony powstaje:
    <strona>/raport.html   raport dla człowieka (mapa oryginału, przykłady na żywo, spis, technologie)
    <strona>/dla-ai.md     katalog dla asystenta AI (opis, parametry, użycie i pełny kod każdego komponentu)
oraz jeden wspólny:
    index.html             spis wszystkich rozebranych stron

Folder strony zawiera:
    site.json       nazwa, url, opis, technologie_opis, technologie[]; opcjonalnie:
                    "mapa": etapy wizyty [{nazwa, klatka, punkty: [{nr, x, y}]}]
                    "w_akcji": ścieżka do strony zbudowanej z tych komponentów albo {"href", "etykieta"}
    animacje.json   spis animacji: nr, klip, nazwa, co, jak, parametry, komponent, wyrozniony, pasuje[]
    klipy/          nagrania oryginału (<klip>.mp4)
    komponenty/     <slug>.js + <slug>.demo.html
    mapa/           klatki do mapy oryginału

Uruchomienie (tylko biblioteka standardowa Pythona 3.8+):
    python3 zbuduj-raport.py <folder-biblioteki>               # wszystkie strony + index
    python3 zbuduj-raport.py <folder-biblioteki> unseen lusion # wskazane strony + index
"""
import html
import json
import re
import sys
from datetime import date
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
TPL = (SKILL / "assets" / "szablon.html").read_text(encoding="utf-8")
HERO = (SKILL / "assets" / "ciecz-na-tekscie.js").read_text(encoding="utf-8").replace("</script>", "<\\/script>")

AI_HEAD = """# Animacje do wdrożenia (katalog rozebrany ze strony {site})

Instrukcja dla asystenta AI, który wprowadza te animacje w projekcie użytkownika:

1. Każda animacja ma numer. Wdrażasz tylko te, które wskazał użytkownik.
2. Animacja z gotowym komponentem: zapisz podany plik w projekcie pod podaną nazwą, bez zmian w logice, podłącz go i wywołaj jak w sekcji „Użycie”. Opcje, wymagany układ HTML i ograniczenia są w komentarzu na górze kodu, przeczytaj go przed podłączeniem.
3. Projekt z bundlerem albo Reactem: dopisz `export` przed funkcją, wywołuj ją po zamontowaniu elementu, a przy odmontowaniu wywołaj `destroy()` na zwróconym obiekcie.
4. Kolory, kroje i teksty dopasuj do projektu przez opcje funkcji i CSS. Treści użytkownika nie zmieniaj i niczego nie pobieraj ze strony {site}.
5. Animacja bez komponentu: zbuduj ją od zera według opisu i parametrów, na zasobach projektu.
6. Gdy po podłączeniu nic się nie dzieje, a konsola milczy, porównaj swój HTML z blokiem „Użycie”: komponent zwykle nie zgłasza braku wymaganego atrybutu.
7. Komponent wstrzykuje własny `<style>` na początek `<head>`, z regułami w `:where()`, czyli o zerowej wadze: każda reguła projektu z nim wygrywa. Jeśli coś wygląda inaczej niż w opisie, szukaj ogólnej reguły projektu (dla znacznika `a` albo `button`, albo zerującej odstępy dla `*`) i ustaw potrzebną wartość na klasie elementu w CSS projektu, zamiast zmieniać komponent.
8. Scena przypięta na czas przewijania (`position: sticky` w wysokiej sekcji): gotowy stan ma stać w miejscu przez co najmniej jedną wysokość okna przewijania, inaczej użytkownik nie zdąży go obejrzeć. Jeśli komponent nie ma opcji postoju, licz postęp sam i podawaj go przez `setProgress()`, a trasę wydłuż o długość postoju.
9. Komponenty na płótnie WebGL: przeglądarka utrzymuje naraz około 16 kontekstów, więc efekt powielany na wielu elementach (karty, kafle) twórz tylko dla elementów przy ekranie i niszcz przez `destroy()` po odjechaniu. Obrazki podawane do WebGL nie wczytają się ze strony otwartej z dysku (`file://`): testuj przez lokalny serwer albo podaj obraz jako data URI.
10. Wąski ekran (ok. 390 px): jeśli komponent nie ma wariantu na telefon, zostaw tam prosty układ bez efektu i dopilnuj, żeby nic nie rozszerzało strony w poziomie.
11. Po wdrożeniu sprawdź w przeglądarce: konsola bez błędów, strona przewija się kółkiem do końca, przy włączonym systemowym „ogranicz ruch” widać stan końcowy. Powiedz użytkownikowi, czego nie sprawdziłeś (płynność ruchu, inne przeglądarki, telefon)."""


def js(v) -> str:
    """JSON bezpieczny wewnątrz <script>."""
    return json.dumps(v, ensure_ascii=False).replace("<", "\\u003c")


def host(url: str) -> str:
    """Adres bez protokołu i końcowego ukośnika, do pokazania w raporcie."""
    return re.sub(r"^https?://", "", url).rstrip("/")


def usage(src: str) -> str:
    """Wyciąga blok „Użycie:” z komentarza na górze komponentu (same wcięte linie przykładu)."""
    m = re.search(r"Użycie:[ \t]*\n((?:[ \t]*\*[ \t]{2,}\S.*\n)+)", src)
    if not m:
        return ""
    lines = [re.sub(r"^\s*\*\s{0,3}", "", line) for line in m.group(1).splitlines()]
    return "\n".join(lines).strip("\n")


def block(a: dict) -> str:
    out = [
        f"## Animacja {a['nr']:02d}: {a['nazwa']}",
        "",
        f"**Co znajduje się na animacji:** {a['co']}",
        "",
        f"**Jak to jest zrobione:** {a['jak']}",
        "",
        *([f"**Gdzie pasuje:** {', '.join(a['pasuje'])}", ""] if a.get("pasuje") else []),
        f"**Parametry odczytane z oryginału:** {a.get('parametry', '')}",
        "",
    ]
    if a.get("src"):
        slug = a["komponent"]
        out += [f"**Gotowy komponent:** `{slug}.js` (jeden plik, bez zależności).", ""]
        if a["uzycie"]:
            out += ["**Użycie:**", "", "```html", a["uzycie"], "```", ""]
        out += [f"**Kod pliku `{slug}.js`:**", "", "```js", a["src"].rstrip("\n"), "```"]
    else:
        out += ["**Gotowego komponentu nie ma.** Zbuduj tę animację od zera według opisu i parametrów powyżej."]
    return "\n".join(out)


def w_akcji(site: dict) -> str:
    w = site.get("w_akcji")
    if not w:
        return ""
    href, label = (w, "Zobacz w akcji") if isinstance(w, str) else (w["href"], w.get("etykieta", "Zobacz w akcji"))
    return f'<a class="btn sec on" href="{html.escape(href)}" target="_blank">{html.escape(label)} ↗</a>'


def summary(folder: Path, site: dict, anim: list, ready: list) -> dict:
    cover = next(iter(sorted(anim, key=lambda a: a.get("wyrozniony") or 99)), None)
    return {
        "folder": folder.name, "nazwa": site["nazwa"], "url": site["url"], "opis": site.get("opis", ""),
        "animacji": len(anim), "komponentow": len(ready), "klip": cover["klip"] if cover else None,
    }


def build(folder: Path) -> dict:
    site = json.loads((folder / "site.json").read_text(encoding="utf-8"))
    anim = json.loads((folder / "animacje.json").read_text(encoding="utf-8"))
    komp = folder / "komponenty"
    for a in anim:
        slug = a.get("komponent")
        if slug and (komp / f"{slug}.js").exists() and (komp / f"{slug}.demo.html").exists():
            a["src"] = (komp / f"{slug}.js").read_text(encoding="utf-8")
            a["uzycie"] = usage(a["src"])
        else:
            a["komponent"] = None
        a.setdefault("wyrozniony", 0)
        a.setdefault("pasuje", [])
        a["ai"] = block(a)

    ready = [a for a in anim if a["komponent"]]
    head = AI_HEAD.format(site=site["nazwa"])
    spis = "\n".join(
        f"- {a['nr']:02d} {a['nazwa']} ({'komponent `' + a['komponent'] + '.js`' if a['komponent'] else 'sam opis'})" for a in anim
    )
    ai_all = head + "\n\n## Spis\n\n" + spis + "\n\n---\n\n" + "\n\n---\n\n".join(a["ai"] for a in anim) + "\n"
    ai_path = folder / "dla-ai.md"
    if not ai_path.exists() or ai_path.read_text(encoding="utf-8") != ai_all:  # nie ruszaj pliku, gdy treść ta sama
        ai_path.write_text(ai_all, encoding="utf-8")

    tech = "".join(
        f"<div><b>{html.escape(t['nazwa'])}</b><i>{html.escape(t.get('etykieta', ''))}</i><span>{html.escape(t['opis'])}</span></div>"
        for t in site.get("technologie", [])
    )
    ex = [f"<b>{a['nr']:02d}</b>" for a in ready[:3]]
    ex_nrs = (", ".join(ex[:-1]) + " i " + ex[-1]) if len(ex) > 1 else "".join(ex) or "<b>01</b>"
    data = [{k: a[k] for k in ("nr", "klip", "nazwa", "co", "jak", "komponent", "wyrozniony", "pasuje", "ai")} for a in anim]

    out = TPL
    for key, val in {
        "__KOMPONENT__": HERO,
        "__DATA_JSON__": js(data),
        "__MAPA_JSON__": js(site.get("mapa", [])),
        "__AI_HEAD_JSON__": js(head),
        "__AI_ALL_JSON__": js(ai_all),
        "__TECH_HTML__": tech,
        "__TECH_OPIS__": html.escape(site.get("technologie_opis", "")),
        "__EX_NRS__": ex_nrs,
        "__N_ANIM__": str(len(anim)),
        "__N_KOMP__": str(len(ready)),
        "__AI_KB__": str(round(len(ai_all.encode()) / 1024)),
        "__W_AKCJI__": w_akcji(site),
        "__SITE_HOST__": html.escape(host(site["url"])),
        "__SITE_URL__": html.escape(site["url"]),
        "__SITE__": html.escape(site["nazwa"]),
        "__DATA__": date.today().strftime("%d.%m.%Y"),
    }.items():
        out = out.replace(key, val)
    (folder / "raport.html").write_text(out, encoding="utf-8")

    missing = [a["nr"] for a in anim if not a["komponent"]]
    print(f"{folder.name}: animacji {len(anim)}, komponentów {len(ready)}, bez komponentu {missing}, raport {len(out) // 1024} KB, dla-ai.md {len(ai_all) // 1024} KB")
    return summary(folder, site, anim, ready)


INDEX = """<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Biblioteka animacji</title>
<link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Caveat:wght@700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--ink:#141414;--soft:#3d3a34;--muted:#6e6a61;--canvas:#faf8f4;--line:#e5e1d8;--orange:#e8590c}
*{box-sizing:border-box}
body{margin:0;background:var(--canvas);background-image:linear-gradient(rgba(20,20,20,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(20,20,20,.045) 1px,transparent 1px);background-size:32px 32px;color:var(--ink);font:400 16px/1.55 Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.wrap{max-width:1680px;margin:0 auto;padding:0 28px}
h1,h2{font-family:"Archivo Black",sans-serif;font-weight:400;text-transform:uppercase;letter-spacing:-.04em;line-height:.92;margin:0}
h1{font-size:clamp(46px,10vw,160px);margin-top:20px;cursor:crosshair}
h1 span{display:block}
.eyebrow{font:700 12px/1 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
header{padding:9vh 0 6vh;overflow-x:clip}
.lead{font-size:clamp(18px,1.6vw,22px);line-height:1.45;max-width:720px;color:var(--soft);margin:28px 0 0}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:32px 22px;padding-bottom:90px}
.grid>div{display:flex;flex-direction:column}
a.site{display:flex;flex-direction:column;flex:1;text-decoration:none;color:inherit;background:#fff;border:1px solid var(--line);border-radius:18px;overflow:hidden;box-shadow:0 14px 40px rgba(20,20,20,.07);transition:transform .15s,box-shadow .15s}
a.site:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--orange)}
a.site video{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;background:#e9dedb;border-bottom:1px solid var(--line)}
a.site .b{display:flex;flex-direction:column;flex:1;padding:18px 20px 20px}
a.site h2{font-size:clamp(18px,1.5vw,25px);line-height:1.05;letter-spacing:-.03em;overflow-wrap:anywhere}
a.site p{margin:10px 0 18px;font-size:14.5px;line-height:1.5;color:var(--soft)}
.nums{display:flex;gap:18px;margin-top:auto;padding-top:14px;border-top:2px solid var(--ink)}
.nums b{font:400 24px/1 "Archivo Black",sans-serif;display:block}
.nums span{font-size:12px;color:var(--muted)}
.go{margin-left:auto;align-self:center;font:700 13px/1 Inter,sans-serif;color:var(--orange);white-space:nowrap}
.src{display:inline-block;margin:12px 0 0 4px;font:600 14px/1.3 Inter,sans-serif;color:var(--soft);text-decoration:none}
.src:hover{color:var(--orange)}
.src b{color:var(--ink)}
@media (max-width:1180px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.grid{grid-template-columns:minmax(0,1fr)}}
</style></head><body>
<header><div class="wrap">
  <div class="eyebrow">Biblioteka · __DATA__</div>
  <h1 id="title"><span>Animacje</span><span>z najlepszych</span><span>stron</span></h1>
  <p class="lead">Każda strona jest tu rozebrana na pojedyncze animacje: nagranie oryginału, opis mechanizmu i gotowy komponent do skopiowania, także w wersji dla asystenta AI.</p>
</div></header>
<div class="wrap"><div class="grid">__CARDS__</div></div>
<script>
__KOMPONENT__
</script>
<script>
if (typeof fluidText === "function") fluidText(document.getElementById("title"), { colors: ["#e8590c", "#e8590c", "#e8590c", "#e8590c"], radius: 130, distort: 26, padding: 60 });
const io = new IntersectionObserver((es) => es.forEach((e) => { e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause(); }), { threshold: 0.2 });
document.querySelectorAll("video").forEach((v) => io.observe(v));
</script>
</body></html>
"""


def main() -> None:
    for stream in (sys.stdout, sys.stderr):  # konsola Windows domyślnie nie jest w UTF-8
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help"):
        sys.exit(__doc__)
    root = Path(sys.argv[1]).expanduser().resolve()
    if not root.is_dir():
        sys.exit(f"Nie ma folderu biblioteki: {root}")
    names = sys.argv[2:]
    folders = sorted(p.parent for p in root.glob("*/animacje.json") if (p.parent / "site.json").exists() and not p.parent.name.startswith(("_", ".")))
    unknown = [n for n in names if n not in {f.name for f in folders}]
    if unknown:
        sys.exit(f"Nie ma takich stron w bibliotece: {', '.join(unknown)} (są: {', '.join(f.name for f in folders) or 'żadne'})")
    cards = []
    for f in folders:
        if not names or f.name in names:
            info = build(f)
        else:  # strona nieprzebudowywana w tym przebiegu: policz z plików
            site = json.loads((f / "site.json").read_text(encoding="utf-8"))
            anim = json.loads((f / "animacje.json").read_text(encoding="utf-8"))
            ready = [a for a in anim if a.get("komponent") and (f / "komponenty" / f"{a['komponent']}.js").exists()]
            info = summary(f, site, anim, ready)
        video = f'<video src="{info["folder"]}/klipy/{info["klip"]}.mp4" muted loop playsinline preload="metadata"></video>' if info["klip"] else ""
        cards.append(
            f'<div><a class="site" href="{info["folder"]}/raport.html">{video}'
            f'<div class="b"><h2>{html.escape(info["nazwa"])}</h2><p>{html.escape(info["opis"])}</p>'
            f'<div class="nums"><div><b>{info["animacji"]}</b><span>animacji</span></div><div><b>{info["komponentow"]}</b><span>komponentów</span></div><span class="go">Otwórz raport →</span></div></div></a>'
            f'<a class="src" href="{html.escape(info["url"])}" target="_blank" rel="noopener">Oryginał: <b>{html.escape(host(info["url"]))}</b> ↗</a></div>'
        )
    index = INDEX.replace("__CARDS__", "".join(cards)).replace("__KOMPONENT__", HERO).replace("__DATA__", date.today().strftime("%d.%m.%Y"))
    (root / "index.html").write_text(index, encoding="utf-8")
    print(f"index.html: {len(cards)} stron ({root / 'index.html'})")


if __name__ == "__main__":
    main()
