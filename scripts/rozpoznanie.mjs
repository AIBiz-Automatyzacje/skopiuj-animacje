#!/usr/bin/env node
// Jedno uruchomienie na start rozbiórki: ekran wejścia, biblioteki, skrypty i style strony, płótna,
// shadery, elementy klikalne, podstrony i klatki z całego przewijania.
//
//   node rozpoznanie.mjs <adres> <folder-roboczy> --browser NAZWA [--wejscie plik.js] [--czekaj 6] [--klatek 24] [--timeout 240] [--okno]
//
// Wynik w <folder-roboczy>/rozpoznanie/:
//   ROZPOZNANIE.md   podsumowanie, czytasz je pierwsze
//   plansza.jpg      ekran wejścia i klatki przewijania obok siebie (kolejność w ROZPOZNANIE.md)
//   klatki/          te same zrzuty w pełnym rozmiarze
//   skrypty/, style/ pobrane pliki js i css strony (mapy źródeł tylko wskazane w podsumowaniu), style/_w-dokumencie.css: bloki <style>,
//                    skrypty/_w-dokumencie.js: skrypty wpisane w dokument, pocięte na linie po „;”
//   strona.html      dokument po załadowaniu
//   dane.json        komplet danych, shadery.glsl.txt, kamera.json (gdy strona ma WebGL), shadery.wgsl.txt (WebGPU)
//
// --wejscie: ciało funkcji async z `page`, uruchamiane po załadowaniu, dla stron, które wpuszczają po geście,
//            np. „await kolo(page);” albo „await klik(page, "^enter$"); await sleep(3000);”. Rzeczy z hook.js są dostępne.
import fs from "node:fs";
import path from "node:path";
import { TMP, TU, argumenty, ffmpeg, koniec, ukosnik, wPrzegladarce, wynik, zajmijMiejsce } from "./wspolne.mjs";

