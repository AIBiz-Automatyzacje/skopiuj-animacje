// Wspólne części skryptów nagraj.mjs, rozpoznanie.mjs i porownaj.mjs: kolejka nagrań,
// uruchamianie skryptu w przeglądarce (zawsze przez przegladarka.mjs) i ffmpeg.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TU = path.dirname(fileURLToPath(import.meta.url));
export const TMP = path.join(os.homedir(), ".dev-browser", "v1", "tmp"); // tu trafia saveFile() ze skryptów
const KOLEJKA = path.join(process.env.SKOPIUJ_DOM || path.join(os.homedir(), ".skopiuj-animacje"), "kolejka");
const NAJWYZEJ = Math.max(1, Number(process.env.SKOPIUJ_NAGRAN) || 2);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const ukosnik = (p) => p.replace(/\\/g, "/"); // ścieżki w skryptach przeglądarki zawsze z ukośnikiem w prawo

export function koniec(msg, kod = 1) { console.error("Błąd: " + msg); process.exit(kod); }

/** Argumenty: pozycyjne i --nazwa wartość. `flagi` to nazwy bez wartości. */
export function argumenty(argv, flagi = [], znane = null) { // znane: lista opcji z wartością; literówka w --tylko po cichu uruchamiała wszystkie pokazy
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) o._.push(a);
    else if (flagi.includes(a.slice(2))) o[a.slice(2)] = true;
    else {
      if (znane && !znane.includes(a.slice(2))) koniec(`nieznana opcja ${a}, znane: ${[...znane, ...flagi].map((z) => "--" + z).join(", ")}`);
      if (argv[i + 1] === undefined) koniec(`po ${a} brakuje wartości`);
      o[a.slice(2)] = argv[++i];
    }
  }
  return o;
}

export function uruchom(cmd, args, { cicho = false } = {}) {
  return new Promise((res) => {
    let out = "", err = "";
    const p = spawn(cmd, args, { windowsHide: true });
    p.stdout.setEncoding("utf8"); p.stderr.setEncoding("utf8");
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; if (!cicho) process.stderr.write(d); });
    p.on("error", (e) => res({ kod: 127, out, err: err + String(e.message) }));
    p.on("close", (kod) => res({ kod: kod == null ? 1 : kod, out, err }));
  });
}

export async function ffmpeg(args) {
  const r = await uruchom("ffmpeg", ["-v", "error", "-y", "-nostdin", ...args], { cicho: true });
  if (r.kod) throw new Error("ffmpeg: " + (r.err.trim().split("\n").pop() || "kod " + r.kod));
}

/** Długość filmu w sekundach (0, gdy pliku nie da się odczytać). */
export async function dlugosc(plik) {
  const r = await uruchom("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", plik], { cicho: true });
  return Number(r.out.trim()) || 0;
}

/** Wykonuje kod w przeglądarce i oddaje { kod, out, err }. */
export async function wPrzegladarce(kod, { browser, timeout, okno }) {
  const plik = path.join(os.tmpdir(), `skopiuj-${process.pid}-${Date.now()}.js`);
  fs.writeFileSync(plik, kod);
  try {
    return await uruchom(process.execPath, [path.join(TU, "przegladarka.mjs"), "run", plik, "--browser", browser,
      "--timeout", String(timeout), ...(okno ? ["--okno"] : [])]);
  } finally { fs.rmSync(plik, { force: true }); }
}

/** Z wyjścia skryptu wyciąga linię `ZNAK{json}`, resztę oddaje jako tekst. */
export function wynik(out, znak) {
  let dane = null;
  const reszta = out.split("\n").filter((l) => {
    if (!l.startsWith(znak)) return true;
    try { dane = JSON.parse(l.slice(znak.length)); } catch { /* ucięta linia */ }
    return false;
  });
  return { dane, tekst: reszta.join("\n").trim() };
}

// ---------- kolejka: najwyżej dwa nagrania naraz na całym komputerze ----------
// Przy trzech i więcej strona nie nadąża rysować i na filmie zostaje kilka klatek zamiast ruchu.
// Miejsce to plik w ~/.skopiuj-animacje/kolejka/, wspólny dla wszystkich sesji asystenta.
const zyje = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
function martwy(plik) {
  try {
    const pid = Number(fs.readFileSync(plik, "utf8"));
    const wiek = Date.now() - fs.statSync(plik).mtimeMs;
    if (!pid) return wiek > 10000; // plik właśnie powstaje
    return !zyje(pid) || wiek > 15 * 60000;
  } catch { return false; }
}

export async function zajmijMiejsce({ czekaj = 1800 } = {}) {
  fs.mkdirSync(KOLEJKA, { recursive: true });
  const bilet = path.join(KOLEJKA, `czeka-${String(Date.now()).padStart(14, "0")}-${process.pid}`);
  fs.writeFileSync(bilet, String(process.pid));
  let miejsce = null;
  const oddaj = () => {
    clearInterval(puls);
    fs.rmSync(bilet, { force: true });
    if (miejsce) fs.rmSync(miejsce, { force: true });
    miejsce = null;
  };
  const puls = setInterval(() => {
    const t = new Date();
    for (const p of [bilet, miejsce]) { try { if (p) fs.utimesSync(p, t, t); } catch { /* już oddane */ } }
  }, 5000);
  puls.unref();
  process.on("exit", oddaj);
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit(130));
  const start = Date.now();
  let info = 0;
  for (;;) {
    const czekaja = fs.readdirSync(KOLEJKA).filter((n) => n.startsWith("czeka-")).sort()
      .filter((n) => { const p = path.join(KOLEJKA, n); if (martwy(p)) { fs.rmSync(p, { force: true }); return false; } return true; });
    if (czekaja[0] === path.basename(bilet)) {
      for (let i = 1; i <= NAJWYZEJ && !miejsce; i++) {
        const p = path.join(KOLEJKA, `miejsce-${i}`);
        if (fs.existsSync(p) && martwy(p)) fs.rmSync(p, { force: true });
        try { fs.writeFileSync(p, String(process.pid), { flag: "wx" }); miejsce = p; } catch (e) { if (e.code !== "EEXIST" && e.code !== "EPERM" && e.code !== "EBUSY") throw e; }
      }
      if (miejsce) { fs.rmSync(bilet, { force: true }); return { oddaj, czekal: Math.round((Date.now() - start) / 1000) }; }
    }
    if (Date.now() - start > czekaj * 1000) koniec(`kolejka nagrań zajęta dłużej niż ${czekaj} s (${KOLEJKA})`, 75);
    if (Date.now() - info > 30000) { info = Date.now(); console.error(`Czekam na miejsce w kolejce nagrań (naraz najwyżej ${NAJWYZEJ}), przede mną: ${Math.max(0, czekaja.indexOf(path.basename(bilet)))}`); }
    await sleep(400);
  }
}
