// Wspólny początek skryptów przeglądarki. nagraj.mjs i rozpoznanie.mjs doklejają go same;
// ręcznie: cat hook.js scenariusz.js > run.js
// Daje:
//   HOOK              przechwytywanie WebGL i płócien, wstrzykiwane przez page.evaluateOnNewDocument(HOOK) PRZED goto
//   sleep(ms), mark(nazwa), marks, T0
//   klik(page, wzor)  klika pierwszy widoczny element o krótkim tekście pasującym do wyrażenia
//   baner(page)       zamyka baner cookies (najpierw odrzuca, dopiero potem zgadza się)
//   bramka(page)      klika „Enter”, „Start”, „bez dźwięku” na ekranie wejścia
//   kolo(page, opcje) rysuje kursorem koło z wciśniętym przyciskiem (strony, które tak wpuszczają)
const HOOK = () => {
  if (window.__cap) return;
  const S = (window.__cap = { shaders: [], programs: [], uniforms: {}, kamera: {}, frames: 0, tex: {}, plotna: [], workery: [], shadow: 0, gpu: { moduly: [], potoki: [] } });
  // Czas kolejnych klatek strony: nagraj.mjs ocenia na tej podstawie płynność nagrania.
  const R = (window.__rytm = { t: [] });
  const shaderIds = new WeakMap(), progIds = new WeakMap(), locInfo = new WeakMap();
  const aktywny = new WeakMap(); // aktywny program osobno dla każdego płótna: strona z kilkoma płótnami liczyła rysowania na złe programy
  const policz = (gl) => { const p = S.programs[aktywny.get(gl)]; if (p) p.draws++; };

  // Płótna: rejestr z getContext widzi też te w zamkniętym shadow DOM i niepodpięte do strony,
  // których nie znajdzie document.querySelectorAll("canvas").
  const canvases = [];
  Object.defineProperty(S, "plotna", {
    enumerable: true,
    get: () => canvases.map(({ c, typ, watek }) => {
      const root = c.getRootNode ? c.getRootNode() : null;
      const r = c.getBoundingClientRect ? c.getBoundingClientRect() : null;
      return {
        typ, watek, w: c.width, h: c.height, naStronie: !!c.isConnected,
        shadowDom: !!(root && root.host), klasa: String(c.className || c.id || "").slice(0, 60),
        ekran: r ? [r.x, r.y, r.width, r.height].map(Math.round) : null,
      };
    }),
  });
  for (const C of [window.HTMLCanvasElement, window.OffscreenCanvas]) {
    if (!C) continue;
    const gc = C.prototype.getContext;
    C.prototype.getContext = function (typ, ...a) {
      const ctx = gc.call(this, typ, ...a);
      if (ctx && !canvases.some((x) => x.c === this)) canvases.push({ c: this, typ, watek: C === window.OffscreenCanvas ? "offscreen" : "główny" });
      return ctx;
    };
  }
  if (window.HTMLCanvasElement && HTMLCanvasElement.prototype.transferControlToOffscreen) {
    const tc = HTMLCanvasElement.prototype.transferControlToOffscreen;
    HTMLCanvasElement.prototype.transferControlToOffscreen = function () {
      canvases.push({ c: this, typ: "oddane do workera", watek: "worker" }); // shaderów z workera HOOK nie widzi
      return tc.call(this);
    };
  }
  const ash = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (o) { S.shadow++; return ash.call(this, o); };
  if (window.Worker) {
    window.Worker = new Proxy(window.Worker, {
      construct(W, a, nt) { S.workery.push(String(a[0]).slice(0, 160)); return Reflect.construct(W, a, nt); },
    });
  }

  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    const P = C.prototype;
    const ss = P.shaderSource;
    // Numer nadaje pierwsze z dwóch wywołań: OGL łączy shader z programem, zanim wgra jego kod.
    const numer = (gl, sh) => {
      if (!shaderIds.has(sh)) { shaderIds.set(sh, S.shaders.length); S.shaders.push({ type: gl.getShaderParameter(sh, gl.SHADER_TYPE) === gl.FRAGMENT_SHADER ? "frag" : "vert", src: "" }); }
      return shaderIds.get(sh);
    };
    P.shaderSource = function (sh, src) {
      S.shaders[numer(this, sh)].src = src;
      return ss.call(this, sh, src);
    };
    const as = P.attachShader;
    P.attachShader = function (p, sh) {
      if (!progIds.has(p)) { progIds.set(p, S.programs.length); S.programs.push({ shaders: [], draws: 0 }); }
      S.programs[progIds.get(p)].shaders.push(numer(this, sh));
      return as.call(this, p, sh);
    };
    const gul = P.getUniformLocation;
    P.getUniformLocation = function (p, name) {
      const loc = gul.call(this, p, name);
      if (loc) locInfo.set(loc, { p: progIds.get(p), name });
      return loc;
    };
    // Wartość wektorowa bywa podana jako fragment większej tablicy (WebGL2: dane, od, ile).
    const cut = (data, from, len, max) => Array.prototype.slice.call(data, from || 0, (from || 0) + Math.min(len || data.length, max));
    const note = (loc, v) => {
      const i = loc && locInfo.get(loc);
      if (!i) return null;
      const k = i.p + ":" + i.name;
      const u = S.uniforms[k] || (S.uniforms[k] = { n: 0, min: null, max: null });
      u.n++; u.last = v;
      return { u, k, name: i.name };
    };
    const NUM = [];
    for (const n of [1, 2, 3, 4]) for (const t of ["f", "i", "ui"]) NUM.push("uniform" + n + t, "uniform" + n + t + "v");
    for (const fn of NUM) {
      const o = P[fn];
      if (!o) continue;
      const vec = fn.endsWith("v");
      P[fn] = function (loc, ...a) {
        const x = loc && a.length && note(loc, vec ? cut(a[0], a[1], a[2], 8) : a);
        if (x && x.u.last.length <= 4) { // zakres osobno dla każdej składowej
          const v = x.u.last;
          if (v.length === 1) {
            x.u.min = x.u.min === null ? v[0] : Math.min(x.u.min, v[0]);
            x.u.max = x.u.max === null ? v[0] : Math.max(x.u.max, v[0]);
          } else {
            x.u.min = v.map((q, j) => (x.u.min ? Math.min(x.u.min[j], q) : q));
            x.u.max = v.map((q, j) => (x.u.max ? Math.max(x.u.max[j], q) : q));
          }
        }
        return o.apply(this, [loc, ...a]);
      };
    }
    // Macierze: położenie kamery i obiektów. Dla 4x4 min i max dotyczą przesunięcia (elementy 12, 13, 14).
    // Macierz widoku dostaje też próbki w czasie razem z przewinięciem strony: z nich odczytasz trasę kamery.
    for (const m of ["2", "3", "4", "2x3", "3x2", "2x4", "4x2", "3x4", "4x3"]) {
      const fn = "uniformMatrix" + m + "fv", o = P[fn];
      if (!o) continue;
      P[fn] = function (loc, tr, data, ...r) {
        const x = loc && data && note(loc, cut(data, r[0], r[1], 16));
        if (x && m === "4") {
          const v = x.u.last, p = [v[12], v[13], v[14]];
          x.u.min = x.u.min ? x.u.min.map((q, j) => Math.min(q, p[j])) : p;
          x.u.max = x.u.max ? x.u.max.map((q, j) => Math.max(q, p[j])) : p;
          if (/^(u_?)?(view(matrix)?|mview|viewprojection(matrix)?|cameramatrix)$/i.test(x.name)) {
            const K = S.kamera[x.k] || (S.kamera[x.k] = []), now = Math.round(performance.now());
            if (K.length < 400 && (!K.length || now - K[K.length - 1].t >= 100)) {
              const w = v.map((q) => +q.toFixed(4));
              if (!K.length || w.some((q, j) => q !== K[K.length - 1].m[j])) K.push({ t: now, y: Math.round(window.scrollY), m: w }); // tylko zmiany
            }
          }
        }
        return o.apply(this, [loc, tr, data, ...r]);
      };
    }
    const up = P.useProgram;
    P.useProgram = function (p) { aktywny.set(this, p ? progIds.get(p) : null); return up.call(this, p); };
    for (const fn of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const o = P[fn];
      if (!o) continue;
      P[fn] = function (...a) { policz(this); return o.apply(this, a); };
    }
    // three.js BatchedMesh rysuje przez rozszerzenie: bez tego główna bryła strony ma „0 rysowań”
    const ge = P.getExtension;
    P.getExtension = function (n) {
      const x = ge.call(this, n), gl = this;
      if (x && /multi_draw$/i.test(n) && !x.__cap) {
        x.__cap = true;
        for (const fn of ["multiDrawArraysWEBGL", "multiDrawElementsWEBGL", "multiDrawArraysInstancedWEBGL", "multiDrawElementsInstancedWEBGL"]) {
          const o = x[fn];
          if (o) x[fn] = function (...a) { policz(gl); return o.apply(x, a); };
        }
      }
      return x;
    };
    for (const fn of ["texImage2D", "texStorage2D"]) {
      const o = P[fn];
      if (!o) continue;
      P[fn] = function (...a) {
        let w, h;
        if (fn === "texStorage2D") { w = a[3]; h = a[4]; } else if (a.length >= 9) { w = a[3]; h = a[4]; }
        if (w) { const k = w + "x" + h; S.tex[k] = (S.tex[k] || 0) + 1; }
        return o.apply(this, a);
      };
    }
  }
  // WebGPU (np. three.js WebGPURenderer): kod WGSL i ustawienia potoków. Bez tego strona wygląda na „0 programów”.
  if (window.GPUDevice) {
    const G = S.gpu, D = GPUDevice.prototype, cs = D.createShaderModule;
    D.createShaderModule = function (d) { if (G.moduly.length < 400) G.moduly.push({ nazwa: d.label || "", kod: String(d.code) }); return cs.call(this, d); };
    for (const fn of ["createRenderPipeline", "createRenderPipelineAsync", "createComputePipeline", "createComputePipelineAsync"]) {
      const o = D[fn];
      if (!o) continue;
      D[fn] = function (d) {
        try { G.potoki.push({ typ: /Render/.test(fn) ? "rysowanie" : "obliczenia", nazwa: d.label || "", topologia: d.primitive && d.primitive.topology }); } catch { /* sam podgląd */ }
        return o.call(this, d);
      };
    }
  }
  // Przeglądarka w tle blokuje schowek, więc przyciski „kopiuj” nie pokazywałyby stanu „skopiowano”.
  if (window.Clipboard && Clipboard.prototype.writeText) {
    const wt = Clipboard.prototype.writeText;
    Clipboard.prototype.writeText = function (t) { return wt.call(this, t).catch(() => {}); };
  }
  const raf = window.requestAnimationFrame;
  let last = 0;
  window.requestAnimationFrame = function (cb) {
    return raf.call(window, (t) => { if (t !== last) { S.frames++; last = t; } cb(t); });
  };
  const tick = (t) => { R.t.push(Date.now()); if (R.t.length > 12000) R.t.splice(0, 6000); raf.call(window, tick); };
  raf.call(window, tick);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now();
