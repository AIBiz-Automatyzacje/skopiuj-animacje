#!/usr/bin/env node
// Uruchamia skrypty sterujące przeglądarką tak samo na macOS, Linuksie i Windowsie.
//
//   node przegladarka.mjs run <skrypt.js> [--browser NAZWA] [--timeout SEKUNDY] [--okno]
//   node przegladarka.mjs stop [NAZWA]
//   node przegladarka.mjs sprawdz
//
// Skrypt to ciało funkcji async z obiektami Puppeteera: `const page = await browser.getPage("nazwa")`,
// dalej zwykłe `page.goto`, `page.evaluate`, `page.screencast`, `page.screenshot`, `page.createCDPSession`.
// Nazwana strona żyje między uruchomieniami, więc długi scenariusz dzieli się na etapy.
// Dostępne też: saveFile(nazwa, dane) i readFile(nazwa) w folderze ~/.dev-browser/v1/tmp/.
//
// Dwa silniki za jedną komendą:
//   - macOS i Linux z zainstalowanym CLI `dev-browser`: skrypt wykonuje dev-browser,
//   - Windows (dev-browser go nie obsługuje) albo brak dev-browser: silnik wbudowany na puppeteer-core,
//     który steruje zainstalowanym Chrome albo Edge. Wymusisz go zmienną SKOPIUJ_SILNIK=wbudowany.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const HOME = os.homedir();
const BASE = process.env.SKOPIUJ_DOM || path.join(HOME, ".skopiuj-animacje"); // puppeteer-core i profile przeglądarek
const TMP = path.join(HOME, ".dev-browser", "v1", "tmp"); // ten sam folder plików co w dev-browser
const WIN = process.platform === "win32";

function fail(msg, code = 1) { console.error("Błąd: " + msg); process.exit(code); }

function parse(argv) {
  const o = { cmd: argv[0], rest: [], browser: "default", timeout: 30, headless: true };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--browser" || a === "-b") o.browser = argv[++i];
    else if (a === "--timeout" || a === "-t") o.timeout = Number(argv[++i]);
    else if (a === "--okno") o.headless = false;
    else if (a === "--headless") o.headless = true;
    else o.rest.push(a);
  }
  if (!/^[A-Za-z0-9._-]+$/.test(o.browser || "")) fail("nazwa przeglądarki może zawierać tylko litery, cyfry, kropkę, myślnik i podkreślnik");
  return o;
}

function hasDevBrowser() {
  if (WIN) return false;
  const r = spawnSync("dev-browser", ["--version"], { encoding: "utf8" });
  return r.status === 0;
}
const builtin = () => process.env.SKOPIUJ_SILNIK === "wbudowany" || !hasDevBrowser();

// ---------- silnik dev-browser (macOS, Linux) ----------
function viaDevBrowser(o) {
  const args = o.cmd === "stop"
    ? ["stop", ...(o.rest[0] ? [o.rest[0]] : [])]
    : [...(o.headless ? ["--headless"] : []), "--browser", o.browser, "--timeout", String(o.timeout), "run", path.resolve(o.rest[0])];
  const child = spawn("dev-browser", args, { stdio: "inherit" });
  child.on("exit", (code) => process.exit(code == null ? 1 : code));
}

// ---------- silnik wbudowany (Windows i wszędzie tam, gdzie nie ma dev-browser) ----------
function loadPuppeteer() {
  try { return createRequire(path.join(BASE, "x.js"))("puppeteer-core"); }
  catch { fail(`brak biblioteki puppeteer-core w ${BASE}. Uruchom init skilla albo: npm install --prefix "${BASE}" puppeteer-core`); }
}

function findChrome() {
  const env = process.env.SKOPIUJ_CHROME;
  if (env) return fs.existsSync(env) ? env : fail(`SKOPIUJ_CHROME wskazuje plik, którego nie ma: ${env}`);
  const list = [];
  if (WIN) {
    for (const root of [process.env["ProgramFiles"], process.env["ProgramFiles(x86)"], process.env["LocalAppData"]].filter(Boolean)) {
      list.push(path.join(root, "Google", "Chrome", "Application", "chrome.exe"));
    }
    for (const root of [process.env["ProgramFiles(x86)"], process.env["ProgramFiles"]].filter(Boolean)) {
      list.push(path.join(root, "Microsoft", "Edge", "Application", "msedge.exe"));
    }
  } else if (process.platform === "darwin") {
    list.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", path.join(HOME, "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"));
  } else {
    for (const bin of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"]) {
      const r = spawnSync("which", [bin], { encoding: "utf8" });
      if (r.status === 0 && r.stdout.trim()) list.push(r.stdout.trim());
    }
  }
  return list.find((p) => fs.existsSync(p)) || null;
}

const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function targetId(page) {
  const s = await page.createCDPSession();
  try { return (await s.send("Target.getTargetInfo")).targetInfo.targetId; } finally { await s.detach().catch(() => {}); }
}

