#!/usr/bin/env node
// Oryginał i nasz pokaz na jednej planszy: na górze 6 klatek klipu, na dole 6 zrzutów pokazu.
//
//   node porownaj.mjs <biblioteka> <strona> <folder-roboczy> --browser NAZWA [--tylko slug1,slug2] [--ruch ruch.json] [--pelne] [--osiem] [--telefon] [--zostaw] [--timeout 300]
//
// Wynik: <folder-roboczy>/porownanie/NN-slug.jpg (jedna plansza na komponent) i lista błędów konsoli.
// --pelne: zamiast plansz zrzuty samego pokazu w oknie 1440×900, dwa w wierszu, w <folder-roboczy>/pelne/slug.jpg.
//          Kadr planszy ma 420 px, więc wzoru, obwódek i kroju na niej nie ocenisz.
// --osiem: jak --pelne, ale każdy pokaz z suwakiem dostaje osiem równych pozycji (0; 0,14; 0,28; 0,42; 0,56; 0,7; 0,85; 1), bez ruch.json.
//          Dopiero na tej siatce widać martwy początek, pusty koniec i przedmiot, który chowa się w połowie drogi.
//          Pokaz bez suwaka bierze wtedy kroki z ruch.json, więc jedno polecenie obsłuży mieszaną partię.
// --telefon: razem z --osiem, okno 390×844 z dotykiem, osiem zrzutów w jednym rzędzie, w <folder-roboczy>/telefon/slug.jpg.
// --zostaw: nie kasuje pojedynczych zrzutów (_slug-N.jpg), brzeg efektu ocenisz na nich w powiększeniu.
// Dwa uruchomienia naraz: każde z własnym folderem roboczym, inaczej nadpisują sobie plansze (tak samo proba.mjs).
// Plansze ogląda ten, kto prowadzi rozbiórkę, nie ten, kto budował komponent.
//
// Domyślnie pokaz dostaje dwa zrzuty w spoczynku i cztery podczas ruchu myszy. Pokaz, który czeka na kliknięcie,
// przeciąganie albo kółko, opisujesz w ruch.json (x i y w procentach okna, najwyżej 6 zrzutów):
//   { "stos-kart": [["zrzut"], ["ciagnij", 50, 50, 20, 50], ["zrzut"], ["czekaj", 400], ["zrzut"]],
//     "menu": [["mysz", 10, 10], ["klik", 90, 8], ["czekaj", 300], ["zrzut"], ["kolko", 240], ["zrzut"]],
//     "kora": [["suwak", 0.2], ["zrzut"], ["suwak", 0.6], ["zrzut"]],      suwak pokazu (input type=range) na 0 do 1
//     "loader": [["o", 600], ["zrzut"], ["o", 2150], ["zrzut"]] }           czas w ms od załadowania pokazu
//   ["jedz", x0, y0, x1, y1, ms] prowadzi mysz przez zadany czas (efekty zależne od prędkości kursora).
//   ["wdol", x, y] wciska i trzyma przycisk myszy, ["wgore"] go puszcza (pokazy na przytrzymanie).
//   ["klikna", "selektor"] klika środek elementu, ["na", "selektor"] najeżdża na niego: pewniejsze niż procenty, gdy pokaz ma stałe rozmiary w px.
//   ["klip", 0.5, 0.65, 0.8, …] chwile klipu w sekundach na górną część planszy: bez tego idą co 1/6 długości i przy krótkim ruchu wszystkie stoją.
//   ["ciagnij", …] sam robi jeden zrzut w trakcie. Pokaz z wygładzaniem po ["suwak", …] potrzebuje jeszcze ["czekaj", 1500].
// --ruch przyjmuje kilka plików po przecinku (partia A i B).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { argumenty, dlugosc, ffmpeg, koniec, ukosnik, wPrzegladarce, wynik } from "./wspolne.mjs";

