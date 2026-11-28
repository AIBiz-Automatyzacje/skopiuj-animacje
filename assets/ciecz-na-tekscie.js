/**
 * Ciecz na tekście
 * Napis, który za kursorem faluje i mieni się jak rozlana farba, a po chwili wraca do spokoju.
 *
 * Użycie:
 *   <h1 id="tytul">Twój napis</h1>
 *   <script src="ciecz-na-tekscie.js"></script>
 *   <script>fluidText(document.getElementById("tytul"));</script>
 *
 * Tekst zostaje w HTML (czytniki ekranu, SEO, zaznaczanie działają). Komponent rysuje go
 * na płótnie WebGL nałożonym na element i chowa oryginalne litery.
 * Bez WebGL2 albo przy włączonym „ogranicz ruch” w systemie nic się nie dzieje: zostaje zwykły napis.
 *
 * Zależności: brak. Jeden plik.
 */
function fluidText(el, options) {
  const o = Object.assign(
    {
      colors: ["#ffffff", "#eecfff", "#b5bbff", "#f4e0ff"], // połysk: od słabego do mocnego ruchu
      radius: 90, // zasięg kursora w px
      force: 0.22, // jak mocno kursor popycha ciecz
      distort: 18, // maks. przesunięcie liter w px
      shine: 1.15, // siła połysku
      dissipation: 0.985, // 1 = ciecz nie zwalnia, 0.95 = gaśnie w pół sekundy
      grid: 128, // rozdzielczość symulacji (dłuższy bok)
      iterations: 3, // dokładność ciśnienia; od 1 do 4 wystarcza
      padding: 40, // margines płótna wokół napisu w px
    },
    options || {}
  );

  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = document.createElement("canvas");
  const gl = !reduce && canvas.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) return null;

  // ---------- płótno nad napisem ----------
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  Object.assign(canvas.style, { position: "absolute", pointerEvents: "none", left: -o.padding + "px", top: -o.padding + "px" });
  canvas.setAttribute("aria-hidden", "true");
  el.appendChild(canvas);
  el.style.webkitTextFillColor = "transparent";

  // ---------- shadery ----------
  const VERT = `#version 300 es
  in vec2 p; out vec2 vUv;
  void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
  const HEAD = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o;`;

  // 1. Przenieś prędkość z prądem i dodaj pchnięcie kursora
  const ADVECT = `${HEAD}
  uniform sampler2D uV; uniform vec2 uTexel, uSize, uA, uB, uForce; uniform float uRadius, uDissipation;
  float segDist(vec2 q, vec2 a, vec2 b){ vec2 pa = q - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0., 1.); return length(pa - ba * h); }
  void main(){
    vec2 v = texture(uV, vUv - texture(uV, vUv).xy * uTexel).xy;
    float push = 1. - smoothstep(0., uRadius, segDist(vUv * uSize, uA, uB));
    o = vec4(clamp((v + uForce * push) * uDissipation, -1., 1.), 0., 1.);
  }`;
  // 2. Gdzie ciecz się zbiega albo rozbiega
  const DIVERGENCE = `${HEAD}
  uniform sampler2D uV; uniform vec2 uTexel;
  void main(){
    float l = texture(uV, vUv - vec2(uTexel.x, 0.)).x, r = texture(uV, vUv + vec2(uTexel.x, 0.)).x;
    float b = texture(uV, vUv - vec2(0., uTexel.y)).y, t = texture(uV, vUv + vec2(0., uTexel.y)).y;
    o = vec4((r - l + t - b) * .5);
  }`;
  // 3. Ciśnienie, które to wyrównuje (kilka przybliżeń na klatkę)
  const PRESSURE = `${HEAD}
  uniform sampler2D uP, uD; uniform vec2 uTexel;
  void main(){
    float l = texture(uP, vUv - vec2(uTexel.x, 0.)).x, r = texture(uP, vUv + vec2(uTexel.x, 0.)).x;
    float b = texture(uP, vUv - vec2(0., uTexel.y)).x, t = texture(uP, vUv + vec2(0., uTexel.y)).x;
    o = vec4((l + r + b + t - texture(uD, vUv).x) * .25);
  }`;
  // 4. Odejmij ciśnienie od prędkości: zostają wiry
  const GRADIENT = `${HEAD}
  uniform sampler2D uP, uV; uniform vec2 uTexel;
  void main(){
    float l = texture(uP, vUv - vec2(uTexel.x, 0.)).x, r = texture(uP, vUv + vec2(uTexel.x, 0.)).x;
    float b = texture(uP, vUv - vec2(0., uTexel.y)).x, t = texture(uP, vUv + vec2(0., uTexel.y)).x;
    o = vec4(texture(uV, vUv).xy - vec2(r - l, t - b) * .5, 0., 1.);
  }`;
  // 5. Narysuj napis: litery przesunięte z prądem, kolor zależny od siły ruchu
  const DRAW = `${HEAD}
  uniform sampler2D uText, uV; uniform vec2 uSize; uniform vec3 uC[4]; uniform float uDistort, uShine;
  vec3 ramp(float t){ t = clamp(t, 0., 1.) * 3.; return t < 1. ? mix(uC[0], uC[1], t) : t < 2. ? mix(uC[1], uC[2], t - 1.) : mix(uC[2], uC[3], t - 2.); }
  void main(){
    vec2 v = texture(uV, vUv).xy;
    float s = length(v);
    vec2 n = v / sqrt(s * s + 1.);
    vec4 tx = texture(uText, vUv - n * uDistort / uSize);
    float a = tx.a;
    vec3 base = a > .001 ? tx.rgb / a : vec3(0.);
    float k = clamp((abs(v.x) * .2 + abs(v.y) * .75) * uShine, 0., 1.); // ruch w pionie błyszczy mocniej: stąd smugi
    vec3 c = mix(base, ramp(smoothstep(0., 1., abs(n.x) * 3.)), k);
    o = vec4(c * a, a);
  }`;

  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const program = (fragSrc) => {
    const pr = gl.createProgram();
    gl.attachShader(pr, vs); gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fragSrc));
    gl.bindAttribLocation(pr, 0, "p"); gl.linkProgram(pr);
    const u = {}; const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(pr, i).name.replace("[0]", ""); u[name] = gl.getUniformLocation(pr, name); }
    return { pr, u };
  };
  const P = { advect: program(ADVECT), divergence: program(DIVERGENCE), pressure: program(PRESSURE), gradient: program(GRADIENT), draw: program(DRAW) };

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // ---------- tekstury symulacji ----------
  let gw = 0, gh = 0, V, Pr, D;
  const target = (w, h) => {
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo };
  };
  const pair = (w, h) => ({ read: target(w, h), write: target(w, h), swap() { const t = this.read; this.read = this.write; this.write = t; } });

  // ---------- napis jako tekstura ----------
  const textTex = gl.createTexture();
  const pen = document.createElement("canvas").getContext("2d");
  let W = 1, H = 1, dpr = 1;
  const hex = (h) => { const n = parseInt(h.replace("#", ""), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  function layout() {
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.ceil(box.width + o.padding * 2); H = Math.ceil(box.height + o.padding * 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";

    // siatka symulacji w proporcjach płótna
    const nw = W >= H ? o.grid : Math.max(16, Math.round((o.grid * W) / H));
    const nh = W >= H ? Math.max(16, Math.round((o.grid * H) / W)) : o.grid;
    if (nw !== gw || nh !== gh) { gw = nw; gh = nh; V = pair(gw, gh); Pr = pair(gw, gh); D = target(gw, gh); }

    // przerysuj każde słowo tam, gdzie stoi w HTML, jego krojem i kolorem
    pen.canvas.width = canvas.width; pen.canvas.height = canvas.height;
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.textBaseline = "alphabetic";
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const cs = getComputedStyle(node.parentElement);
      pen.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if ("letterSpacing" in pen) pen.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
      pen.fillStyle = cs.color;
      const re = /\S+/g;
      for (let m = re.exec(node.data); m; m = re.exec(node.data)) {
        range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
        const r = range.getClientRects()[0];
        if (!r) continue;
        let word = m[0];
        if (cs.textTransform === "uppercase") word = word.toUpperCase();
        else if (cs.textTransform === "lowercase") word = word.toLowerCase();
        const mt = pen.measureText(word);
        const asc = mt.fontBoundingBoxAscent, desc = mt.fontBoundingBoxDescent;
        pen.fillText(word, r.left - box.left + o.padding, r.top - box.top + o.padding + (r.height - asc - desc) / 2 + asc);
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    wake();
  }

  // ---------- kursor ----------
  let mouse = null, prev = null, lastMove = 0;
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse = [e.clientX - r.left, r.height - (e.clientY - r.top)];
    lastMove = performance.now();
    wake();
  };
  window.addEventListener("pointermove", onMove, { passive: true });

  // ---------- pętla ----------
  const pass = (prog, fbo, w, h, set) => {
    gl.useProgram(prog.pr); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h);
    let unit = 0;
    const tex = (name, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(prog.u[name], unit++); };
    set(prog.u, tex);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  function simulate() {
    const texel = [1 / gw, 1 / gh];
    const cell = W / gw; // ile px ma jedna komórka siatki
    let force = [0, 0], a = [-9999, -9999], b = a;
    if (mouse) {
      if (!prev) prev = mouse;
      const dx = mouse[0] - prev[0], dy = mouse[1] - prev[1];
      const clamp = (x) => Math.max(-1, Math.min(1, x));
      force = [clamp((dx / cell) * o.force), clamp((dy / cell) * o.force)];
      a = prev; b = mouse; prev = mouse;
    }
    pass(P.advect, V.write.fbo, gw, gh, (u, tex) => {
      tex("uV", V.read.tex); gl.uniform2fv(u.uTexel, texel); gl.uniform2f(u.uSize, W, H);
      gl.uniform2fv(u.uA, a); gl.uniform2fv(u.uB, b); gl.uniform2fv(u.uForce, force);
      gl.uniform1f(u.uRadius, o.radius); gl.uniform1f(u.uDissipation, o.dissipation);
    });
    V.swap();
    pass(P.divergence, D.fbo, gw, gh, (u, tex) => { tex("uV", V.read.tex); gl.uniform2fv(u.uTexel, texel); });
    for (let i = 0; i < o.iterations; i++) {
      pass(P.pressure, Pr.write.fbo, gw, gh, (u, tex) => { tex("uP", Pr.read.tex); tex("uD", D.tex); gl.uniform2fv(u.uTexel, texel); });
      Pr.swap();
    }
    pass(P.gradient, V.write.fbo, gw, gh, (u, tex) => { tex("uP", Pr.read.tex); tex("uV", V.read.tex); gl.uniform2fv(u.uTexel, texel); });
    V.swap();
  }

  function draw() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    pass(P.draw, null, canvas.width, canvas.height, (u, tex) => {
      tex("uText", textTex); tex("uV", V.read.tex);
      gl.uniform2f(u.uSize, W, H);
      gl.uniform3fv(u.uC, o.colors.flatMap(hex));
      gl.uniform1f(u.uDistort, o.distort); gl.uniform1f(u.uShine, o.shine);
    });
  }

  let raf = 0, visible = true, acc = 0, last = 0;
  const STEP = 1000 / 60;
  function frame(now) {
    raf = 0;
    if (!gw) return;
    acc = Math.min(acc + (last ? now - last : STEP), STEP * 3); last = now;
    while (acc >= STEP) { simulate(); acc -= STEP; }
    draw();
    // po 6 s bez ruchu ciecz jest już spokojna: zatrzymaj pętlę, żeby nie grzać karty
    if (visible && now - lastMove < 6000) raf = requestAnimationFrame(frame); else { last = 0; mouse = prev = null; }
  }
  function wake() { if (!raf && visible) { if (!lastMove) lastMove = performance.now() - 5900; raf = requestAnimationFrame(frame); } }

  const ro = new ResizeObserver(layout); ro.observe(el);
  const io = new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) wake(); }); io.observe(el);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  layout();

  return {
    redraw: layout, // wywołaj po zmianie treści napisu
    set(next) { Object.assign(o, next); wake(); },
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      window.removeEventListener("pointermove", onMove);
      canvas.remove(); el.style.webkitTextFillColor = "";
    },
  };
}

if (typeof module !== "undefined" && module.exports) module.exports = { fluidText };