async function openBrowser(name, headless) {
  const puppeteer = loadPuppeteer();
  const dir = path.join(BASE, "przegladarki", name + (headless ? "" : "-okno"));
  const statePath = path.join(dir, "stan.json");
  let state = readJson(statePath);
  const viewport = { width: 1280, height: 720 };
  if (state && state.ws) {
    try { return { browser: await puppeteer.connect({ browserWSEndpoint: state.ws, defaultViewport: viewport }), state, statePath }; }
    catch { state = null; }
  }
  const chrome = findChrome();
  if (!chrome) fail("nie znalazłem Chrome ani Edge. Zainstaluj Google Chrome albo ustaw SKOPIUJ_CHROME na ścieżkę do przeglądarki.");
  const profile = path.join(dir, "profil");
  fs.mkdirSync(profile, { recursive: true });
  const portFile = path.join(profile, "DevToolsActivePort");
  try { fs.unlinkSync(portFile); } catch { /* nie było */ }
  const args = ["--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
    "--window-size=1440,900", ...(headless ? ["--headless=new"] : []), ...(process.platform === "linux" ? ["--no-sandbox"] : []), "about:blank"];
  const child = spawn(chrome, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  let ws = null;
  for (let i = 0; i < 100 && !ws; i++) { // do 20 s na start przeglądarki
    await sleep(200);
    try {
      const [port, wsPath] = fs.readFileSync(portFile, "utf8").trim().split(/\r?\n/);
      if (port && wsPath) ws = `ws://127.0.0.1:${port}${wsPath}`;
    } catch { /* jeszcze nie ma */ }
  }
  if (!ws) fail(`przeglądarka nie wystartowała w 20 s (${chrome})`);
  state = { ws, pid: child.pid, chrome, pages: {} };
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
  return { browser: await puppeteer.connect({ browserWSEndpoint: ws, defaultViewport: viewport }), state, statePath };
}

async function runBuiltin(o) {
  const file = o.rest[0];
  if (!file || !fs.existsSync(file)) fail("podaj istniejący plik skryptu: node przegladarka.mjs run <skrypt.js>");
  const code = fs.readFileSync(file, "utf8");
  const { browser, state, statePath } = await openBrowser(o.browser, o.headless);
  const api = {
    async getPage(name) {
      const pages = await browser.pages();
      for (const p of pages) { if (state.pages[name] && (await targetId(p).catch(() => null)) === state.pages[name]) return p; }
      const page = await browser.newPage();
      state.pages[name] = await targetId(page);
      fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
      return page;
    },
    async newPage() { return browser.newPage(); },
  };
  fs.mkdirSync(TMP, { recursive: true });
  const safe = (name) => (/^[A-Za-z0-9._-]+$/.test(name) ? path.join(TMP, name) : fail("saveFile i readFile przyjmują samą nazwę pliku, bez folderów"));
  const saveFile = async (name, data) => { const p = safe(name); fs.writeFileSync(p, data); return p; };
  const readFile = async (name) => fs.readFileSync(safe(name), "utf8");
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  let exit = 0, timer;
  try {
    const fn = new AsyncFunction("browser", "saveFile", "readFile", code);
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error(`przekroczony czas ${o.timeout} s`), { code: 124 })), o.timeout * 1000); });
    const result = await Promise.race([fn(api, saveFile, readFile), timeout]);
    if (result !== undefined) console.log(typeof result === "string" ? result : JSON.stringify(result, null, 2));
  } catch (e) {
    console.error((e && e.name ? e.name + ": " : "") + (e && e.message ? e.message : String(e)));
    exit = e && e.code === 124 ? 124 : 1;
  } finally {
    clearTimeout(timer);
    await browser.disconnect().catch(() => {});
  }
  process.exit(exit);
}

async function stopBuiltin(o) {
  const root = path.join(BASE, "przegladarki");
  const names = o.rest[0] ? [o.rest[0], o.rest[0] + "-okno"] : (fs.existsSync(root) ? fs.readdirSync(root) : []);
  const puppeteer = loadPuppeteer();
  for (const name of names) {
    const statePath = path.join(root, name, "stan.json");
    const state = readJson(statePath);
    if (!state) continue;
    try { const b = await puppeteer.connect({ browserWSEndpoint: state.ws }); await b.close(); }
    catch { try { process.kill(state.pid); } catch { /* już nie działa */ } }
    try { fs.unlinkSync(statePath); } catch { /* nie było */ }
    console.log("zatrzymano " + name);
  }
  process.exit(0);
}

function check() {
  if (!builtin()) {
    const v = spawnSync("dev-browser", ["--version"], { encoding: "utf8" }).stdout.trim();
    console.log(`silnik: dev-browser (${v})`);
    return process.exit(0);
  }
  const chrome = findChrome();
  let pv = null;
  try { pv = createRequire(path.join(BASE, "x.js"))("puppeteer-core/package.json").version; } catch { /* brak */ }
  console.log(`silnik: wbudowany | przeglądarka: ${chrome || "BRAK"} | puppeteer-core: ${pv || "BRAK"}`);
  process.exit(chrome && pv ? 0 : 1);
}

const o = parse(process.argv.slice(2));
if (o.cmd === "sprawdz") check();
else if (o.cmd === "run" || o.cmd === "stop") {
  if (!builtin()) viaDevBrowser(o);
  else if (o.cmd === "run") runBuiltin(o);
  else stopBuiltin(o);
} else {
  console.log("Użycie:\n  node przegladarka.mjs run <skrypt.js> [--browser NAZWA] [--timeout SEKUNDY] [--okno]\n  node przegladarka.mjs stop [NAZWA]\n  node przegladarka.mjs sprawdz");
  process.exit(o.cmd ? 1 : 0);
}
