#!/usr/bin/env node
// Próba końcowa wszystkich pokazów strony: mały pokaz, ramka raportu, telefon, telefon z suwakiem na końcu, ograniczony ruch, brak WebGL,
// a dla pokazów bez suwaka jeszcze stan po kilku sekundach.
//
//   node proba.mjs <biblioteka> <strona> <folder-roboczy> --browser NAZWA [--tylko slug1,slug2] [--timeout 200]
//
// Wynik: <folder-roboczy>/proba/maly.jpg, ramka.jpg, telefon.jpg, telefon-koniec.jpg, spokoj.jpg, bez-webgl.jpg, pozniej.jpg (po jednym arkuszu na próbę, pokazy
// w kolejności wypisanej na końcu) i lista błędów konsoli. Arkusze oglądasz: brak błędu nie znaczy, że pokaz jest czytelny.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { argumenty, ffmpeg, koniec, TU, ukosnik, uruchom, wPrzegladarce, wynik } from "./wspolne.mjs";

const o = argumenty(process.argv.slice(2), [], ["browser", "tylko", "timeout"]);
const [biblioteka, strona, roboczy] = o._;
if (!biblioteka || !strona || !roboczy || !o.browser) koniec("użycie: node proba.mjs <biblioteka> <strona> <folder-roboczy> --browser NAZWA [--tylko slug1,slug2]");
const KOMP = path.resolve(biblioteka, strona, "komponenty"), OUT = path.join(path.resolve(roboczy), "proba");
const tylko = o.tylko && o.tylko.split(",").map((s) => s.trim());
const slugi = fs.readdirSync(KOMP).filter((f) => f.endsWith(".demo.html")).map((f) => f.slice(0, -10)).filter((s) => !tylko || tylko.includes(s)).sort();
if (!slugi.length) koniec("nie ma pokazów w " + KOMP);
fs.mkdirSync(OUT, { recursive: true });
const PROBY = [["maly", 560, 350, ""], ["ramka", 755, 472, ""], ["telefon", 390, 780, ""], ["telefon-koniec", 390, 780, "koniec"], ["spokoj", 1100, 690, "spokoj"], ["bez-webgl", 1100, 690, "bezgl"], ["pozniej", 755, 472, "pozniej"]];
const plik = (s, n) => ukosnik(path.join(OUT, `_${s}-${n}.jpg`));

const partia = (lista) => `
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const W = {};
for (const z of ${JSON.stringify(lista.map((s) => ({ s, url: pathToFileURL(path.join(KOMP, s + ".demo.html")).href, pliki: PROBY.map((p) => plik(s, p[0])) })))}) {
  W[z.s] = [];
  const proby = ${JSON.stringify(PROBY)};
  for (let i = 0; i < proby.length; i++) {
    const [nazwa, w, h, tryb] = proby[i], page = await browser.newPage();
    page.on("pageerror", (e) => W[z.s].push(nazwa + ": " + String(e).slice(0, 180)));
    page.on("console", (m) => { if (m.type() === "error") W[z.s].push(nazwa + ": " + m.text().slice(0, 180)); });
    try {
      const tel = nazwa.startsWith("telefon"); // bez dotyku pokaz z @media (hover:none) pokazywał podpowiedź dla myszy
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: tel, hasTouch: tel });
      if (tryb === "spokoj") await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      if (tryb === "bezgl") await page.evaluateOnNewDocument(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
      await page.goto(z.url, { waitUntil: "load", timeout: 20000 });
      await sleep(1800);
      if (tryb === "koniec") { // jedna chwila po starcie nie pokazuje, czy końcówka mieści się na telefonie
        const jest = await page.evaluate(() => { const s = document.querySelector("input[type=range]"); if (!s) return false;
          s.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); s.value = s.max || 100; s.dispatchEvent(new Event("input", { bubbles: true })); return true; });
        if (!jest) { await page.close(); continue; }
        await sleep(1500);
      }
      if (tryb === "pozniej") { // pokaz, który sam się odtwarza (kurtyna, loader), po 1,8 s stoi jeszcze na ekranie ładowania
        if (await page.evaluate(() => !!document.querySelector("input[type=range]"))) { await page.close(); continue; }
        await sleep(3500);
      }
      await page.screenshot({ path: z.pliki[i], type: "jpeg", quality: 85 });
    } catch (e) { W[z.s].push(nazwa + ": przerwane, " + String(e).slice(0, 160)); }
    await page.close();
  }
}
console.log("__PROBA__" + JSON.stringify(W));
`;
// dwie przeglądarki naraz: przy większej liczbie sceny 3D odbierają sobie kartę graficzną
const wyniki = await Promise.all([0, 1].map(async (i) => {
  const lista = slugi.filter((_, k) => k % 2 === i);
  if (!lista.length) return {};
  const r = await wPrzegladarce(partia(lista), { browser: `${o.browser}-${i + 1}`, timeout: Number(o.timeout) || 200 });
  await uruchom(process.execPath, [path.join(TU, "przegladarka.mjs"), "stop", `${o.browser}-${i + 1}`], { cicho: true }); // inaczej zostają włączone i zjadają pamięć
  const { dane, tekst } = wynik(r.out, "__PROBA__");
  if (tekst) console.log(tekst);
  return dane || Object.fromEntries(lista.map((s) => [s, [`próba przerwana (kod ${r.kod}), zwiększ --timeout`]]));
}));
const W = Object.assign({}, ...wyniki);
for (const [nazwa, w, h] of PROBY) {
  const sa = slugi.filter((s) => fs.existsSync(plik(s, nazwa)));
  if (!sa.length) { fs.rmSync(path.join(OUT, nazwa + ".jpg"), { force: true }); continue; } // stary arkusz udawałby wynik tej próby
  const kw = sa.length <= 2 ? 600 : sa.length <= 4 ? 450 : 300, kh = Math.round((kw * h) / w / 2) * 2, kol = sa.length === 7 || sa.length === 8 ? 4 : Math.min(6, sa.length);
  await ffmpeg([...sa.flatMap((s) => ["-i", plik(s, nazwa)]), "-filter_complex", `concat=n=${sa.length}:v=1:a=0,scale=${kw}:${kh},tile=${kol}x${Math.ceil(sa.length / kol)}:padding=4:color=white`, "-frames:v", "1", "-q:v", "3", path.join(OUT, nazwa + ".jpg")]);
  for (const s of sa) fs.rmSync(plik(s, nazwa), { force: true });
}
console.log(`Arkusze: ${ukosnik(OUT)} (${PROBY.map((p) => p[0]).join(", ")}), kolejność: ${slugi.join(", ")}`);
const zle = slugi.filter((s) => (W[s] || ["brak wyniku"]).length);
for (const s of zle) console.log(`  ${s}: ${(W[s] || ["brak wyniku"]).join(" | ")}`);
if (!zle.length) console.log("Błędów w konsoli: 0");
process.exit(zle.length ? 1 : 0);