const o = argumenty(process.argv.slice(2), ["pelne", "osiem", "telefon", "zostaw"], ["browser", "tylko", "ruch", "timeout"]);
if (o.telefon) o.osiem = true;
if (o.osiem) o.pelne = true; // osiem pozycji suwaka zawsze w pełnym oknie
const [biblioteka, strona, roboczy] = o._;
if (!biblioteka || !strona || !roboczy || !o.browser) koniec("użycie: node porownaj.mjs <biblioteka> <strona> <folder-roboczy> --browser NAZWA [--tylko slug1,slug2] [--ruch ruch.json]");
const ROOT = path.resolve(biblioteka, strona), OUT = path.join(path.resolve(roboczy), o.telefon ? "telefon" : o.pelne ? "pelne" : "porownanie"), [W0, H0] = o.telefon ? [390, 844] : o.pelne ? [1440, 900] : [1100, 690];
const anim = JSON.parse(fs.readFileSync(path.join(ROOT, "animacje.json"), "utf8"));
const ruch = Object.assign({}, ...(o.ruch ? o.ruch.split(",").map((p) => JSON.parse(fs.readFileSync(p.trim(), "utf8"))) : []));
const tylko = o.tylko && o.tylko.split(",").map((s) => s.trim()).filter(Boolean);
const jest = (a) => fs.existsSync(path.join(ROOT, "komponenty", a.komponent + ".demo.html")) && fs.existsSync(path.join(ROOT, "klipy", a.klip + ".mp4"));
const lista = anim.filter((a) => a.komponent && (!tylko || tylko.includes(a.komponent)));
const brak = [...lista.filter((a) => !jest(a)).map((a) => a.komponent), ...(tylko || []).filter((s) => !anim.some((a) => a.komponent === s))];
const robie = lista.filter(jest);
if (!robie.length) koniec("nie ma żadnego komponentu z pokazem i klipem oryginału" + (brak.length ? `: ${brak.join(", ")}` : ""));
fs.mkdirSync(OUT, { recursive: true });
const plik = (a, i) => ukosnik(path.join(OUT, `_${a.komponent}-${i}.jpg`));

const ILE = o.osiem ? 8 : 6;
const osiem = (a) => o.osiem && /<input[^>]*range/i.test(fs.readFileSync(path.join(ROOT, "komponenty", a.komponent + ".demo.html"), "utf8")) && [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.85, 1].flatMap((v) => [["suwak", v], ["czekaj", 1200], ["zrzut"]]);
const zadania = robie.map((a) => ({ slug: a.komponent, url: pathToFileURL(path.join(ROOT, "komponenty", a.komponent + ".demo.html")).href, pliki: Array.from({ length: ILE }, (_, i) => plik(a, i)), ruch: osiem(a) || ruch[a.komponent] || null }));
const kod = `
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: ${W0}, height: ${H0}, deviceScaleFactor: 1, isMobile: ${!!o.telefon}, hasTouch: ${!!o.telefon} });
const W = {}; let errs = [];
page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
for (const z of ${JSON.stringify(zadania)}) {
  errs = []; let n = 0;
  const X = (p) => (p * ${W0}) / 100, Y = (p) => (p * ${H0}) / 100;
  const zrzut = async () => { if (n < ${ILE}) await page.screenshot({ path: z.pliki[n++], type: "jpeg", quality: 85 }); };
  try {
    await page.mouse.move(2, 2);
    await page.goto(z.url, { waitUntil: "load", timeout: 20000 });
    const start = Date.now();
    if (z.ruch) {
      if (z.ruch[0] && z.ruch[0][0] !== "o") await sleep(400);
      for (const [co, ...a] of z.ruch) {
        if (co === "klip") continue; // chwile klipu, czyta je plansza
        else if (co === "zrzut") await zrzut();
        else if (co === "czekaj") await sleep(Math.min(5000, a[0]));
        else if (co === "o") await sleep(Math.max(0, Math.min(20000, a[0]) - (Date.now() - start)));
        else if (co === "suwak") {
          const ok = await page.evaluate((v) => {
            const e = document.querySelector("input[type=range]");
            if (!e) return false;
            const min = Number(e.min || 0), max = Number(e.max || 100);
            e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); // zatrzymuje pętlę pokazu
            e.value = String(min + (max - min) * v);
            e.dispatchEvent(new Event("input", { bubbles: true }));
            return true;
          }, a[0]);
          if (!ok) errs.push("ruch.json: pokaz nie ma suwaka input type=range");
          await sleep(350);
        }
        else if (co === "mysz") await page.mouse.move(X(a[0]), Y(a[1]), { steps: 8 });
        else if (co === "jedz") { const t = Date.now(), ms = Math.max(50, a[4] || 400); await page.mouse.move(X(a[0]), Y(a[1])); for (let q = 0; q < 1; ) { q = Math.min(1, (Date.now() - t) / ms); await page.mouse.move(X(a[0] + (a[2] - a[0]) * q), Y(a[1] + (a[3] - a[1]) * q)); await sleep(8); } }
        else if (co === "klik") await page.mouse.click(X(a[0]), Y(a[1]));
        else if (co === "klikna" || co === "na") {
          const s = await page.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, a[0]);
          if (!s) errs.push("ruch.json: nie ma elementu " + a[0]);
          else if (co === "klikna") await page.mouse.click(s[0], s[1]);
          else await page.mouse.move(s[0], s[1], { steps: 8 });
        }
        else if (co === "wdol") { await page.mouse.move(X(a[0]), Y(a[1]), { steps: 4 }); await page.mouse.down(); }
        else if (co === "wgore") await page.mouse.up();
        else if (co === "kolko") await page.mouse.wheel({ deltaY: a[0] });
        else if (co === "ciagnij") { await page.mouse.move(X(a[0]), Y(a[1])); await page.mouse.down(); await page.mouse.move(X(a[2]), Y(a[3]), { steps: 12 }); await zrzut(); await page.mouse.up(); }
        else errs.push("ruch.json: nieznany krok " + co);
      }
    } else {
      await sleep(500); await zrzut(); await sleep(900); await zrzut();
      for (let k = 0; k < 4; k++) { for (let i = 0; i < 5; i++) await page.mouse.move(X(15 + (k * 5 + i) * 3.6), Y(50 + Math.sin((k * 5 + i) / 3) * 22)); await sleep(160); await zrzut(); }
    }
  } catch (e) { errs.push("pokaz przerwany: " + String(e).slice(0, 200)); }
  W[z.slug] = { zrzutow: n, bledy: errs };
}
await page.close();
console.log("__POROWNANIE__" + JSON.stringify(W));
`;
const r = await wPrzegladarce(kod, { browser: o.browser, timeout: Number(o.timeout) || 300 });
const { dane, tekst } = wynik(r.out, "__POROWNANIE__");
if (tekst) console.log(tekst);
if (!dane) koniec(`pokazy nie dały się sfotografować (kod ${r.kod})`);

