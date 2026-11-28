// Wspólny początek skryptów nagrywających. Doklej przed scenariuszem: cat hook.js scenariusz.js > run.js
// Daje: HOOK (przechwytywanie WebGL, wstrzykiwane przez page.evaluateOnNewDocument(HOOK)), sleep(ms), mark(nazwa), marks.
const HOOK = () => {
  if (window.__cap) return;
  const S = (window.__cap = { shaders: [], programs: [], uniforms: {}, frames: 0, tex: {} });
  const shaderIds = new WeakMap(), progIds = new WeakMap(), locInfo = new WeakMap();
  let cur = null;
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    const P = C.prototype;
    const ss = P.shaderSource;
    P.shaderSource = function (sh, src) {
      shaderIds.set(sh, S.shaders.length);
      S.shaders.push({ type: this.getShaderParameter(sh, this.SHADER_TYPE) === this.FRAGMENT_SHADER ? "frag" : "vert", src });
      return ss.call(this, sh, src);
    };
    const as = P.attachShader;
    P.attachShader = function (p, sh) {
      if (!progIds.has(p)) { progIds.set(p, S.programs.length); S.programs.push({ shaders: [], draws: 0 }); }
      S.programs[progIds.get(p)].shaders.push(shaderIds.get(sh));
      return as.call(this, p, sh);
    };
    const gul = P.getUniformLocation;
    P.getUniformLocation = function (p, name) {
      const loc = gul.call(this, p, name);
      if (loc) locInfo.set(loc, { p: progIds.get(p), name });
      return loc;
    };
    for (const fn of ["uniform1f", "uniform2f", "uniform3f", "uniform4f", "uniform1i", "uniform1fv", "uniform2fv", "uniform3fv", "uniform4fv"]) {
      const o = P[fn];
      P[fn] = function (loc, ...a) {
        const i = loc && locInfo.get(loc);
        if (i) {
          const k = i.p + ":" + i.name;
          const v = a.length === 1 && a[0] && a[0].length !== undefined ? Array.from(a[0]).slice(0, 8) : a;
          const u = S.uniforms[k] || (S.uniforms[k] = { n: 0, min: null, max: null });
          u.n++; u.last = v;
          if (v.length === 1 && typeof v[0] === "number") {
            u.min = u.min === null ? v[0] : Math.min(u.min, v[0]);
            u.max = u.max === null ? v[0] : Math.max(u.max, v[0]);
          }
        }
        return o.apply(this, [loc, ...a]);
      };
    }
    const up = P.useProgram;
    P.useProgram = function (p) { cur = p ? progIds.get(p) : null; return up.call(this, p); };
    for (const fn of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const o = P[fn];
      if (!o) continue;
      P[fn] = function (...a) { if (cur != null && S.programs[cur]) S.programs[cur].draws++; return o.apply(this, a); };
    }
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
  const raf = window.requestAnimationFrame;
  let last = 0;
  window.requestAnimationFrame = function (cb) {
    return raf.call(window, (t) => { if (t !== last) { S.frames++; last = t; } cb(t); });
  };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now();
const marks = [];
const mark = (name) => marks.push({ name, t: +((Date.now() - T0) / 1000).toFixed(2) });
