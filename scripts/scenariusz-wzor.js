// Wzór scenariusza nagrania. Skopiuj do folderu roboczego, dopasuj i uruchom:
//   node SKILL/scripts/nagraj.mjs /pelna/sciezka/a1.js /pelna/sciezka/a1.mp4 --browser NAZWA
// nagraj.mjs dokleja hook.js (HOOK, sleep, mark, klik, baner, bramka, kolo) i obiekt `nagranie`, pilnuje kolejki,
// robi mp4 i ocenia płynność. To ciało funkcji async: bez require/import/process/fs, średniki obowiązkowe,
// wynik przez console.log(JSON.stringify(...)).

const URL_STRONY = "https://example.com/";

const page = await browser.getPage("s"); // nazwana strona żyje między uruchomieniami: następny scenariusz może ruszyć stąd, gdzie ten skończył
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.evaluateOnNewDocument(HOOK); // PRZED goto i raz na stronę: shadery, uniformy, macierze, płótna (window.__cap) i rytm klatek

// animacje i przejścia CSS: nazwa, czas, krzywa, opóźnienie, element
const cdp = await page.createCDPSession();
await cdp.send("Animation.enable");
const anims = [];
cdp.on("Animation.animationStarted", (e) => {
  const a = e.animation;
  anims.push({ t: +((Date.now() - T0) / 1000).toFixed(2), name: a.name, type: a.type, dur: a.source && a.source.duration, ease: a.source && a.source.easing, delay: a.source && a.source.delay, node: a.source && a.source.backendNodeId });
});

await page.goto("about:blank");
await nagranie.start(page); // film trwa najwyżej 75 s; start przed goto łapie loader i wejście
await page.goto(URL_STRONY, { waitUntil: "domcontentloaded", timeout: 40000 });
mark("strona");
await sleep(5000);
mark("baner: " + (await baner(page)));
mark("bramka: " + (await bramka(page))); // ekran „Enter”; gdy strona czeka na gest, użyj np. await kolo(page)
await sleep(3000);

mark("mysz-wolno");
await nagranie.mysz(page, Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * Math.PI * 2; return [720 + Math.cos(a) * 400, 450 + Math.sin(a) * 250]; }));
mark("mysz-szybko");
await nagranie.mysz(page, Array.from({ length: 24 }, (_, i) => [i % 6 < 3 ? 150 + (i % 3) * 550 : 1250 - (i % 3) * 550, 200 + i * 20]));

mark("przewijanie");
await nagranie.przewijaj(page, { dy: 60, kroki: 120, ms: 33 });
await sleep(1500);
await nagranie.stop();

const cap = await page.evaluate(() => (window.__cap ? { shaders: window.__cap.shaders.length, programs: window.__cap.programs.length, frames: window.__cap.frames, plotna: window.__cap.plotna } : null));
console.log(JSON.stringify({ cap, animCount: anims.length, anims: anims.slice(0, 40) }));
