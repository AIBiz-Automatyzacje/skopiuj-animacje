#!/usr/bin/env node
// Nagrywa scenariusz na stronie i od razu zamienia go na mp4.
//
//   node nagraj.mjs <scenariusz.js> <wynik.mp4> --browser NAZWA [--timeout 150] [--okno] [--czekaj 1800]
//
// Co robi za Ciebie:
//   1. czeka na wolne miejsce w kolejce wspólnej dla wszystkich sesji (naraz najwyżej dwa nagrania),
//   2. dokleja hook.js i obiekt `nagranie`, uruchamia scenariusz przez przegladarka.mjs,
//   3. zamienia webm (ok. 700 MB na minutę) na mp4 i kasuje webm,
//   4. sprawdza płynność: klatki strony na sekundę, najdłuższy zacięty moment, wykonane kroki ruchu.
// Kod wyjścia: 0 dobre nagranie, 3 poszarpane (mp4 zostaje, ale nagraj fragment jeszcze raz), 1 błąd, 75 kolejka zajęta.
//
// Scenariusz (wzór: scenariusz-wzor.js) to ciało funkcji async. Oprócz rzeczy z hook.js ma obiekt `nagranie`:
//   await nagranie.start(page)                         początek filmu (najwyżej 75 s)
//   await nagranie.przewijaj(page, { dy, kroki, ms })  kółko myszy, krok co `ms`
//   await nagranie.mysz(page, [[x, y], …], ms)         ruch po punktach
//   await nagranie.stop()                              koniec filmu
import fs from "node:fs";
import path from "node:path";
import { TU, argumenty, dlugosc, ffmpeg, koniec, uruchom, ukosnik, wPrzegladarce, wynik, zajmijMiejsce } from "./wspolne.mjs";

const o = argumenty(process.argv.slice(2), ["okno"]);
const [scenariusz, wyjscie] = o._;
if (!scenariusz || !wyjscie || !o.browser) koniec("użycie: node nagraj.mjs <scenariusz.js> <wynik.mp4> --browser NAZWA [--timeout 150] [--okno]");
if (!fs.existsSync(scenariusz)) koniec("nie ma pliku scenariusza: " + scenariusz);
if (!/\.mp4$/i.test(wyjscie)) koniec("wynik ma mieć rozszerzenie .mp4");
const mp4 = path.resolve(wyjscie), webm = mp4.replace(/\.mp4$/i, ".webm");
fs.mkdirSync(path.dirname(mp4), { recursive: true });

const WSTEP = `
const nagranie = (() => {
  const S = { plan: 0, kroki: 0, od: 0, do: 0, rytm: [], url: "" };
  let rec = null, strona = null, limit = null, ruch = null;
  const krok = async (n, ms, f) => { // stały rytm: opóźniony krok nie przesuwa następnych, a spóźnienie ponad 3x kończy ruch
    const t = Date.now();
    S.plan += n;
    for (let i = 0; i < n; i++) {
      if (Date.now() - t > n * Math.max(ms, 16) * 3) break;
      await f(i);
      S.kroki++;
      const czekaj = t + (i + 1) * ms - Date.now();
      if (czekaj > 0) await sleep(czekaj);
    }
  };
  return {
    stan: S,
    async start(page) {
      if (rec) return;
      strona = page;
      await page.bringToFront(); // karta w tle ma wstrzymane klatki i film zaczyna się od loadera
      rec = await page.screencast({ path: ${JSON.stringify(ukosnik(webm))} });
      S.od = Date.now();
      limit = setTimeout(() => { S.uciete = true; this.stop().catch(() => {}); }, 75000);
      mark("nagranie-start");
    },
    async przewijaj(page, { dy = 60, kroki = 60, ms = 33 } = {}) { await krok(kroki, ms, () => page.mouse.wheel({ deltaY: dy })); },
    async mysz(page, punkty, ms = 33) { await krok(punkty.length, ms, (i) => page.mouse.move(punkty[i][0], punkty[i][1])); },
    async stop() {
      if (!rec) return;
      const r = rec; rec = null;
      clearTimeout(limit);
      S.do = Date.now();
      mark("nagranie-stop");
      S.rytm = await strona.evaluate((od) => (window.__rytm ? window.__rytm.t.filter((t) => t >= od) : []), S.od).catch(() => []);
      S.url = strona.url();
      await r.stop();
    },
  };
})();
try {
`;
const FINAL = `
} finally {
  await nagranie.stop();
  const { rytm, ...n } = nagranie.stan;
  let przerwa = 0;
  for (let i = 1; i < rytm.length; i++) przerwa = Math.max(przerwa, rytm[i] - rytm[i - 1]);
  const s = rytm.length > 1 ? (rytm[rytm.length - 1] - rytm[0]) / 1000 : 0;
  console.log("__NAGRANIE__" + JSON.stringify({ ...n, sekundyScenariusza: +((n.do - n.od) / 1000).toFixed(1), fps: s ? +((rytm.length - 1) / s).toFixed(1) : null, najdluzszaPrzerwaMs: przerwa, marks }));
}
`;