const marks = [];
const mark = (name) => marks.push({ name, t: +((Date.now() - T0) / 1000).toFixed(2) });

const klik = async (page, wzor) => page.evaluate((s) => {
  const re = new RegExp(s, "i");
  const el = [...document.querySelectorAll("button,a,[role=button],input[type=button],input[type=submit],div,span,p")].find((e) => {
    // aria-label także wtedy, gdy przycisk ma w środku tekst albo rysunek (banery ciasteczek z samą ikoną)
    const q = e.getBoundingClientRect();
    return [e.innerText || e.value, e.getAttribute("aria-label")].some((x) => { const t = (x || "").trim(); return t && t.length < 40 && re.test(t); }) && q.width > 4 && q.height > 4 && q.bottom > 0 && q.top < innerHeight
      && (!e.children.length || /^(BUTTON|A)$/.test(e.tagName)) && getComputedStyle(e).visibility !== "hidden";
  });
  if (!el) return null;
  el.click();
  return (el.innerText || el.value || el.getAttribute("aria-label") || "").trim().slice(0, 40);
}, wzor instanceof RegExp ? wzor.source : wzor).catch(() => null);
const baner = async (page) => (await klik(page, "^(reject|decline|deny|refuse|only necessary|necessary only|refuser|odrzuć|ablehnen)( all| cookies| all cookies| wszystkie)?$"))
  || klik(page, "^(accept|allow|got it|ok|okay|i agree|agree|akceptuj|zgadzam się|accepter)( all| cookies| all cookies| wszystkie)?$");
const bramka = async (page) => (await klik(page, "^(.*(without|no|off) (sound|audio|music).*|(sound|audio) off)$"))
  || klik(page, "^(enter|start|begin|explore|discover|launch|let.?s go|continue)( (site|experience|the site|the experience))?$");
const kolo = async (page, { x = 720, y = 450, r = 250, kroki = 40, razy = 1 } = {}) => {
  for (let p = 0; p < razy; p++) {
    await page.mouse.move(x, y - r);
    await page.mouse.down();
    for (let k = 0; k <= kroki; k++) { const a = -Math.PI / 2 + (k / kroki) * Math.PI * 2.1; await page.mouse.move(x + r * Math.cos(a), y + r * Math.sin(a)); await sleep(35); }
    await page.mouse.up();
    await sleep(1200);
  }
};
