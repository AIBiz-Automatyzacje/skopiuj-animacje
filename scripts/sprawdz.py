#!/usr/bin/env python3
"""Sprawdza folder rozebranej strony przed złożeniem raportu.

    python3 sprawdz.py <folder-biblioteki> <strona> [<strona> ...]
    python3 sprawdz.py <folder-biblioteki>            # wszystkie strony
    python3 sprawdz.py <folder-biblioteki> <strona> --etap 1   # po rozbiórce, zanim powstaną komponenty

Wypisuje BŁĘDY (raport wyjdzie zepsuty albo niepełny) i UWAGI (warto poprawić).
Kod wyjścia 1, gdy jest choć jeden błąd. Tylko biblioteka standardowa Pythona 3.8+.
"""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent


def vocabulary() -> list:
    """Słownik miejsc użycia jest zapisany raz, w szablonie raportu (FIT_ORDER)."""
    tpl = (SKILL / "assets" / "szablon.html").read_text(encoding="utf-8")
    m = re.search(r"const FIT_ORDER = (\[.*?\]);", tpl)
    return json.loads(m.group(1)) if m else []


def check(folder: Path, vocab: list, etap1: bool = False) -> tuple:
    err, warn = [], []
    try:
        site = json.loads((folder / "site.json").read_text(encoding="utf-8"))
        anim = json.loads((folder / "animacje.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        return [f"nie da się wczytać site.json albo animacje.json: {e}"], []

    for key in ("nazwa", "url", "opis", "technologie_opis", "technologie"):
        if not site.get(key):
            err.append(f"site.json: brak pola „{key}”")
    if not re.match(r"https?://", str(site.get("url", ""))):
        err.append("site.json: „url” ma być pełnym adresem z https://")

    if len(str(site.get("nazwa", ""))) > 24:
        warn.append("site.json: „nazwa” ma ponad 24 znaki i wypycha z górnego paska raportu link do oryginału, skróć ją")

    if not isinstance(anim, list) or not anim:
        return err + ["animacje.json: ma być niepustą tablicą"], warn
    nrs = [a.get("nr") for a in anim]
    if len(set(nrs)) != len(nrs) or nrs != sorted(nrs):
        err.append(f"animacje.json: numery mają być unikalne i rosnące, są: {nrs}")

    komp = folder / "komponenty"
    featured, clip_bytes = [], 0
    names: dict = {}  # nazwa funkcji globalnej albo id stylu -> komponent, który ją zajął
    for a in anim:
        tag = f"animacja {a.get('nr')}"
        for key in ("klip", "nazwa", "co", "jak", "parametry"):
            if not a.get(key):
                err.append(f"{tag}: brak pola „{key}”")
        clip = folder / "klipy" / f"{a.get('klip')}.mp4"
        if clip.exists():
            clip_bytes += clip.stat().st_size
        else:
            err.append(f"{tag}: nie ma nagrania klipy/{a.get('klip')}.mp4")
        fits = a.get("pasuje") or []
        if not 1 <= len(fits) <= 2:
            err.append(f"{tag}: „pasuje” ma mieć 1 albo 2 wartości, ma {len(fits)}")
        for f in fits:
            if f not in vocab:
                err.append(f"{tag}: „pasuje” zawiera „{f}”, którego nie ma w słowniku {vocab}")
        for key in ("nazwa", "co", "jak"):
            if re.search(r"[—–]", str(a.get(key, ""))):
                warn.append(f"{tag}: w polu „{key}” jest półpauza albo długi myślnik, przepisz zdanie")
        slug = a.get("komponent")
        if slug:
            if a.get("wyrozniony"):
                featured.append(a["wyrozniony"])
            if etap1:
                continue
            src, demo = komp / f"{slug}.js", komp / f"{slug}.demo.html"
            if not src.exists() or not demo.exists():
                err.append(f"{tag}: zapowiedziany komponent „{slug}” nie ma pary plików .js i .demo.html. Zbuduj go albo ustaw „komponent”: null")
                continue
            code = src.read_text(encoding="utf-8")
            if not re.search(r"Użycie\b[^\n:]*:", code[:3000]):
                err.append(f"{slug}.js: w komentarzu na górze brakuje bloku „Użycie:”")
            taken = [("funkcja", n) for n in dict.fromkeys(re.findall(r"^(?:async )?function\s*\*?\s*(\w+)", code, re.M))]
            taken += [("id stylu", n) for n in dict.fromkeys(re.findall(r"\b(?:st|css|style|sheet)\.id\s*=\s*[\"'`]([\w-]+)[\"'`]", code))]
            for kind, n in taken:
                if names.setdefault((kind, n), slug) != slug:
                    err.append(f"{slug}.js: {kind} „{n}” jest już w {names[(kind, n)]}.js, wklejone razem popsują się nawzajem")
            if "destroy" not in code:
                err.append(f"{slug}.js: brak destroy()")
            if "prefers-reduced-motion" not in code:
                err.append(f"{slug}.js: nie sprawdza prefers-reduced-motion")
            if re.search(r"^\s*(import|export)\s", code, re.M):
                err.append(f"{slug}.js: ma import albo export, a ma być zwykłym skryptem")
            if re.search(r"createElement\(\s*[\"'`]style[\"'`]\s*\)", code) and ":where(" not in code:
                err.append(f"{slug}.js: wstrzykuje <style> bez :where(), jego reguły mogą nadpisać style strony")
            if f"{slug}.js" not in demo.read_text(encoding="utf-8"):
                err.append(f"{slug}.demo.html: nie ładuje {slug}.js")
            if shutil.which("node"):
                r = subprocess.run(["node", "--check", str(src)], capture_output=True, text=True)
                if r.returncode:
                    err.append(f"{slug}.js: błąd składni: {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else '?'}")
    if sorted(featured) != list(range(1, len(featured) + 1)):
        warn.append(f"„wyrozniony” ma być kolejnymi liczbami od 1 (kolejność dużych przykładów), jest: {sorted(featured)}")
    if not featured:
        warn.append("żadna animacja z komponentem nie ma „wyrozniony”, raport nie pokaże dużych przykładów")
    if clip_bytes > 9 * 1024 * 1024:
        warn.append(f"klipy ważą razem {clip_bytes // 1024 // 1024} MB, cel to ok. 6 MB")

    stages = site.get("mapa") or []
    if not stages:
        warn.append("site.json: brak pola „mapa”, raport nie pokaże mapy oryginału")
    placed = []
    for i, s in enumerate(stages, 1):
        if not (folder / str(s.get("klatka", ""))).exists():
            err.append(f"mapa, krok {i}: nie ma pliku {s.get('klatka')}")
        pts = s.get("punkty") or []
        for p in pts:
            placed.append(p.get("nr"))
            if not (0 <= p.get("x", -1) <= 100 and 0 <= p.get("y", -1) <= 100):
                err.append(f"mapa, krok {i}: numer {p.get('nr')} ma x albo y poza zakresem 0 do 100")
        for j, p in enumerate(pts):
            for q in pts[j + 1:]:
                if abs(p["x"] - q["x"]) < 8 and abs(p["y"] - q["y"]) < 11:
                    warn.append(f"mapa, krok {i}: numery {p['nr']} i {q['nr']} nachodzą na siebie")
    if stages and sorted(placed) != sorted(nrs):
        missing = sorted(set(nrs) - set(placed))
        dup = sorted({n for n in placed if placed.count(n) > 1})
        err.append(f"mapa: każda animacja ma stać na mapie dokładnie raz (brakuje: {missing}, powtórzone: {dup})")
    return err, warn


def main() -> None:
    for stream in (sys.stdout, sys.stderr):  # konsola Windows domyślnie nie jest w UTF-8
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help"):
        sys.exit(__doc__)
    args = sys.argv[1:]
    etap1 = False
    if "--etap" in args:
        i = args.index("--etap")
        etap1 = args[i + 1:i + 2] == ["1"]
        del args[i:i + 2]
    root = Path(args[0]).expanduser().resolve()
    names = args[1:] or sorted(p.parent.name for p in root.glob("*/animacje.json") if not p.parent.name.startswith(("_", ".")))
    vocab = vocabulary()
    bad = False
    for name in names:
        err, warn = check(root / name, vocab, etap1)
        bad = bad or bool(err)
        print(f"{name}: {len(err)} błędów, {len(warn)} uwag")
        for e in err:
            print(f"  BŁĄD   {e}")
        for w in warn:
            print(f"  UWAGA  {w}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
