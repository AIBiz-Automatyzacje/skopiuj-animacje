// Wzór scenariusza nagrywającego. Skopiuj do folderu roboczego, dopasuj i sklej z hook.js w jeden plik:
//   cat hook.js scenariusz.js > run.js        (PowerShell: Get-Content hook.js, scenariusz.js | Set-Content run.js)
//   node /sciezka/do/skilla/scripts/przegladarka.mjs run /pelna/sciezka/run.js --browser NAZWA --timeout 150
// hook.js daje: HOOK, sleep(ms), mark(nazwa), marks, T0.
// To ciało funkcji async: bez require/import/process/fs, średniki obowiązkowe, wynik przez console.log(JSON.stringify(...)).

const DIR = "/PELNA/SCIEZKA/folderu-roboczego/"; // surowe nagrania i zrzuty, poza biblioteką (Windows: "C:/Users/…/", ukośniki w prawo)
const URL_STRONY = "https://example.com/";

const page = await browser.getPage("s"); // nazwana strona żyje między uruchomieniami: kolejne etapy dopisujesz w osobnych plikach
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.evaluateOnNewDocument(HOOK); // PRZED goto: przechwytuje shadery, uniformy i liczbę rysowań (window.__cap)

// animacje i przejścia CSS: nazwa, czas, krzywa, opóźnienie, element
const cdp = await page.createCDPSession();
await cdp.send("Animation.enable");
const anims = [];
cdp.on("Animation.animationStarted", (e) => {
  const a = e.animation;
  anims.push({ t: +((Date.now() - T0) / 1000).toFixed(2), name: a.name, type: a.type, dur: a.source && a.source.duration, ease: a.source && a.source.easing, delay: a.source && a.source.delay, node: a.source && a.source.backendNodeId });
});

await page.goto("about:blank");
const rec = await page.screencast({ path: DIR + "a1.webm" }); // ok. 700 MB na minutę: jedno nagranie do 60 s
mark("rec-start");
await page.goto(URL_STRONY, { waitUntil: "domcontentloaded", timeout: 40000 });
mark("loaded");
await sleep(6000); // loader i wejście

mark("mouse-slow");
for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 2; await page.mouse.move(720 + Math.cos(a) * 400, 450 + Math.sin(a) * 250); await sleep(30); }
mark("mouse-fast");
for (let k = 0; k < 4; k++) { await page.mouse.move(150, 200 + k * 120, { steps: 3 }); await page.mouse.move(1300, 260 + k * 120, { steps: 3 }); }

mark("scroll-slow");
for (let i = 0; i < 70; i++) { await page.mouse.wheel({ deltaY: 60 }); await sleep(25); }
await sleep(1500);

mark("rec-stop");
await rec.stop();
await page.screenshot({ path: DIR + "a1-koniec.png" }); // zawsze całe okno, bez clip

const cap = await page.evaluate(() => (window.__cap ? { shaders: window.__cap.shaders.length, programs: window.__cap.programs.length, frames: window.__cap.frames } : null));
const info = await page.evaluate(() => ({ wysokosc: document.documentElement.scrollHeight, gsap: !!window.gsap, three: !!window.__THREE__, skrypty: [...document.scripts].map((s) => s.src).filter(Boolean).slice(0, 30) }));
console.log(JSON.stringify({ marks, cap, info, animCount: anims.length, anims: anims.slice(0, 40) }));
