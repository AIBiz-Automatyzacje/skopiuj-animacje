// Przegląd wszystkich pokazów jednej strony: po jednym zrzucie każdego demo i lista błędów konsoli.
// Skopiuj do folderu roboczego, ustaw trzy stałe i uruchom:
//   node /sciezka/do/skilla/scripts/przegladarka.mjs run /pelna/sciezka/przeglad-demo.js --browser NAZWA --timeout 240
// Potem złóż planszę (zrzuty mają nazwy p-00.png, p-01.png…, kolejność jak w SLUGI):
//   ffmpeg -v error -y -i OUT/p-%02d.png -vf "scale=440:-1,tile=4x6" -frames:v 1 OUT/plansza.jpg
// i obejrzyj ją jako obraz. Zrzut pokazuje stan po ruchu myszą, ruchu samego nie.

const KOMPONENTY = "file:///PELNA/SCIEZKA/biblioteki/strona/komponenty/"; // adres folderu z plikami .demo.html (Windows: file:///C:/…/)
const OUT = "/PELNA/SCIEZKA/folderu-roboczego/przeglad/"; // folder musi istnieć
const SLUGI = "pierwszy-slug,drugi-slug".split(",");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.getPage("przeglad");
await page.setViewport({ width: 660, height: 412, deviceScaleFactor: 1 });
const errors = {};
let i = 0;
for (const slug of SLUGI) {
  const errs = [];
  const onErr = (e) => errs.push(String(e).slice(0, 160));
  const onCon = (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 160)); };
  page.on("pageerror", onErr);
  page.on("console", onCon);
  await page.mouse.move(3, 3);
  await page.goto(KOMPONENTY + slug + ".demo.html", { waitUntil: "load" });
  await sleep(1700);
  for (let x = 120; x <= 540; x += 60) { await page.mouse.move(x, 206 + Math.sin(x / 60) * 90); }
  await sleep(500);
  await page.screenshot({ path: OUT + "p-" + String(i).padStart(2, "0") + ".png" });
  page.off("pageerror", onErr);
  page.off("console", onCon);
  if (errs.length) errors[slug] = errs;
  i = i + 1;
}
console.log(JSON.stringify({ pokazow: SLUGI.length, kolejnosc: SLUGI, bledy: errors }));
