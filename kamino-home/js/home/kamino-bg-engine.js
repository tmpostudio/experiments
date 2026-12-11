/* Kamino background engine. Pure JS, no DOM. Renders a recipe background to RGBA.
   renderRGBA(recipe, name, {W, H, intensity, mode, grain, seed}) -> Uint8ClampedArray (W*H*4)
   mode 'recipe'  (default) the system's own rule for any size:
                  angle family  - landscape: centres as fractions of the frame, sizes and blur in long-side units
                                  portrait: the landscape composition reflected across its diagonal
                  horizon family- widths scale with frame width; band positions, ellipse heights and blur
                                  scale with frame height (bands stay horizontal)
        'stretch' the 16:9 master resampled to W x H (what stretching the PNG does)
        'crop'    a 16:9 master that covers W x H, centre-cropped                                   */
(function (root) {
  const SIGMA = 0.43;   // gaussian sigma per px of Figma layer blur (measured against Figma)
  const LOWRES = 512;   // masks are computed at this long side, then sampled up
  let OFF = null;       // optional per-layer offsets in output px, keyed by layer role (used for motion)

  const hex = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };

  function boxes(sigma, n) {
    const wIdeal = Math.sqrt((12 * sigma * sigma / n) + 1);
    let wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--;
    const wu = wl + 2;
    const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
    return Array.from({ length: n }, (_, i) => i < m ? wl : wu);
  }
  function boxH(src, dst, w, h, r) {
    const k = 1 / (2 * r + 1);
    for (let y = 0; y < h; y++) {
      const o = y * w, fv = src[o]; let v = (r + 1) * fv;
      for (let j = 0; j < r; j++) v += src[o + Math.min(j, w - 1)];
      for (let x = 0; x < w; x++) { v += src[o + Math.min(x + r, w - 1)] - (x - r - 1 >= 0 ? src[o + x - r - 1] : fv); dst[o + x] = v * k; }
    }
  }
  function boxV(src, dst, w, h, r) {
    const k = 1 / (2 * r + 1);
    for (let x = 0; x < w; x++) {
      const fv = src[x]; let v = (r + 1) * fv;
      for (let j = 0; j < r; j++) v += src[Math.min(j, h - 1) * w + x];
      for (let y = 0; y < h; y++) { v += src[Math.min(y + r, h - 1) * w + x] - (y - r - 1 >= 0 ? src[(y - r - 1) * w + x] : fv); dst[y * w + x] = v * k; }
    }
  }
  function gauss(a, w, h, sigma) {
    const b = new Float32Array(a.length);
    for (const s of boxes(sigma, 3)) { const r = (s - 1) / 2; boxH(a, b, w, h, r); boxV(b, a, w, h, r); }
  }

  // core: float RGB render with an explicit geometry {Lx, Ly, Lb, FW, FH, ox, oy}
  function core(recipe, base, layers, W, H, g) {
    const step = recipe.blurStep;
    const s = Math.min(1, LOWRES / Math.max(W, H));
    const lw = Math.max(2, Math.ceil(W * s)), lh = Math.max(2, Math.ceil(H * s));
    const masks = layers.map(ly => {
      const sigma = Math.max(0.5, ly.blur * step * g.Lb * SIGMA * s);
      const m = Math.ceil(3 * sigma) + 2, mw = lw + 2 * m, mh = lh + 2 * m;
      const of = (OFF && OFF[ly.role]) || { x: 0, y: 0 };
      const cx = (ly.cx * g.FW + g.ox + of.x) * s + m, cy = (ly.cy * g.FH + g.oy + of.y) * s + m;
      const a = ly.w * g.Lx * s / 2, b = ly.h * g.Ly * s / 2;
      const th = ly.rot * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
      const buf = new Float32Array(mw * mh), SS = 3;
      for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
        let hit = 0;
        for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
          const dx = x + (i + .5) / SS - cx, dy = y + (j + .5) / SS - cy;
          const u = (dx * c - dy * sn) / a, v = (dx * sn + dy * c) / b;
          if (u * u + v * v <= 1) hit++;
        }
        buf[y * mw + x] = hit / (SS * SS);
      }
      gauss(buf, mw, mh, sigma);
      return { buf, mw, m, col: hex(recipe.colors[ly.color].hex) };
    });
    const out = new Float32Array(W * H * 3), bc = hex(recipe.colors[base].hex);
    const sx = lw / W, sy = lh / H;
    for (let y = 0; y < H; y++) {
      const fy = (y + .5) * sy - .5;
      for (let x = 0; x < W; x++) {
        const fx = (x + .5) * sx - .5;
        let r = bc[0], gg = bc[1], bb = bc[2];
        for (const k of masks) {
          const X = fx + k.m, Y = fy + k.m, x0 = Math.floor(X), y0 = Math.floor(Y), tx = X - x0, ty = Y - y0;
          const i0 = y0 * k.mw + x0, B = k.buf;
          const al = (B[i0] * (1 - tx) + B[i0 + 1] * tx) * (1 - ty) + (B[i0 + k.mw] * (1 - tx) + B[i0 + k.mw + 1] * tx) * ty;
          r += (k.col[0] - r) * al; gg += (k.col[1] - gg) * al; bb += (k.col[2] - bb) * al;
        }
        const p = (y * W + x) * 3; out[p] = r; out[p + 1] = gg; out[p + 2] = bb;
      }
    }
    return out;
  }

  const std = (W, H) => { const L = Math.max(W, H); return { Lx: L, Ly: L, Lb: L, FW: W, FH: H, ox: 0, oy: 0 }; };

  function transpose(src, W, H) { // src is W x H, returns H x W
    const out = new Float32Array(src.length);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 3, d = (x * H + y) * 3;
      out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2];
    }
    return out;
  }
  function resample(src, sw, sh, W, H) { // bilinear
    const out = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++) {
      const fy = Math.min(sh - 1.001, Math.max(0, (y + .5) * sh / H - .5)), y0 = Math.floor(fy), ty = fy - y0;
      for (let x = 0; x < W; x++) {
        const fx = Math.min(sw - 1.001, Math.max(0, (x + .5) * sw / W - .5)), x0 = Math.floor(fx), tx = fx - x0;
        for (let c = 0; c < 3; c++) {
          const a = src[(y0 * sw + x0) * 3 + c], b = src[(y0 * sw + x0 + 1) * 3 + c];
          const d = src[((y0 + 1) * sw + x0) * 3 + c], e = src[((y0 + 1) * sw + x0 + 1) * 3 + c];
          out[(y * W + x) * 3 + c] = (a + (b - a) * tx) * (1 - ty) + (d + (e - d) * tx) * ty;
        }
      }
    }
    return out;
  }

  // Window rule (frames narrower than 16:9): the 16:9 master is scaled to the frame height and the frame is a
  // window onto it, bottom edges aligned. The window slides right from the left edge until the share of the frame
  // at or below fill.maxLum (black + lake) falls to the target, so the light only peeks from the bottom-right.
  function darkShareG(recipe, base, layers, W, H, g, maxLum) {
    const k = 96 / Math.max(W, H), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k));
    const gs = { Lx: g.Lx * k, Ly: g.Ly * k, Lb: g.Lb * k, FW: g.FW * k, FH: g.FH * k, ox: g.ox * k, oy: g.oy * k };
    const f = core(recipe, base, layers, w, h, gs); let d = 0;
    for (let i = 0; i < w * h; i++) { const l = (0.2126 * f[i * 3] + 0.7152 * f[i * 3 + 1] + 0.0722 * f[i * 3 + 2]) / 255; if (l <= maxLum) d++; }
    return d / (w * h);
  }
  function windowGeom(recipe, base, layers, W, H, fill) {
    const a = W / H, wide = 16 / 9, FW = H * wide;
    const t = a >= 1 ? fill.atWidescreen + (fill.target - fill.atWidescreen) * (wide - a) / (wide - 1) : fill.target;
    const g = ox => ({ Lx: FW, Ly: FW, Lb: FW, FW, FH: H, ox, oy: 0 });
    let lo = 0, hi = -(FW - W);                               // lo = window at master's left edge, hi = right edge
    if (darkShareG(recipe, base, layers, W, H, g(hi), fill.maxLum) >= t) return g(hi);
    if (darkShareG(recipe, base, layers, W, H, g(lo), fill.maxLum) <= t) return g(lo);
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (darkShareG(recipe, base, layers, W, H, g(m), fill.maxLum) > t) lo = m; else hi = m; }
    return g(lo);
  }

  function pick(recipe, name, intensity) {
    const bg = recipe.backgrounds[name];
    if (!bg) throw new Error('unknown background ' + name);
    const it = intensity && bg.intensity && bg.intensity[intensity];
    return { base: bg.base, layers: it ? it.layers : bg.layers, family: bg.family || 'flat' };
  }

  function renderFloat(recipe, name, o) {
    const W = Math.round(o.W), H = Math.round(o.H), mode = o.mode || 'recipe';
    OFF = o.offsets || null;
    const { base, layers, family } = pick(recipe, name, o.intensity);
    if (!layers.length) return core(recipe, base, layers, W, H, std(W, H));
    if (mode === 'stretch' || mode === 'crop') {
      const r = 16 / 9;
      if (mode === 'stretch') {
        const MW = Math.round(Math.max(W, H * r)), MH = Math.round(MW / r);
        return resample(core(recipe, base, layers, MW, MH, std(MW, MH)), MW, MH, W, H);
      }
      const g = W / H >= r ? { FW: W, FH: W / r, ox: 0, oy: (H - W / r) / 2 } : { FW: H * r, FH: H, ox: (W - H * r) / 2, oy: 0 };
      g.Lx = g.Ly = g.Lb = g.FW;
      return core(recipe, base, layers, W, H, g);
    }
    if (family === 'horizon') {
      const Lv = H * 16 / 9; // vertical scale: what the long side would be for a 16:9 frame of this height
      return core(recipe, base, layers, W, H, { Lx: W, Ly: Lv, Lb: Lv, FW: W, FH: H, ox: 0, oy: 0 });
    }
    const fill = recipe.backgrounds[name].fill;
    if (fill && W / H < 16 / 9) { // the window is measured on the resting gradient, so motion offsets never move it
      const off = OFF; OFF = null; const g = windowGeom(recipe, base, layers, W, H, fill); OFF = off;
      return core(recipe, base, layers, W, H, g);
    }
    if (H > W) return transpose(core(recipe, base, layers, H, W, std(H, W)), H, W);
    return core(recipe, base, layers, W, H, std(W, H));
  }

  // Dot overlay: centred grid in output pixels, sized from the frame's short side; composited before grain.
  function addDots(recipe, name, f, W, H, origin) {
    const D = recipe.dots, bg = recipe.backgrounds[name];
    if (!D || !bg || D.appliesTo.indexOf(name) < 0) return;
    const S = Math.min(W, H), d = D.diameter * S, p = D.pitch * S, r = d / 2;
    const cols = Math.floor((W - d) / p) + 1, rows = Math.floor((H - d) / p) + 1;
    const ox = origin ? origin.x * S : (W - ((cols - 1) * p + d)) / 2;
    const oy = origin ? origin.y * S : (H - ((rows - 1) * p + d)) / 2;
    const col = hex(recipe.colors[D.color[bg.tone]].hex), op = typeof D.opacity === 'object' ? D.opacity[bg.tone] : D.opacity, SS = 4;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const cx = ox + r + i * p, cy = oy + r + j * p;
      const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        let hit = 0;
        for (let b = 0; b < SS; b++) for (let a = 0; a < SS; a++) { const dx = x + (a + .5) / SS - cx, dy = y + (b + .5) / SS - cy; if (dx * dx + dy * dy <= r * r) hit++; }
        if (!hit) continue;
        const al = op * hit / (SS * SS), q = (y * W + x) * 3;
        f[q] += (col[0] - f[q]) * al; f[q + 1] += (col[1] - f[q + 1]) * al; f[q + 2] += (col[2] - f[q + 2]) * al;
      }
    }
  }

  function renderRGBA(recipe, name, o) {
    const f = renderFloat(recipe, name, o), n = f.length / 3, out = new Uint8ClampedArray(n * 4);
    if (o.dots) addDots(recipe, name, f, Math.round(o.W), Math.round(o.H), o.dotsOrigin);
    const flat = !recipe.backgrounds[name].layers.length; // flat white/black stay exact
    const grain = flat ? 0 : (o.grain != null ? o.grain : (recipe.grain || 0)) * 255; let seed = (o.seed || 7) >>> 0;
    const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    for (let i = 0; i < n; i++) {
      const nz = grain ? (rnd() + rnd() + rnd() - 1.5) * 2 * grain : 0;
      out[i * 4] = f[i * 3] + nz + .5; out[i * 4 + 1] = f[i * 3 + 1] + nz + .5; out[i * 4 + 2] = f[i * 3 + 2] + nz + .5; out[i * 4 + 3] = 255;
    }
    return out;
  }

  const api = { renderRGBA, SIGMA, windowGeom: (recipe, name, W, H) => { const bg = recipe.backgrounds[name]; return windowGeom(recipe, bg.base, bg.layers, W, H, bg.fill); } };
  if (typeof module !== 'undefined') module.exports = api; else root.KaminoBG = api;
})(this);