const o = argumenty(process.argv.slice(2), ["okno"]);
const [adres, roboczy] = o._;
if (!adres || !roboczy || !o.browser) koniec("użycie: node rozpoznanie.mjs <adres> <folder-roboczy> --browser NAZWA [--wejscie plik.js] [--okno]");
if (!/^(https?|file):\/\//.test(adres)) koniec("adres ma być pełny, z https://");
if (o.wejscie && !fs.existsSync(o.wejscie)) koniec("nie ma pliku " + o.wejscie);
const OUT = path.join(path.resolve(roboczy), "rozpoznanie");
for (const d of ["klatki", "skrypty", "style"]) { fs.rmSync(path.join(OUT, d), { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, d), { recursive: true }); }
const klatek = Math.max(4, Math.min(48, Number(o.klatek) || 24));
const przedrostek = `rozp-${process.pid}-`;

const kod = fs.readFileSync(path.join(TU, "hook.js"), "utf8") + `
const OUT = ${JSON.stringify(ukosnik(OUT) + "/klatki/")}, URL_STRONY = ${JSON.stringify(adres)}, KLATEK = ${klatek};
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.evaluateOnNewDocument(HOOK);
await page.bringToFront(); // karta w tle potrafi utknąć na ekranie ładowania mimo 60 klatek na sekundę (Igloo)
const D = { adres: URL_STRONY, klatki: [], pliki: [], inne: {}, bledy: [] };
const ciala = [];
page.on("response", (r) => {
  const typ = r.request().resourceType(), url = r.url();
  if (/^(data|blob):/.test(url)) return;
  if (typ === "script" || typ === "stylesheet") ciala.push(r.text().then((t) => ({ typ, url, t })).catch(() => ({ typ, url, t: null })));
  else {
    const e = ((url.split(/[?#]/)[0].match(/\\.([a-z0-9]{2,6})$/i) || [])[1] || typ).toLowerCase();
    const x = D.inne[e] || (D.inne[e] = { ile: 0, przyklady: [] });
    x.ile++;
    if (x.przyklady.length < 6) x.przyklady.push(url.slice(0, 180));
  }
});
const cdp = await page.createCDPSession();
await cdp.send("Animation.enable");
const css = {};
cdp.on("Animation.animationStarted", (e) => {
  const a = e.animation, s = a.source || {}, kl = (s.keyframesRule && s.keyframesRule.keyframes) || [];
  const krzywa = [...new Set(kl.map((q) => q.easing).filter(Boolean))].join(", ") || s.easing; // @keyframes trzyma krzywą w klatkach
  const k = [a.type, a.name, s.duration, krzywa, s.delay].join("|");
  (css[k] = css[k] || { typ: a.type, nazwa: a.name, ms: s.duration, krzywa, opoznienie: s.delay, ile: 0 }).ile++;
});
let nr = 0;
// Pozycja przewijania: dokument albo największy przewijany element w środku strony (m0r1m1ch1.com: scrollY stoi, jedzie [data-scroller]).
const poz = () => page.evaluate(() => {
  const S = window.scrollY, H = document.documentElement.scrollHeight - window.innerHeight;
  const e = [...document.querySelectorAll("body, body *")].filter((x) => x.clientHeight > window.innerHeight * 0.6 && x.clientWidth > window.innerWidth * 0.5 && x.scrollHeight > x.clientHeight + 80 && /auto|scroll/.test(getComputedStyle(x).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
  if (!e || H > 80) return { y: S, h: Math.max(0, H) };
  return { y: Math.round(e.scrollTop), h: e.scrollHeight - e.clientHeight, kto: e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(" ")[0] : "") + [...e.attributes].filter((a) => a.name.startsWith("data-")).slice(0, 2).map((a) => "[" + a.name + "]").join("") };
});
const zrzut = async (opis) => {
  const plik = String(nr).padStart(2, "0") + ".jpg";
  try {
    await page.screenshot({ path: OUT + plik, type: "jpeg", quality: 80 });
    D.klatki.push({ plik, opis, y: Math.round((await poz()).y) });
    nr++;
  } catch (e) { D.bledy.push("zrzut " + opis + ": " + String(e).slice(0, 100)); }
};
try {
  const resp = await page.goto(URL_STRONY, { waitUntil: "domcontentloaded", timeout: 45000 }).catch((e) => { D.bledy.push(String(e).slice(0, 160)); return null; });
  D.status = resp ? resp.status() : null;
  // Kontrola „jesteś człowiekiem” albo odmowa: ani jednego kroku dalej, następne wejścia zaostrzają blokadę (follow.art: dziewięć podstron pod rząd z 403).
  await sleep(300);
  if ([401, 403, 429].includes(D.status) || await page.evaluate(() => !!document.querySelector('script[src*="/cdn-cgi/challenge-platform/"][src*="chl"], iframe[src*="challenges.cloudflare.com"], #challenge-form')).catch(() => false)) {
    D.blokada = "strona odmówiła wejścia (status " + D.status + ", tytuł „" + await page.title().catch(() => "") + "”)"; throw new Error(D.blokada);
  }
  await sleep(700); await zrzut("wejście, 0,7 s");
  await sleep(1800); await zrzut("wejście, 2,5 s");
  await sleep(${Math.max(0, (Number(o.czekaj) || 6) - 2.5) * 1000}); await zrzut("po załadowaniu");
  D.baner = await baner(page); if (D.baner) await sleep(800);
  D.bramka = await bramka(page); if (D.bramka) { await sleep(3500); await zrzut("za bramką „" + D.bramka + "”"); }
  ${o.wejscie ? `await (async () => {\n${fs.readFileSync(o.wejscie, "utf8")}\n})(); await sleep(2500); await zrzut("po geście wejścia");` : ""}
  D.strona = await page.evaluate(() => {
    const w = window, V = (f) => { try { return f() || undefined; } catch { return undefined; } };
    const el = (e) => { const r = e.getBoundingClientRect(); return { tag: e.tagName.toLowerCase(), klasa: String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || "").slice(0, 80), tekst: (e.innerText || e.getAttribute("aria-label") || "").trim().replace(/\\s+/g, " ").slice(0, 50), x: Math.round(r.x), y: Math.round(r.y + w.scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
    const widac = (e) => { const r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3; };
    return {
      tytul: document.title, opis: V(() => document.querySelector("meta[name=description]").content), generator: V(() => document.querySelector("meta[name=generator]").content),
      wysokosc: document.documentElement.scrollHeight, overflow: getComputedStyle(document.body).overflowY + " / " + getComputedStyle(document.documentElement).overflowY,
      biblioteki: {
        three: V(() => w.__THREE__ && String(w.__THREE__)), gsap: V(() => (w.gsap && w.gsap.version) || (w.gsapVersions && w.gsapVersions.join(", "))), ScrollTrigger: V(() => !!w.ScrollTrigger),
        lenis: V(() => (w.lenis && (typeof w.lenis.scrollTo === "function" ? "obiekt window.lenis" : "sam znacznik wersji, przewijaj przez window.scrollTo")) || w.lenisVersion || (document.querySelector("html.lenis,.lenis") && "klasa .lenis")), locomotive: V(() => !!document.querySelector("[data-scroll-container]")),
        barba: V(() => !!document.querySelector("[data-barba]")), swiper: V(() => !!(w.Swiper || document.querySelector(".swiper"))), splitting: V(() => !!w.Splitting), howler: V(() => !!w.Howl), jquery: V(() => w.jQuery && w.jQuery.fn.jquery), lottie: V(() => !!(w.lottie || w.bodymovin || document.querySelector("lottie-player,dotlottie-player"))), rive: V(() => !!w.rive), spline: V(() => !!document.querySelector("spline-viewer")),
        webflow: V(() => !!document.querySelector("html[data-wf-site]")), framer: V(() => !!document.querySelector("[data-framer-name]")), next: V(() => !!(w.__NEXT_DATA__ || w.__next_f)), nuxt: V(() => !!(w.__NUXT__ || document.querySelector("#__nuxt"))), astro: V(() => !!document.querySelector("astro-island,[data-astro-cid]")), svelte: V(() => !!document.querySelector("[class*=svelte-]")), react: V(() => !!document.querySelector("#root,#__next")),
      },
      dom: { canvas: document.querySelectorAll("canvas").length, video: [...document.querySelectorAll("video")].slice(0, 12).map((v) => ({ src: (v.currentSrc || v.src).slice(0, 160), ...el(v) })), svg: document.querySelectorAll("svg").length, iframe: document.querySelectorAll("iframe").length },
      klikalne: [...document.querySelectorAll("a,button,[role=button],input,summary")].filter(widac).slice(0, 60).map(el),
      podstrony: [...new Set([...document.querySelectorAll("a[href]")].map((a) => a.href.split("#")[0]))].filter((h) => h.startsWith(location.origin) && h !== location.href.split("#")[0]).slice(0, 30),
      poddomeny: (() => { const d = location.hostname.split(".").slice(-2).join("."); return [...new Set([...document.querySelectorAll("a[href]")].map((a) => a.href.split("#")[0]))].filter((h) => { try { const u = new URL(h); return /^http/.test(u.protocol) && u.origin !== location.origin && (u.hostname === d || u.hostname.endsWith("." + d)); } catch (e) { return false; } }).slice(0, 10); })(),
      sekcje: [...document.querySelectorAll("section,main > *,[data-section],footer")].filter((e) => e.getBoundingClientRect().height > 200).slice(0, 40).map(el),
      przypiete: [...document.querySelectorAll("body *")].filter((e) => /sticky|fixed/.test(getComputedStyle(e).position) && widac(e)).slice(0, 25).map((e) => ({ pozycja: getComputedStyle(e).position, ...el(e) })),
    };
  });
  const dok = await page.evaluate(() => ({ html: document.documentElement.outerHTML.slice(0, 3e6), css: [...document.querySelectorAll("style")].map((s) => s.textContent).filter(Boolean).join("\\n/* ---- kolejny <style> ---- */\\n").slice(0, 3e6), js: [...document.querySelectorAll("script:not([src])")].filter((s) => !s.type || /javascript|module|worker|text\\/plain/i.test(s.type)).map((s) => s.textContent.trim()).filter(Boolean) }));
  await saveFile(${JSON.stringify(przedrostek + "dok.json")}, JSON.stringify(dok));
  // okienko <dialog>, które strona otwiera sama po chwili, blokuje przewijanie i zasłania wszystkie klatki (viralx.in): zamykamy je jak gość, klawiszem Escape
  const okienko = () => page.evaluate(() => { const d = document.querySelector("dialog[open]"); return d ? (d.innerText || "").trim().replace(/\\s+/g, " ").slice(0, 80) || "bez tekstu" : null; });
  const ok1 = await okienko();
  if (ok1) { await page.keyboard.press("Escape"); await sleep(900); const zostalo = await okienko(); D.okienko = "strona sama otworzyła okienko „" + ok1 + "”, " + (zostalo ? "Escape go nie zamknął: zamknij je krzyżykiem przez --wejscie, bo klatki mogą pokazywać tylko okienko" : "rozpoznanie zamknęło je klawiszem Escape. Zrób to samo w nagraniach, wraca przy każdym nowym profilu przeglądarki") + "."; }
  // przewijanie: prawdziwe (dokument) albo udawane (strona liczy zdarzenia kółka)
  await page.mouse.move(720, 450);
  // długie wejście trzyma Lenisa w miejscu (OFF+BRAND ok. 9 s): poczekaj, zanim uznasz przewijanie za zablokowane
  for (let i = 0; i < 30 && await page.evaluate(() => !!document.querySelector(".lenis-stopped")); i++) await sleep(500);
  const y0 = (await poz()).y;
  for (let i = 0; i < 6; i++) { await page.mouse.wheel({ deltaY: 100 }); await sleep(60); }
  await sleep(700);
  let y1 = (await poz()).y;
  // Lenis bywa zatrzymany po wczytaniu (klasa lenis-stopped): próbujemy go ruszyć, inaczej wszystkie klatki są takie same.
  if (y1 <= y0 && await page.evaluate(() => !!document.querySelector(".lenis-stopped"))) {
    const start = await page.evaluate(() => { const l = window.lenis || Object.keys(window).map((k) => { try { return window[k]; } catch (e) { return null; } }).find((x) => { try { return x && typeof x === "object" && ["scrollTo", "raf", "stop", "start"].every((m) => typeof x[m] === "function"); } catch (e) { return false; } }), o = l && typeof l.start === "function" ? l : l && l.current && typeof l.current.start === "function" ? l.current : null; if (o) o.start(); return !!o; });
    for (let i = 0; i < 6; i++) { await page.mouse.wheel({ deltaY: 100 }); await sleep(60); }
    await sleep(700);
    y1 = (await poz()).y;
    D.lenis = y1 > y0 ? "Lenis był zatrzymany (klasa lenis-stopped), rozpoznanie ruszyło go przez start(). Zrób to samo w nagraniach." : "Lenis jest zatrzymany (klasa lenis-stopped)" + (start ? ", start() nie pomógł" : ", a obiektu lenis nie ma w window") + ": strona czeka na gest albo na koniec wejścia, użyj --wejscie albo dłuższego --czekaj.";
  }
  const trasa = await poz();
  D.przewijanie = y1 > y0 ? (trasa.kto ? "prawdziwe, ale przewija się element " + trasa.kto + " (trasa " + trasa.h + " px), nie dokument: w nagraniach czytaj i ustawiaj jego scrollTop" : "prawdziwe (dokument się przewija)") : trasa.kto ? "zablokowane: element " + trasa.kto + " ma trasę " + trasa.h + " px, ale stoi, więc strona pewnie dalej czeka na wejście (powtórz z --czekaj 12 albo --wejscie)" : "udawane albo zablokowane (scrollY stoi, strona może liczyć zdarzenia kółka)";
  const h = trasa.h;
  // Strona z wygładzanym przewijaniem przejeżdża mniej, niż kręci kółko: brakującą drogę rozkładamy na pozostałe klatki.
  let stoi = 0, skutek = 1;
  for (let k = 0; k < KLATEK && stoi < 2; k++) {
    const przed = (await poz()).y;
    const cel = y1 > y0 ? Math.max(300, (h - przed) / (KLATEK - k)) : 900, naKlatke = Math.min(cel / skutek, cel * 4), razy = Math.ceil(naKlatke / 300);
    for (let i = 0; i < razy; i++) { await page.mouse.wheel({ deltaY: naKlatke / razy }); await sleep(40); }
    await sleep(650);
    const po = (await poz()).y;
    if (y1 > y0) { stoi = po <= przed ? stoi + 1 : 0; if (po > przed && po < h - 5) skutek = Math.max(0.25, Math.min(1.5, (skutek + (po - przed) / naKlatke) / 2)); }
    if (!stoi) await zrzut("przewinięcie " + (k + 1));
  }
  D.koniecY = Math.round((await poz()).y);
  D.wysokoscPo = await page.evaluate(() => document.documentElement.scrollHeight);
  D.cap = await page.evaluate(() => window.__cap || null);
  D.rytm = await page.evaluate(() => { const t = (window.__rytm || { t: [] }).t.slice(-600); return t.length > 1 ? +((t.length - 1) / ((t[t.length - 1] - t[0]) / 1000)).toFixed(1) : null; });
} catch (e) { D.bledy.push("przerwane: " + String(e).slice(0, 200)); }
D.css = Object.values(css).sort((a, b) => b.ile - a.ile);
for (const c of await Promise.all(ciala)) {
  if (c.t === null) { D.pliki.push({ typ: c.typ, url: c.url, kb: null }); continue; }
  const nazwa = ${JSON.stringify(przedrostek)} + D.pliki.length + (c.typ === "script" ? ".js" : ".css");
  await saveFile(nazwa, c.t);
  D.pliki.push({ typ: c.typ, url: c.url, kb: +(c.t.length / 1024).toFixed(1), tmp: nazwa });
}
await saveFile(${JSON.stringify(przedrostek + "dane.json")}, JSON.stringify(D));
await page.close();
console.log("__ROZPOZNANIE__" + JSON.stringify({ klatek: D.klatki.length }));
`;

const miejsce = await zajmijMiejsce({ czekaj: 1800 });
const r = await wPrzegladarce(kod, { browser: o.browser, timeout: Number(o.timeout) || 240, okno: o.okno });
miejsce.oddaj();
const { tekst } = wynik(r.out, "__ROZPOZNANIE__");
if (tekst) console.log(tekst);
const surowe = path.join(TMP, przedrostek + "dane.json");
if (!fs.existsSync(surowe)) koniec(`rozpoznanie przerwane (kod ${r.kod}). Zwiększ --timeout albo spróbuj z --okno`);
const D = JSON.parse(fs.readFileSync(surowe, "utf8"));
fs.rmSync(surowe);
if (D.blokada) { console.error("STOP: " + D.blokada + ". Nie otwieraj kolejnych adresów tej strony, nie klikaj kontroli i zgłoś to użytkownikowi."); process.exit(4); }

// ---------- pliki strony: czytelne nazwy, mapy źródeł, ślady bibliotek ----------
const SLADY = [["GSAP", /gsap|GreenSock/], ["ScrollTrigger", /ScrollTrigger/], ["ScrollSmoother", /ScrollSmoother/], ["SplitText", /SplitText/], ["Lenis", /\blenis\b|lenis-/i], ["Locomotive Scroll", /locomotive-scroll|data-scroll-container/], ["three.js", /THREE\.|WebGLRenderer|isBufferGeometry/], ["OGL", /\bogl\b.*Renderer/], ["PixiJS", /PIXI|pixi\.js/], ["Theatre.js", /theatre/i], ["Framer Motion", /framer-motion|useMotionValue/], ["anime.js", /anime\.js|animejs/], ["Matter.js", /Matter\.(Engine|Body)|matter-js/], ["Rapier", /rapier/i], ["Lottie", /lottie|bodymovin/i], ["Rive", /@rive-app|rive\.wasm/], ["Barba", /barba/], ["Swup", /swup/i], ["Swiper", /swiper/i], ["Howler", /Howl\b|howler/], ["React", /react-dom|__reactFiber/], ["Vue", /__vue__|createApp\(/], ["Svelte", /svelte/], ["WebGPU", /navigator\.gpu|createShaderModule/], ["View Transitions", /startViewTransition/]];
const slady = {};
const uzyte = new Set(), bezMapy = [];
for (const p of D.pliki) {
  if (!p.tmp) continue;
  const zrodlo = path.join(TMP, p.tmp), t = fs.readFileSync(zrodlo, "utf8");
  const kat = p.typ === "script" ? "skrypty" : "style", ext = p.typ === "script" ? ".js" : ".css";
  let baza = (p.url.split(/[?#]/)[0].split("/").pop() || "index").replace(/[^A-Za-z0-9._-]/g, "_").replace(/\.(js|mjs|css)$/i, "").slice(0, 60) || "plik";
  let nazwa = baza + ext;
  for (let i = 2; uzyte.has(kat + nazwa.toLowerCase()); i++) nazwa = `${baza}-${i}${ext}`;
  uzyte.add(kat + nazwa.toLowerCase());
  fs.writeFileSync(path.join(OUT, kat, nazwa), t);
  fs.rmSync(zrodlo);
  delete p.tmp;
  p.plik = kat + "/" + nazwa;
  const mapa = t.slice(-400).match(/sourceMappingURL=(\S+)/);
  if (mapa) { try { p.mapaZrodel = mapa[1].startsWith("data:") ? "w pliku" : new URL(mapa[1].replace(/\*\/$/, ""), p.url).href; } catch { /* zły adres */ } }
  else if (p.typ === "script" && /^https?:/.test(p.url)) bezMapy.push(p);
  if (p.typ === "script") for (const [n, re] of SLADY) if (re.test(t)) (slady[n] = slady[n] || []).push(nazwa);
}
D.slady = slady;
// Mapa źródeł bywa wgrana obok skryptu bez wpisu sourceMappingURL. Sprawdzamy najwyżej 8 największych plików z domeny strony.
const domena = (u) => new URL(u).hostname.split(".").slice(-2).join(".");
await Promise.all(bezMapy.filter((p) => domena(p.url) === domena(adres)).sort((a, b) => (b.kb || 0) - (a.kb || 0)).slice(0, 8).map(async (p) => {
  try {
    const plikMapy = p.url.split(/[?#]/)[0] + ".map", r = await fetch(plikMapy, { signal: AbortSignal.timeout(8000) });
    if (!r.ok || !r.body) return;
    const czytnik = r.body.getReader(), { value } = await czytnik.read(); // sam początek: mapy mają po kilka MB
    czytnik.cancel().catch(() => {});
    if (/^\s*\{[\s\S]*"(version|sources|mappings)"/.test(new TextDecoder().decode(value || new Uint8Array()).slice(0, 3000))) p.mapaZrodel = plikMapy + " (bez wpisu w skrypcie, bywa starsza od niego)";
  } catch { /* nie ma mapy */ }
}));

// ---------- dokument, style w <style> i progi szerokości ----------
const dokPlik = path.join(TMP, przedrostek + "dok.json");
if (fs.existsSync(dokPlik)) {
  const d = JSON.parse(fs.readFileSync(dokPlik, "utf8"));
  fs.writeFileSync(path.join(OUT, "strona.html"), d.html);
  if (d.css) fs.writeFileSync(path.join(OUT, "style", "_w-dokumencie.css"), d.css);
  if (d.js && d.js.length) {
    const caly = d.js.join("\n"), tnij = (s) => s.split("\n").map((l) => (l.length > 400 ? l.replace(/;(?=\S)/g, ";\n") : l)).join("\n"); // do czytania, nie do uruchamiania
    fs.writeFileSync(path.join(OUT, "skrypty", "_w-dokumencie.js"), d.js.map((s, i) => `// ################ SKRYPT ${i} w dokumencie ################\n${tnij(s)}`).join("\n") + "\n");
    D.pliki.push({ typ: "script", url: `(w dokumencie, bloków: ${d.js.length})`, kb: +(caly.length / 1024).toFixed(1), plik: "skrypty/_w-dokumencie.js" });
    for (const [n, re] of SLADY) if (re.test(caly)) (slady[n] = slady[n] || []).push("_w-dokumencie.js");
  }
  fs.rmSync(dokPlik);
}
const progi = {};
for (const n of fs.readdirSync(path.join(OUT, "style"))) for (const x of fs.readFileSync(path.join(OUT, "style", n), "utf8").matchAll(/@media[^{]*?(?:max-width\s*:|width\s*<=?)\s*(?:(?:min|max)\(\s*)?([\d.]+)(px|r?em)/g)) {
  const px = Math.round(Number(x[1]) * (x[2] === "px" ? 1 : 16));
  if (px >= 320 && px <= 1100) progi[px] = (progi[px] || 0) + 1;
}
// Style pisane od telefonu w górę mają same `min-width` (shopify.com): układ na telefon kończy się 1 px niżej.
for (const n of fs.readdirSync(path.join(OUT, "style"))) for (const x of fs.readFileSync(path.join(OUT, "style", n), "utf8").matchAll(/@media[^{]*?(?:min-width\s*:|width\s*>=?)\s*(?:(?:min|max)\(\s*)?([\d.]+)(px|r?em)/g)) {
  const px = Math.round(Number(x[1]) * (x[2] === "px" ? 1 : 16)) - 1;
  if (px >= 320 && px <= 1100) progi[px] = (progi[px] || 0) + 1;
}

// ---------- shadery i trasa kamery ----------
const cap = D.cap;
const gpu = (cap && cap.gpu) || { moduly: [], potoki: [] };
if (gpu.moduly.length) fs.writeFileSync(path.join(OUT, "shadery.wgsl.txt"), gpu.moduly.map((g, i) => `// ################ MODUŁ ${i}: do opisania${g.nazwa ? ` („${g.nazwa}”)` : ""} ################\n${g.kod}`).join("\n") + "\n");
if (cap && cap.programs.length) {
  const L = [];
  cap.programs.forEach((p, i) => {
    const u = Object.entries(cap.uniforms).filter(([k]) => k.startsWith(i + ":")).map(([k, v]) => `//   ${k.slice(String(i).length + 1)} = ${JSON.stringify(v.last)}${v.min !== null && JSON.stringify(v.min) !== JSON.stringify(v.max) ? `  (od ${JSON.stringify(v.min)} do ${JSON.stringify(v.max)})` : ""}`);
    L.push(`// ################ PROGRAM ${i}: do opisania (rysowań: ${p.draws}) ################`, ...u);
    for (const s of p.shaders) if (cap.shaders[s]) L.push(`// ----- shader ${s} (${cap.shaders[s].type === "frag" ? "fragment" : "vertex"}) -----`, cap.shaders[s].src);
  });
  fs.writeFileSync(path.join(OUT, "shadery.glsl.txt"), L.join("\n") + "\n");
  if (Object.keys(cap.kamera).length) fs.writeFileSync(path.join(OUT, "kamera.json"), JSON.stringify(cap.kamera));
}
fs.writeFileSync(path.join(OUT, "dane.json"), JSON.stringify({ ...D, cap: cap && { ...cap, shaders: cap.shaders.length, kamera: undefined, gpu: { moduly: gpu.moduly.length, potoki: gpu.potoki } } }, null, 1));

const kol = 6, wier = Math.max(1, Math.ceil(D.klatki.length / kol));
if (D.klatki.length) {
  await ffmpeg(["-framerate", "1", "-i", path.join(OUT, "klatki", "%02d.jpg"), "-vf", `scale=400:-2,tile=${kol}x${wier}:padding=6:color=white`, "-frames:v", "1", "-q:v", "4", path.join(OUT, "plansza.jpg")]).catch((e) => D.bledy.push(e.message));
}

// ---------- podsumowanie ----------
const s = D.strona || {}, bib = Object.entries(s.biblioteki || {}).filter(([, v]) => v);
const m = [`# Rozpoznanie: ${D.adres}`, "", `Status ${D.status}, tytuł „${s.tytul || "?"}”. ${s.opis || ""}`, "",
  `- **Wejście:** baner: ${D.baner || "nie znaleziono"}, bramka: ${D.bramka || "nie znaleziono"}. Obejrzyj pierwsze klatki: jeśli strona dalej czeka na gest, powtórz z --wejscie.`,
  `- **Przewijanie:** ${D.przewijanie || "?"}, wysokość ${s.wysokosc} px${D.wysokoscPo && D.wysokoscPo !== s.wysokosc ? `, po przewinięciu ${D.wysokoscPo} px` : ""}, overflow ${s.overflow}.`,
  `- **Progi wąskiego okna w stylach:** ${Object.entries(progi).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} px (${v})`).join(", ") || "brak"}. Poniżej progu strona bywa zupełnie inna (menu na telefon): obejrzyj ją też w oknie 390 × 844.`,
  `- **Rytm strony:** ${D.rytm || "?"} klatek na sekundę.`,
  `- **Biblioteki widoczne na stronie:** ${bib.map(([k, v]) => k + (v === true ? "" : " " + v)).join(", ") || "żadna"}.`,
  `- **Ślady w skryptach** (nazwa w kodzie nie dowodzi użycia): ${Object.entries(slady).map(([k, v]) => `${k} (${v.slice(0, 2).join(", ")}${v.length > 2 ? ` i ${v.length - 2} innych` : ""})`).join(", ") || "brak"}.`,
  `- **Mapy źródeł:** ${D.pliki.filter((p) => p.mapaZrodel).sort((a, b) => (b.kb || 0) - (a.kb || 0)).slice(0, 6).map((p) => `${p.plik} → ${p.mapaZrodel}`).join(", ") || "brak wskazań"}.`, "",
  "## Płótna, WebGL i WebGPU", ""];
if (cap) {
  m.push(`${cap.plotna.length} płócien (w zwykłym DOM widać ${s.dom ? s.dom.canvas : "?"}), ${cap.programs.length} programów, ${cap.shaders.length} shaderów, workerów: ${cap.workery.length}, shadow DOM: ${cap.shadow}.`);
  if (gpu.moduly.length) m.push(`WebGPU: ${gpu.moduly.length} modułów WGSL (kod w shadery.wgsl.txt), potoki: ${gpu.potoki.filter((p) => p.typ === "rysowanie").length} rysowania, ${gpu.potoki.filter((p) => p.typ !== "rysowanie").length} obliczeń.`);
  for (const p of cap.plotna.slice(0, 12)) m.push(`- ${p.typ}, ${p.w}×${p.h}, ${p.naStronie ? "na stronie" : "poza stroną"}${p.shadowDom ? ", w shadow DOM" : ""}, wątek: ${p.watek}${p.klasa ? `, „${p.klasa}”` : ""}`);
  if (cap.plotna.some((p) => p.watek === "worker")) m.push("- Uwaga: płótno rysuje worker, jego shaderów nie widać. Szukaj ich w skryptach.");
  const top = cap.programs.map((p, i) => ({ i, d: p.draws })).sort((a, b) => b.d - a.d).slice(0, 15).filter((p) => p.d);
  if (top.length) m.push("", "Najczęściej rysujące programy (pełny kod w shadery.glsl.txt):", ...top.map((p) => `- PROGRAM ${p.i}: ${p.d} rysowań, uniformy: ${Object.keys(cap.uniforms).filter((k) => k.startsWith(p.i + ":")).map((k) => k.split(":")[1]).slice(0, 14).join(", ")}`));
}
m.push("", "## Animacje CSS i WAAPI zauważone w czasie wizyty", "", ...(D.css.length ? D.css.slice(0, 25).map((a) => `- ${a.typ} „${a.nazwa || "bez nazwy"}”: ${Math.round(a.ms)} ms, ${a.krzywa}, opóźnienie ${Math.round(a.opoznienie || 0)} ms, ${a.ile} razy`) : ["Brak: ruch robi skrypt albo WebGL."]));
m.push("", "## Klikalne elementy (pozycje w dokumencie)", "", ...(s.klikalne || []).slice(0, 40).map((e) => `- ${e.tag} „${e.tekst}” .${e.klasa.split(" ").slice(0, 3).join(".")} x${e.x} y${e.y} ${e.w}×${e.h}`));
m.push("", "## Sekcje", "", ...(s.sekcje || []).map((e) => `- ${e.tag} .${e.klasa.split(" ").slice(0, 3).join(".")} y${e.y} wysokość ${e.h}: ${e.tekst}`));
m.push("", "## Przypięte elementy", "", ...(s.przypiete || []).map((e) => `- ${e.pozycja} ${e.tag} .${e.klasa.split(" ").slice(0, 3).join(".")} ${e.w}×${e.h}`));
const baza = new URL(adres).pathname.replace(/\/+$/, ""); // podstrony tej samej kampanii miewają osobne, efektowne animacje
const ta = (u) => { try { return baza !== "" && new URL(u).pathname.startsWith(baza + "/") && new URL(u).pathname.length > baza.length + 1; } catch { return false; } };
m.push("", "## Podstrony", "", ...(s.podstrony || []).map((u) => "- " + u + (ta(u) ? " (ten sam początek adresu: obejrzyj też)" : "")), ...(s.poddomeny || []).map((u) => "- " + u + " (inna poddomena, bywa osobną aplikacją z własnymi animacjami)"));
// Podstrony bez odnośnika na stronie: m0r1m1ch1.com trzymał osiem najlepszych animacji pod adresami znanymi tylko z mapy strony.
const mapa = async () => {
  if (!/^https?:/.test(adres)) return [];
  const O = new URL(adres).origin, daj = (u) => fetch(u, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
  const loc = (t) => [...t.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/g)].map((x) => x[1].replace(/&amp;/g, "&")).filter((u) => u.startsWith(O));
  const start = [...new Set([...[...(await daj(O + "/robots.txt")).matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((x) => x[1]), O + "/sitemap.xml", O + "/sitemap-index.xml"])].filter((u) => u.startsWith(O)).slice(0, 4);
  const p1 = (await Promise.all(start.map(daj))).flatMap(loc), xml = [...new Set(p1.filter((u) => /\.xml$/i.test(u)))].slice(0, 5);
  return [...new Set([...p1.filter((u) => !/\.xml$/i.test(u)), ...(await Promise.all(xml.map(daj))).flatMap(loc)])];
};
const bezKoncowki = (u) => u.split("#")[0].replace(/\/+$/, ""), znane = new Set([adres, D.adres, ...(s.podstrony || [])].map(bezKoncowki)), zMapy = (await mapa()).filter((u) => !znane.has(bezKoncowki(u)));
if (zMapy.length) m.push("", "Adresy z mapy strony (sitemap), do których nie ma odnośnika na stronie startowej:", "", ...zMapy.slice(0, 40).map((u) => "- " + u + (ta(u) ? " (ten sam początek adresu: obejrzyj też)" : "")), ...(zMapy.length > 40 ? [`- i ${zMapy.length - 40} innych`] : []));
m.push("", "## Pobrane pliki", "", ...D.pliki.slice().sort((a, b) => (b.kb || 0) - (a.kb || 0)).slice(0, 40).map((p) => `- ${p.plik || "nie pobrano"} (${p.kb === null ? "?" : p.kb + " kB"}) ${p.url.slice(0, 140)}`));
m.push("", "Inne zasoby: " + (Object.entries(D.inne).map(([k, v]) => `${k} × ${v.ile}`).join(", ") || "brak") + " (adresy w dane.json).");
const gify = Object.entries(D.inne).filter(([k]) => /gif/i.test(k)).flatMap(([, v]) => v.przyklady || []), ileGif = Object.entries(D.inne).filter(([k]) => /gif/i.test(k)).reduce((a, [, v]) => a + v.ile, 0);
if (ileGif) m.push(`**Pliki GIF: ${ileGif}.** To one bywają animacją (litery w menu, logo). Pobierz je i rozłóż na klatki filtrem tile: ${gify.slice(0, 6).join(" ")}`);
m.push("", `## Klatki na planszy (${kol} w wierszu)`, "", ...D.klatki.map((k, i) => `${i + 1}. ${k.plik}: ${k.opis}, y=${k.y}`));
if (/^prawdziwe/.test(D.przewijanie || "") && D.koniecY < (D.wysokoscPo || 0) - 1800) m.push("", `**Uwaga: klatki nie dojechały do końca strony** (y=${D.koniecY} z ${D.wysokoscPo}). Resztę obejrzyj osobno albo zwiększ --klatek.`);
if (D.lenis) m.push("", `**Uwaga: ${D.lenis}**`);
if (D.okienko) m.push("", `**Uwaga: ${D.okienko}**`);
if (D.bledy.length) m.push("", "## Błędy", "", ...D.bledy.map((b) => "- " + b));
fs.writeFileSync(path.join(OUT, "ROZPOZNANIE.md"), m.join("\n") + "\n");
console.log(`Gotowe: ${ukosnik(path.join(OUT, "ROZPOZNANIE.md"))} (klatek ${D.klatki.length}, skryptów i stylów ${D.pliki.length}, programów WebGL ${cap ? cap.programs.length : 0}, modułów WebGPU ${gpu.moduly.length}${D.bledy.length ? ", błędów " + D.bledy.length : ""})`);