const KAFEL = "scale=420:264:force_original_aspect_ratio=decrease,pad=420:264:(ow-iw)/2:(oh-ih)/2:color=0x222222,setsar=1";
const pelna = async (a) => {
  const n = dane[a.komponent].zrzutow;
  if (!n) { dane[a.komponent].bledy.push("pokaz nie dał zrzutu"); return; }
  const wej = Array.from({ length: n }, (_, i) => ["-i", plik(a, i)]).flat();
  await ffmpeg([...wej, "-filter_complex", `concat=n=${n}:v=1:a=0,${o.telefon ? `scale=240:-2,tile=${n}x1:padding=4` : `scale=960:-2,tile=2x${Math.ceil(n / 2)}`}`, "-frames:v", "1", "-q:v", "3", path.join(OUT, a.komponent + ".jpg")]);
};
const plansza = async (a) => {
  const klip = path.join(ROOT, "klipy", a.klip + ".mp4"), sek = await dlugosc(klip), wy = path.join(OUT, `${String(a.nr).padStart(2, "0")}-${a.komponent}.jpg`);
  const n = dane[a.komponent].zrzutow;
  if (!n || !sek) { dane[a.komponent].bledy.push("brak planszy: " + (n ? "klip jest pusty" : "pokaz nie dał zrzutu")); return; }
  // klatki w połowie każdej z sześciu części klipu, a nie od pierwszej (bywa pusta)
  const chwile = ((ruch[a.komponent] || []).find((k) => k[0] === "klip") || []).slice(1).map(Number).filter((s) => s >= 0);
  const wej = Array.from({ length: 6 }, (_, i) => ["-ss", String(chwile.length ? Math.min(chwile[Math.min(i, chwile.length - 1)], Math.max(0, sek - 0.1)) : ((i + 0.5) / 6) * sek), "-i", klip]).flat();
  const nasze = Array.from({ length: 6 }, (_, i) => ["-i", plik(a, Math.min(i, n - 1))]).flat();
  const f = Array.from({ length: 12 }, (_, i) => `[${i}:v]${KAFEL}[k${i}]`).join(";");
  const rzad = (od, w) => Array.from({ length: 3 }, (_, i) => `[k${od + i}]`).join("") + `hstack=3${od === 6 ? ",pad=iw:ih+8:0:8:color=0xE8590C" : ""}[${w}]`; // pomarańczowa linia dzieli oryginał od pokazu
  await ffmpeg([...wej, ...nasze, "-filter_complex", `${f};${rzad(0, "a")};${rzad(3, "b")};${rzad(6, "c")};${rzad(9, "d")};[a][b][c][d]vstack=4`, "-frames:v", "1", "-q:v", "3", wy]);
};
const kolejka = robie.slice();
await Promise.all(Array.from({ length: 4 }, async () => { for (let a; (a = kolejka.shift());) await (o.pelne ? pelna : plansza)(a).catch((e) => dane[a.komponent].bledy.push(e.message)); }));
if (!o.zostaw) for (const a of robie) for (let i = 0; i < ILE; i++) fs.rmSync(plik(a, i), { force: true });

console.log(`Plansze: ${ukosnik(OUT)} (${o.pelne ? "sam pokaz w pełnym oknie" : "nad pomarańczową linią oryginał, pod nią nasz pokaz"})`);
let zle = 0;
for (const a of robie) {
  const d = dane[a.komponent];
  if (d.bledy.length) zle++;
  console.log(`  ${o.pelne ? "" : String(a.nr).padStart(2, "0") + "-"}${a.komponent}.jpg${d.bledy.length ? "  BŁĘDY: " + d.bledy.join(" | ") : ""}`);
}
if (brak.length) console.log("Bez planszy, brakuje pokazu albo klipu: " + brak.join(", "));
process.exit(zle || brak.length ? 1 : 0);