const kod = fs.readFileSync(path.join(TU, "hook.js"), "utf8") + WSTEP + fs.readFileSync(scenariusz, "utf8") + FINAL;
const miejsce = await zajmijMiejsce({ czekaj: Number(o.czekaj) || 1800 });
fs.rmSync(webm, { force: true });
const r = await wPrzegladarce(kod, { browser: o.browser, timeout: Number(o.timeout) || 150, okno: o.okno });
const { dane, tekst } = wynik(r.out, "__NAGRANIE__");
if (tekst) console.log(tekst);
if (!fs.existsSync(webm) || !fs.statSync(webm).size) {
  fs.rmSync(webm, { force: true });
  koniec(r.kod ? `scenariusz przerwany (kod ${r.kod}), nagrania nie ma` : dane && dane.do ? "nagranie puste: na stronie nic się nie ruszało. Dołóż w rogu, poza kadrem klipu, migający punkt 2×2 px i nagraj jeszcze raz" : "scenariusz nie wywołał nagranie.start(page), nagrania nie ma");
}
try {
  await ffmpeg(["-i", webm, "-c:v", "libx264", "-crf", "20", "-preset", "fast", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-movflags", "+faststart", "-an", mp4]);
} catch (e) { koniec(e.message + `. Surowe nagranie zostało: ${webm}`); }
fs.rmSync(webm, { force: true });

// Klatki filmu różniące się od poprzedniej (progi czułe na cienkie linie i małe przedmioty, domyślne liczyły je jako bezruch): mało przy ciągłym ruchu oznacza, że nagranie nie nadążało.
const dec = await uruchom("ffmpeg", ["-hide_banner", "-nostdin", "-i", mp4, "-vf", "scale=720:-2,mpdecimate=hi=192:lo=96:frac=0.004", "-an", "-f", "null", "-"], { cicho: true });
const rozne = Number((dec.err.match(/frame=\s*(\d+)/g) || []).pop()?.replace(/\D/g, "")) || 0;
miejsce.oddaj();
const sek = await dlugosc(mp4);
const powody = [];
if (r.kod) powody.push(`scenariusz przerwany (kod ${r.kod})`);
if (dane) {
  if (dane.uciete) powody.push("film ucięty na 75 s, podziel scenariusz");
  if (dane.fps === null) powody.push("brak pomiaru klatek: przed goto dodaj page.evaluateOnNewDocument(HOOK)");
  if (dane.sekundyScenariusza - sek > 5) powody.push(`plik ma ${sek.toFixed(0)} s zamiast ${dane.sekundyScenariusza} s, końcówka przepadła: podziel scenariusz na odcinki do 40 s`);
  if (dane.fps !== null && dane.fps < 20) powody.push(`strona rysowała ${dane.fps} klatek na sekundę (potrzeba co najmniej 20)`);
  if (dane.plan && dane.kroki < dane.plan * 0.8) powody.push(`wykonane kroki ruchu: ${dane.kroki} z ${dane.plan}`);
}
// Płynna strona nie znaczy płynny film: obciążony komputer (render obok) dawał 60 kl./s na stronie i 4 do 10 różnych klatek w pliku.
const uwagi = [], wFilmie = sek ? rozne / sek : 0;
if (dane && dane.plan && wFilmie < 12) uwagi.push(`tylko ${wFilmie.toFixed(1)} różnych klatek na sekundę: przy ruchu z przerwami to normalne, przy ciągłym film jest poszarpany (odczekaj, aż komputer odpocznie, i nagraj jeszcze raz)`);
if (dane && sek > dane.sekundyScenariusza * 1.1) uwagi.push(`film jest dłuższy od scenariusza (${sek.toFixed(1)} s zamiast ${dane.sekundyScenariusza} s): nie mierz na nim czasów animacji, a klip przyspiesz o ${(sek / dane.sekundyScenariusza).toFixed(2)}`);
console.log(JSON.stringify({ plik: ukosnik(mp4), sekundy: +sek.toFixed(1), mb: +(fs.statSync(mp4).size / 1048576).toFixed(1), rozneKlatki: rozne,
  rozneNaSekunde: sek ? +(rozne / sek).toFixed(1) : 0, ...(dane || {}), kolejkaSekund: miejsce.czekal, plynne: !powody.length, ...(powody.length ? { powody } : {}), ...(uwagi.length ? { uwagi } : {}) }));
process.exit(powody.length ? 3 : 0);
