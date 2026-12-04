/* Pinte por Números — conversão de imagem em desenho numerado.
   Este MESMO arquivo é usado pelo app (assets/www/core.js) e pelo site de administração (catálogo).
   Se mudar aqui, copie para os dois lugares. */
'use strict';
const PBN_CORE_VERSION = 4;
const MERGE_INK = {T:0, frac:0.3, wL:0.45};
let SMOOTH_R = 4;
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------------- níveis ---------------- */
const LINES = {
  0: {name:'Nenhuma', info:'só as divisões'},
  1: {name:'Leves',   info:'só o principal', gam:2.8},
  2: {name:'Normais', info:'livro de colorir', gam:4.5},
  3: {name:'Fortes',  info:'mais detalhes', gam:6.5}
};
const LEVELS = {
  facil:   {name:'Fácil',   info:'14 cores · áreas grandes', A:1100, colors:14, minFrac:1/450,  blur:6, maj:3},
  medio:   {name:'Médio',   info:'22 cores',                 A:1300, colors:22, minFrac:1/1100, blur:5, maj:3},
  dificil: {name:'Difícil', info:'32 cores · mais detalhes', A:1500, colors:32, minFrac:1/2300, blur:4, maj:2},
  expert:  {name:'Expert',  info:'44 cores · muito detalhe', A:1700, colors:44, minFrac:1/4000, blur:3, maj:2}
};

/* ---------------- cor ---------------- */
function rgb2lab(r, g, b){
  r /= 255; g /= 255; b /= 255;
  r = r > 0.04045 ? ((r + 0.055) / 1.055) ** 2.4 : r / 12.92;
  g = g > 0.04045 ? ((g + 0.055) / 1.055) ** 2.4 : g / 12.92;
  b = b > 0.04045 ? ((b + 0.055) / 1.055) ** 2.4 : b / 12.92;
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function rgb2hsl(r, g, b){
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn){ const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
  return [h, s, l];
}
function rng(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
const lum = c => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;

/* ---------------- imagem -> pintar por números ---------------- */
function kmeans(L, n, k, rand){
  const S = Math.min(n, 14000), idx = new Int32Array(S);
  for (let i = 0; i < S; i++) idx[i] = n <= S ? i : Math.floor(rand() * n);
  const C = new Float32Array(k * 3), D = new Float32Array(S).fill(1e12);
  let f = idx[Math.floor(rand() * S)] * 3; C[0] = L[f]; C[1] = L[f+1]; C[2] = L[f+2];
  for (let c = 1; c < k; c++){
    let sum = 0; const p = (c - 1) * 3;
    for (let s = 0; s < S; s++){ const q = idx[s] * 3, a = L[q] - C[p], b = L[q+1] - C[p+1], d = L[q+2] - C[p+2], dd = a*a + b*b + d*d; if (dd < D[s]) D[s] = dd; sum += D[s]; }
    let t = rand() * sum, pick = idx[Math.floor(rand() * S)];
    if (sum > 0) for (let s = 0; s < S; s++){ t -= D[s]; if (t <= 0){ pick = idx[s]; break; } }
    C[c*3] = L[pick*3]; C[c*3+1] = L[pick*3+1]; C[c*3+2] = L[pick*3+2];
  }
  const sums = new Float64Array(k * 3), cnt = new Int32Array(k);
  for (let it = 0; it < 14; it++){
    sums.fill(0); cnt.fill(0);
    for (let s = 0; s < S; s++){
      const q = idx[s] * 3; let best = 0, bd = 1e18;
      for (let c = 0; c < k; c++){ const a = L[q] - C[c*3], b = L[q+1] - C[c*3+1], d = L[q+2] - C[c*3+2], dd = a*a + b*b + d*d; if (dd < bd){ bd = dd; best = c; } }
      sums[best*3] += L[q]; sums[best*3+1] += L[q+1]; sums[best*3+2] += L[q+2]; cnt[best]++;
    }
    let moved = 0;
    for (let c = 0; c < k; c++) if (cnt[c]){ for (let j = 0; j < 3; j++){ const v = sums[c*3+j] / cnt[c]; moved += Math.abs(v - C[c*3+j]); C[c*3+j] = v; } }
    if (moved < 0.5) break;
  }
  return C;
}

function kmeansW(L, Wt, m, k, rand){
  const C = new Float32Array(k * 3), D = new Float32Array(m).fill(1e12);
  let f = Math.floor(rand() * m) * 3; C[0] = L[f]; C[1] = L[f+1]; C[2] = L[f+2];
  for (let c = 1; c < k; c++){ let sum = 0; const p = (c - 1) * 3;
    for (let s = 0; s < m; s++){ const q = s * 3, a = L[q] - C[p], b = L[q+1] - C[p+1], d = L[q+2] - C[p+2], dd = a*a + b*b + d*d; if (dd < D[s]) D[s] = dd; sum += D[s] * Wt[s]; }
    let t = rand() * sum, pick = Math.floor(rand() * m);
    if (sum > 0) for (let s = 0; s < m; s++){ t -= D[s] * Wt[s]; if (t <= 0){ pick = s; break; } }
    C[c*3] = L[pick*3]; C[c*3+1] = L[pick*3+1]; C[c*3+2] = L[pick*3+2]; }
  const sums = new Float64Array(k * 3), wsum = new Float64Array(k);
  for (let it = 0; it < 16; it++){ sums.fill(0); wsum.fill(0);
    for (let s = 0; s < m; s++){ const q = s * 3; let best = 0, bd = 1e18;
      for (let c = 0; c < k; c++){ const a = L[q] - C[c*3], b = L[q+1] - C[c*3+1], d = L[q+2] - C[c*3+2], dd = a*a + b*b + d*d; if (dd < bd){ bd = dd; best = c; } }
      const w = Wt[s]; sums[best*3] += L[q] * w; sums[best*3+1] += L[q+1] * w; sums[best*3+2] += L[q+2] * w; wsum[best] += w; }
    let moved = 0;
    for (let c = 0; c < k; c++) if (wsum[c]) for (let j = 0; j < 3; j++){ const v = sums[c*3+j] / wsum[c]; moved += Math.abs(v - C[c*3+j]); C[c*3+j] = v; }
    if (moved < 0.3) break; }
  return C;
}

function modeFilter(lab, w, h, k, r = 1){
  const out = new Uint8Array(lab.length), cnt = new Int32Array(k), nb = new Int32Array((2 * r + 1) ** 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const self = lab[y*w + x]; if (self === 255){ out[y*w + x] = 255; continue; }
    let m = 0;
    for (let dy = -r; dy <= r; dy++){ const yy = y + dy; if (yy < 0 || yy >= h) continue;
      for (let dx = -r; dx <= r; dx++){ const xx = x + dx; if (xx < 0 || xx >= w) continue; const v = lab[yy*w + xx]; if (v === 255) continue; nb[m++] = v; cnt[v]++; } }
    let best = self, bc = cnt[self];
    for (let i = 0; i < m; i++){ const v = nb[i]; if (cnt[v] > bc){ bc = cnt[v]; best = v; } }
    for (let i = 0; i < m; i++) cnt[nb[i]] = 0;
    out[y*w + x] = best;
  }
  return out;
}

function components(lab, w, h){
  const n = w * h, comp = new Int32Array(n).fill(-1), stack = new Int32Array(n), sizes = []; let id = 0;
  for (let i = 0; i < n; i++){
    if (comp[i] !== -1 || lab[i] === 255) continue;
    const L = lab[i]; let sp = 0, sz = 0; stack[sp++] = i; comp[i] = id;
    while (sp){
      const p = stack[--sp]; sz++; const x = p % w;
      if (x > 0 && comp[p-1] === -1 && lab[p-1] === L){ comp[p-1] = id; stack[sp++] = p - 1; }
      if (x < w - 1 && comp[p+1] === -1 && lab[p+1] === L){ comp[p+1] = id; stack[sp++] = p + 1; }
      if (p >= w && comp[p-w] === -1 && lab[p-w] === L){ comp[p-w] = id; stack[sp++] = p - w; }
      if (p + w < n && comp[p+w] === -1 && lab[p+w] === L){ comp[p+w] = id; stack[sp++] = p + w; }
    }
    sizes.push(sz); id++;
  }
  return {comp, sizes, count:id};
}

function cleanup(lab, w, h, k, minArea){
  const n = w * h;
  for (let it = 0; it < 10; it++){
    const {comp, sizes, count} = components(lab, w, h);
    const interior = new Int32Array(count);
    for (let i = w; i < n - w; i++){ const x = i % w; if (x === 0 || x === w - 1) continue; const c = comp[i];
      if (comp[i-1] === c && comp[i+1] === c && comp[i-w] === c && comp[i+w] === c) interior[c]++; }
    const small = new Uint8Array(count); let any = false;
    for (let c = 0; c < count; c++) if (sizes[c] < minArea || interior[c] < 2){ small[c] = 1; any = true; }
    if (!any) break;
    const votes = new Map();
    const vote = (c, j) => { const cj = comp[j]; if (cj === c) return; let v = votes.get(c); if (!v){ v = new Float32Array(k); votes.set(c, v); } v[lab[j]] += small[cj] ? 0.2 : 1; };
    for (let i = 0; i < n; i++){ const c = comp[i]; if (!small[c]) continue; const x = i % w;
      if (x > 0) vote(c, i - 1); if (x < w - 1) vote(c, i + 1); if (i >= w) vote(c, i - w); if (i + w < n) vote(c, i + w); }
    const nl = new Int16Array(count).fill(-1);
    for (const [c, v] of votes){ let best = -1, bv = 0; for (let q = 0; q < k; q++) if (v[q] > bv){ bv = v[q]; best = q; } nl[c] = best; }
    let changed = false;
    for (let i = 0; i < n; i++){ const t = nl[comp[i]]; if (t >= 0 && t !== lab[i]){ lab[i] = t; changed = true; } }
    if (!changed) break;
  }
}

// média numa janela (2r+1)x(2r+1)
function boxMean(src, w, h, r){
  const S = boxSum(src, w, h, r);
  for (let y = 0; y < h; y++){ const cy = Math.min(y + r, h - 1) - Math.max(y - r, 0) + 1;
    for (let x = 0; x < w; x++) S[y * w + x] /= cy * (Math.min(x + r, w - 1) - Math.max(x - r, 0) + 1); }
  return S;
}
// esboço a lápis: cinza dividido pelo cinza desfocado (o traço aparece suave e contínuo, sem virar preto e branco)
function sketchLines(Y, w, h, A, gam){
  const n = w * h, sk = new Uint8Array(n); if (!gam) return sk;
  const Yp = boxMean(Y, w, h, 1), r = Math.max(2, Math.round(3 * A / 1300 / 1.15));
  let B = Yp; for (let k = 0; k < 3; k++) B = boxMean(B, w, h, r);
  const e = 0.07;
  for (let i = 0; i < n; i++){ let d = (Yp[i] + e) / (B[i] + e); d = (d - 0.12) / 0.81; d = d < 0 ? 0 : d > 1 ? 1 : d;
    const v = Math.round((1 - Math.pow(d, gam)) * 255); sk[i] = v < 18 ? 0 : v; }
  return sk;
}
// aumenta o mapa de áreas com bordas lisas (voto suave na vizinhança) e o traço com interpolação
function upsampleProject(p, f){
  const w = p.w, h = p.h, W = Math.round(w * f), H = Math.round(h * f), L = p.lab, n = w * h;
  const lab = new Uint8Array(W * H), sk = p.sk ? new Uint8Array(W * H) : null, bnd = new Uint8Array(n), near = new Uint8Array(n);
  for (let i = 0; i < n; i++){ const x = i % w, v = L[i];
    if ((x > 0 && L[i-1] !== v) || (x < w - 1 && L[i+1] !== v) || (i >= w && L[i-w] !== v) || (i + w < n && L[i+w] !== v)) bnd[i] = 1; }
  for (let i = 0; i < n; i++){ if (!bnd[i]) continue; const x = i % w; near[i] = 1;
    if (x > 0) near[i-1] = 1; if (x < w - 1) near[i+1] = 1; if (i >= w) near[i-w] = 1; if (i + w < n) near[i+w] = 1; }
  const votes = new Float32Array(256), used = new Uint8Array(32), S2 = 2 * 1.0 * 1.0;
  for (let Yy = 0; Yy < H; Yy++){ const sy = (Yy + 0.5) / f - 0.5, iy = Math.min(h - 1, Math.max(0, Math.round(sy)));
    const y0 = Math.max(0, Math.min(h - 2, Math.floor(sy))), fy = Math.min(1, Math.max(0, sy - y0));
    for (let X = 0; X < W; X++){ const sx = (X + 0.5) / f - 0.5, ix = Math.min(w - 1, Math.max(0, Math.round(sx))), o = Yy * W + X, ni = iy * w + ix;
      if (sk){ const x0 = Math.max(0, Math.min(w - 2, Math.floor(sx))), fx = Math.min(1, Math.max(0, sx - x0)), q = y0 * w + x0;
        sk[o] = Math.round((p.sk[q] * (1 - fx) + p.sk[q+1] * fx) * (1 - fy) + (p.sk[q+w] * (1 - fx) + p.sk[q+w+1] * fx) * fy); }
      if (!near[ni]){ lab[o] = L[ni]; continue; }
      let nu = 0;
      for (let dy = -2; dy <= 2; dy++){ const yy = iy + dy; if (yy < 0 || yy >= h) continue; const ey = (yy - sy) * (yy - sy);
        for (let dx = -2; dx <= 2; dx++){ const xx = ix + dx; if (xx < 0 || xx >= w) continue;
          const l = L[yy * w + xx], wt = Math.exp(-(ey + (xx - sx) * (xx - sx)) / S2); if (votes[l] === 0 && nu < 32) used[nu++] = l; votes[l] += wt; } }
      let best = L[ni], bv = -1; for (let k = 0; k < nu; k++){ const l = used[k]; if (votes[l] > bv){ bv = votes[l]; best = l; } votes[l] = 0; }
      lab[o] = best; } }
  return {lab, sk, W, H};
}

// máximo / mínimo numa janela quadrada (separável)
function maxMin(src, w, h, r, isMax){
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++){ const o = y * w;
    for (let x = 0; x < w; x++){ let v = src[o + x]; const a = Math.max(0, x - r), b = Math.min(w - 1, x + r);
      for (let k = a; k <= b; k++){ const u = src[o + k]; if (isMax ? u > v : u < v) v = u; } tmp[o + x] = v; } }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++){ let v = tmp[y * w + x]; const a = Math.max(0, y - r), b = Math.min(h - 1, y + r);
    for (let k = a; k <= b; k++){ const u = tmp[k * w + x]; if (isMax ? u > v : u < v) v = u; } out[y * w + x] = v; }
  return out;
}
// componentes 8-conectados de uma máscara: id por pixel, tamanho e caixa de cada um
function label8(mask, w, h){
  const n = w * h, id = new Int32Array(n).fill(-1), st = new Int32Array(n), cnt = [], bw = [], bh = []; let c = 0;
  for (let i = 0; i < n; i++){ if (!mask[i] || id[i] >= 0) continue; let sp = 0, k = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[sp++] = i; id[i] = c;
    while (sp){ const p = st[--sp]; k++; const px = p % w, py = (p / w) | 0; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
      for (let dy = -1; dy <= 1; dy++){ const yy = py + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++){ const xx = px + dx; if (xx < 0 || xx >= w) continue; const q = yy * w + xx; if (mask[q] && id[q] < 0){ id[q] = c; st[sp++] = q; } } } }
    cnt.push(k); bw.push(x1 - x0 + 1); bh.push(y1 - y0 + 1); c++; }
  return {id, cnt, bw, bh, count:c};
}
// traço fino do desenho: só o que é estreito e mais escuro que os dois lados (manchas grandes de sombra ficam de fora)
function thinLines(Y, w, h, A, thick){
  const n = w * h, r = Math.max(2, Math.round(3 * A / 1300));
  const close = (rr) => maxMin(maxMin(Y, w, h, rr, true), w, h, rr, false);
  const c1 = close(r), bh = new Float32Array(n);
  for (let i = 0; i < n; i++){ let g = (200 - Y[i]) / 60; g = g < 0 ? 0 : g > 1 ? 1 : g; bh[i] = (c1[i] - Y[i]) * g; }
  if (thick){ const c2 = close(2 * r); for (let i = 0; i < n; i++){ let g = (90 - Y[i]) / 40; g = g < 0 ? 0 : g > 1 ? 1 : g; const v = (c2[i] - Y[i]) * g * 0.85; if (v > bh[i]) bh[i] = v; } }
  const lo = 16, hi = 38, weak = new Uint8Array(n); for (let i = 0; i < n; i++) weak[i] = bh[i] >= lo ? 1 : 0;
  let L = label8(weak, w, h); const keep = new Uint8Array(L.count);
  for (let i = 0; i < n; i++) if (bh[i] >= hi && L.id[i] >= 0) keep[L.id[i]] = 1;
  const span = c => Math.max(L.bw[c], L.bh[c]);
  const m = new Uint8Array(n); for (let i = 0; i < n; i++){ const c = L.id[i]; if (c >= 0 && keep[c] && span(c) >= A / 90) m[i] = 1; }
  // risquinhos curtos em área cheia de risquinhos (textura) somem
  L = label8(m, w, h); const sh = new Float32Array(n);
  for (let i = 0; i < n; i++){ const c = L.id[i]; if (c >= 0 && Math.max(L.bw[c], L.bh[c]) < A / 22) sh[i] = 1; }
  const R = Math.round(A / 40), D = boxSum(sh, w, h, R), area = (2 * R + 1) ** 2;
  for (let i = 0; i < n; i++) if (sh[i] && D[i] / area > 0.10) m[i] = 0;
  // emaranhados (chão, pedra, textura): muito traço dentro da própria caixa
  L = label8(m, w, h);
  for (let i = 0; i < n; i++){ const c = L.id[i]; if (c < 0) continue; const bw = L.bw[c], bhh = L.bh[c];
    if (L.cnt[c] / (bw * bhh) > 0.16 && Math.max(bw, bhh) < A / 2.5) m[i] = 0; }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) if (m[i]){ let v = (bh[i] - lo) / (hi * 1.6 - lo); out[i] = v < 0 ? 0 : v > 1 ? 1 : v; }
  { // textura tem traços em todas as direções; cabelo e contorno seguem uma direção só
    const gxx = new Float32Array(n), gyy = new Float32Array(n), gxy = new Float32Array(n), dn = new Float32Array(n);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++){ const i = y * w + x;
      const gx = (out[i-w+1] + 2 * out[i+1] + out[i+w+1]) - (out[i-w-1] + 2 * out[i-1] + out[i+w-1]);
      const gy = (out[i+w-1] + 2 * out[i+w] + out[i+w+1]) - (out[i-w-1] + 2 * out[i-w] + out[i-w+1]);
      gxx[i] = gx * gx; gyy[i] = gy * gy; gxy[i] = gx * gy; }
    const rb = Math.max(4, Math.round(9 * A / 1300)), blur3 = a => { let t = a; for (let k = 0; k < 3; k++) t = boxSum(t, w, h, rb); return t; };
    const Jxx = blur3(gxx), Jyy = blur3(gyy), Jxy = blur3(gxy);
    for (let i = 0; i < n; i++) dn[i] = out[i] > 0.25 ? 1 : 0;
    const Rd = Math.round(25 * A / 1300), Dd = boxSum(dn, w, h, Rd), ad = (2 * Rd + 1) ** 2, bad = new Uint8Array(n);
    for (let i = 0; i < n; i++){ if (!m[i]) continue; const tr = Jxx[i] + Jyy[i]; if (tr <= 1e-9) continue;
      const coh = Math.sqrt((Jxx[i] - Jyy[i]) ** 2 + 4 * Jxy[i] * Jxy[i]) / tr; if (coh < 0.32 && Dd[i] / ad > 0.12) bad[i] = 1; }
    let Lc = label8(m, w, h); const nb = new Int32Array(Lc.count);
    for (let i = 0; i < n; i++) if (bad[i]) nb[Lc.id[i]]++;
    for (let i = 0; i < n; i++){ const c = Lc.id[i]; if (c < 0) continue; const sp = Math.max(Lc.bw[c], Lc.bh[c]);
      const frac = nb[c] / Lc.cnt[c];
      if (frac > (sp >= A / 6 ? 0.4 : 0.5) || (bad[i] && bh[i] < hi * 1.8)){ m[i] = 0; out[i] = 0; } }
    Lc = label8(m, w, h);
    for (let i = 0; i < n; i++){ const c = Lc.id[i]; if (c < 0) continue; const bw = Lc.bw[c], bhh = Lc.bh[c];
      if (Math.max(bw, bhh) < A / 40 || (Lc.cnt[c] / (bw * bhh) > 0.22 && Math.max(bw, bhh) < A / 8)){ m[i] = 0; out[i] = 0; } }
  }
  // borda suave (anti-serrilhado)
  const S = boxSum(out, w, h, 1), sk = new Uint8Array(n);
  for (let y = 0; y < h; y++){ const cy = (y > 0 && y < h - 1) ? 3 : 2;
    for (let x = 0; x < w; x++){ const i = y * w + x, v = Math.max(out[i], S[i] / (cy * ((x > 0 && x < w - 1) ? 3 : 2)) * 0.9) * 1.15; sk[i] = v >= 1 ? 255 : Math.round(v * 255); } }
  return sk;
}

// soma numa janela (2r+1)x(2r+1), separável
function boxSum(src, w, h, r){
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++){ const o = y * w; let s = 0;
    for (let x = 0; x <= r && x < w; x++) s += src[o + x];
    for (let x = 0; x < w; x++){ tmp[o + x] = s; const a = x - r, b = x + r + 1; if (a >= 0) s -= src[o + a]; if (b < w) s += src[o + b]; } }
  for (let x = 0; x < w; x++){ let s = 0;
    for (let y = 0; y <= r && y < h; y++) s += tmp[y * w + x];
    for (let y = 0; y < h; y++){ out[y * w + x] = s; const a = y - r, b = y + r + 1; if (a >= 0) s -= tmp[a * w + x]; if (b < h) s += tmp[b * w + x]; } }
  return out;
}

// junta áreas pequenas ou finas demais com a vizinha (sem atravessar as linhas pretas)
function compStats(lab, w, h, dist){
  const n = w * h, {comp, sizes, count} = components(lab, w, h);
    for (let i = 0; i < n; i++){ const c = comp[i]; if (c < 0){ dist[i] = 0; continue; } const x = i % w;
      const b = (x > 0 && comp[i-1] !== c) || (x < w - 1 && comp[i+1] !== c) || (i >= w && comp[i-w] !== c) || (i < n - w && comp[i+w] !== c);
      dist[i] = b ? 3 : 60000; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const i = y * w + x; let d = dist[i]; if (d <= 3) continue;
      if (x > 0) d = Math.min(d, dist[i-1] + 3); if (y > 0){ d = Math.min(d, dist[i-w] + 3); if (x > 0) d = Math.min(d, dist[i-w-1] + 4); if (x < w - 1) d = Math.min(d, dist[i-w+1] + 4); } dist[i] = d; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--){ const i = y * w + x; let d = dist[i]; if (d <= 3) continue;
      if (x < w - 1) d = Math.min(d, dist[i+1] + 3); if (y < h - 1){ d = Math.min(d, dist[i+w] + 3); if (x < w - 1) d = Math.min(d, dist[i+w+1] + 4); if (x > 0) d = Math.min(d, dist[i+w-1] + 4); } dist[i] = d; }
    const maxD = new Int32Array(count);
    for (let i = 0; i < n; i++){ const c = comp[i]; if (c >= 0 && dist[i] > maxD[c]) maxD[c] = dist[i]; }
    return {comp, sizes, count, maxD};
}
const isLiveArea = (size, maxD) => size >= 40 && maxD >= 12;
// junta áreas vizinhas de cor parecida (degradês viram uma área só)
// junta áreas vizinhas quando a divisa entre elas NÃO é uma linha do desenho (sombra, brilho, aura, degradê)
function mergeByInk(lab, w, h, Cn, inkM, T, frac){
  const n = w * h, {comp, sizes, count} = components(lab, w, h);
  const cl = new Uint8Array(count); for (let i = 0; i < n; i++){ const c = comp[i]; if (c >= 0) cl[c] = lab[i]; }
  const pairs = new Map();
  const add = (a, b, inked) => { if (a > b){ const t = a; a = b; b = t; } const key = a * count + b; let v = pairs.get(key); if (!v){ v = [0, 0]; pairs.set(key, v); } v[0]++; if (inked) v[1]++; };
  for (let i = 0; i < n; i++){ const a = comp[i]; if (a < 0) continue; const x = i % w;
    if (x < w - 1){ const b = comp[i+1]; if (b >= 0 && b !== a) add(a, b, inkM[i] || inkM[i+1]); }
    if (i + w < n){ const b = comp[i+w]; if (b >= 0 && b !== a) add(a, b, inkM[i] || inkM[i+w]); } }
  // sombra/luz muda mais o claro-escuro que a cor: o claro-escuro pesa menos
  const dE = (p, q) => { const x = (Cn[p*3] - Cn[q*3]) * MERGE_INK.wL, y = Cn[p*3+1] - Cn[q*3+1], z = Cn[p*3+2] - Cn[q*3+2]; return Math.sqrt(x*x + y*y + z*z); };
  const list = []; for (const [key, v] of pairs){ const a = Math.floor(key / count), b = key % count; list.push([a, b, v[0], v[1], dE(cl[a], cl[b])]); }
  list.sort((p, q) => p[4] - q[4]);
  const par = Int32Array.from({length:count}, (_, i) => i), sz = Float64Array.from(sizes);
  const find = a => { while (par[a] !== a){ par[a] = par[par[a]]; a = par[a]; } return a; };
  const rootCol = new Uint8Array(cl);
  for (const [a, b, tot, ink] of list){
    if (ink > tot * frac) continue;
    const ra = find(a), rb = find(b); if (ra === rb) continue;
    const d = dE(rootCol[ra], rootCol[rb]); if (d >= T) continue;
    const sa = sz[ra], sb = sz[rb];
    if (Math.min(sa, sb) > n * 0.04 && d > T * 0.6) continue;      // duas áreas grandes: só se forem quase da mesma cor
    if (sa + sb > n * 0.35 && d > T * 0.4) continue;                 // não deixa virar uma área gigante
    const [big, small] = sz[ra] >= sz[rb] ? [ra, rb] : [rb, ra];
    par[small] = big; sz[big] += sz[small];
  }
  for (let i = 0; i < n; i++){ const c = comp[i]; if (c >= 0) lab[i] = rootCol[find(c)]; }
}
function mergeSimilar(lab, w, h, Cn, T){
  const n = w * h, {comp, sizes, count} = components(lab, w, h);
  const cl = new Uint8Array(count); for (let i = 0; i < n; i++){ const c = comp[i]; if (c >= 0) cl[c] = lab[i]; }
  const adj = Array.from({length:count}, () => new Set());
  for (let i = 0; i < n; i++){ const c = comp[i]; if (c < 0) continue; const x = i % w;
    if (x < w - 1){ const d = comp[i+1]; if (d >= 0 && d !== c){ adj[c].add(d); adj[d].add(c); } }
    if (i + w < n){ const d = comp[i+w]; if (d >= 0 && d !== c){ adj[c].add(d); adj[d].add(c); } } }
  const dE = (a, b) => { const x = Cn[a*3] - Cn[b*3], y = Cn[a*3+1] - Cn[b*3+1], z = Cn[a*3+2] - Cn[b*3+2]; return Math.sqrt(x*x + y*y + z*z); };
  const order = [...Array(count).keys()].sort((a, b) => sizes[b] - sizes[a]), grp = new Int32Array(count).fill(-1);
  for (const c of order){ if (grp[c] >= 0) continue; grp[c] = c; const q = [c];
    while (q.length){ const u = q.pop(); for (const v of adj[u]) if (grp[v] < 0 && dE(cl[v], cl[c]) < T){ grp[v] = c; q.push(v); } } }
  for (let i = 0; i < n; i++){ const c = comp[i]; if (c >= 0) lab[i] = cl[grp[c]]; }
}

function cleanupArt(lab, w, h, k, minArea){
  const n = w * h, dist = new Uint16Array(n);
  for (let it = 0; it < 6; it++){
    const {comp, sizes, count, maxD} = compStats(lab, w, h, dist);
    const sIdx = new Int32Array(count).fill(-1); let ns = 0;
    for (let c = 0; c < count; c++) if (sizes[c] < minArea || maxD[c] < 12) sIdx[c] = ns++;
    if (!ns) break;
    const votes = new Float32Array(ns * k);
    const vote = (si, c, j) => { const cj = comp[j]; if (cj < 0 || cj === c) return; votes[si * k + lab[j]] += sIdx[cj] >= 0 ? 0.2 : 1; };
    for (let i = 0; i < n; i++){ const c = comp[i]; if (c < 0) continue; const si = sIdx[c]; if (si < 0) continue; const x = i % w;
      if (x > 0) vote(si, c, i - 1); if (x < w - 1) vote(si, c, i + 1); if (i >= w) vote(si, c, i - w); if (i + w < n) vote(si, c, i + w); }
    const nl = new Int16Array(count).fill(-1);
    for (let c = 0; c < count; c++){ const si = sIdx[c]; if (si < 0) continue; let best = -1, bv = 0;
      for (let q = 0; q < k; q++) if (votes[si * k + q] > bv){ bv = votes[si * k + q]; best = q; } nl[c] = best; }
    let changed = false;
    for (let i = 0; i < n; i++){ const c = comp[i]; if (c < 0) continue; const t = nl[c]; if (t >= 0 && t !== lab[i]){ lab[i] = t; changed = true; } }
    if (!changed) break;
  }
}

async function imageToProject(src, lv, seed, step, linesOpt = 2, mergeT = 14){
  const LN = LINES[linesOpt] || LINES[2];
  const sc = lv.A / Math.max(src.width, src.height);
  const w = Math.max(32, Math.round(src.width * sc)), h = Math.max(32, Math.round(src.height * sc)), n = w * h;
  const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
  const x = cvs.getContext('2d', {willReadFrequently:true});
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;

  // 1) traço: esboço a lápis
  step && step('Desenhando as linhas…'); await wait(20);
  const Y = new Float32Array(n);
  for (let i = 0; i < n; i++) Y[i] = (0.299 * d[i*4] + 0.587 * d[i*4+1] + 0.114 * d[i*4+2]) / 255;
  const sk = sketchLines(Y, w, h, lv.A, LN.gam), ink = new Uint8Array(n);

  // 2) cores suavizadas sem misturar com as linhas
  step && step('Separando as cores…'); await wait(20);
  const M = new Float32Array(n); for (let i = 0; i < n; i++) M[i] = 1 - sk[i] / 255 * 0.85;
  const SM = boxSum(M, w, h, lv.blur), B = new Uint8Array(n * 3), C = new Float32Array(n);
  for (let ch = 0; ch < 3; ch++){
    for (let i = 0; i < n; i++) C[i] = d[i*4+ch] * M[i];
    const S = boxSum(C, w, h, lv.blur);
    for (let i = 0; i < n; i++) B[i*3+ch] = SM[i] > 0.01 ? Math.round(S[i] / SM[i]) : d[i*4+ch];
  }
  const rand = rng(seed), k = lv.colors, hist = new Int32Array(32768);
  for (let i = 0; i < n; i++) if (ink[i] < 128) hist[((B[i*3] >> 3) << 10) | ((B[i*3+1] >> 3) << 5) | (B[i*3+2] >> 3)]++;
  const bins = []; for (let q = 0; q < 32768; q++) if (hist[q]) bins.push(q);
  const m = Math.max(bins.length, 1), L = new Float32Array(m * 3), Wt = new Float32Array(m);
  bins.forEach((q, j) => { const l = rgb2lab(((q >> 10) << 3) + 4, (((q >> 5) & 31) << 3) + 4, ((q & 31) << 3) + 4); L[j*3] = l[0]; L[j*3+1] = l[1]; L[j*3+2] = l[2]; Wt[j] = Math.pow(hist[q], 0.6); });
  const Cn = kmeansW(L, Wt, m, k, rand);
  const cache = new Int16Array(32768).fill(-1); let lab = new Uint8Array(n);
  for (let i = 0; i < n; i++){
    if (ink[i] >= 128){ lab[i] = 255; continue; }
    const key = ((B[i*3] >> 3) << 10) | ((B[i*3+1] >> 3) << 5) | (B[i*3+2] >> 3); let q = cache[key];
    if (q < 0){ const l = rgb2lab(((key >> 10) << 3) + 4, (((key >> 5) & 31) << 3) + 4, ((key & 31) << 3) + 4); let bd = 1e18; q = 0;
      for (let c = 0; c < k; c++){ const a = l[0] - Cn[c*3], b = l[1] - Cn[c*3+1], e = l[2] - Cn[c*3+2], dd = a*a + b*b + e*e; if (dd < bd){ bd = dd; q = c; } }
      cache[key] = q; }
    lab[i] = q;
  }
  // pixels na beirada das linhas herdam a cor da área vizinha (evita fiozinhos de cor escura grudados no traço)
  { const orig = lab.slice(); for (let i = 0; i < n; i++) if (ink[i] >= 35 && lab[i] !== 255) lab[i] = 254;
    for (let pass = 0; pass < 5; pass++){ let left = 0; const nxt = lab.slice();
      for (let i = 0; i < n; i++){ if (lab[i] !== 254) continue; const xx = i % w; let v = 254;
        if (xx > 0 && lab[i-1] < 254) v = lab[i-1]; else if (xx < w - 1 && lab[i+1] < 254) v = lab[i+1];
        else if (i >= w && lab[i-w] < 254) v = lab[i-w]; else if (i + w < n && lab[i+w] < 254) v = lab[i+w];
        if (v < 254) nxt[i] = v; else left++; }
      lab = nxt; if (!left) break; }
    for (let i = 0; i < n; i++) if (lab[i] === 254) lab[i] = orig[i]; }
  for (let p = 0; p < lv.maj; p++) lab = modeFilter(lab, w, h, k, 2);

  // 3) áreas
  step && step('Numerando as áreas…'); await wait(20);
  cleanupArt(lab, w, h, k, Math.max(25, Math.round(n * lv.minFrac)));
  if (mergeT > 0){ mergeSimilar(lab, w, h, Cn, mergeT); cleanupArt(lab, w, h, k, Math.max(25, Math.round(n * lv.minFrac))); }
  if (MERGE_INK.T > 0){ // divisas sem traço do desenho somem (sombras e degradês viram uma área só)
    const g = LN.gam ? sk : sketchLines(Y, w, h, lv.A, LINES[2].gam), im = new Uint8Array(n);
    let gs = new Float32Array(n); for (let i = 0; i < n; i++) gs[i] = g[i]; gs = boxMean(gs, w, h, 1);
    for (let i = 0; i < n; i++) if (gs[i] > 110) im[i] = 1;
    const dil = boxSum(Float32Array.from(im), w, h, 2); for (let i = 0; i < n; i++) im[i] = dil[i] > 0.5 ? 1 : 0;
    mergeByInk(lab, w, h, Cn, im, MERGE_INK.T, MERGE_INK.frac); cleanupArt(lab, w, h, k, Math.max(25, Math.round(n * lv.minFrac)));
  }
  { // cores que só sobraram em pedacinhos viram a cor mais parecida que tem área de verdade
    const {comp, sizes, count, maxD} = compStats(lab, w, h, new Uint16Array(n)), liveL = new Uint8Array(k);
    for (let i = 0; i < n; i++){ const c = comp[i]; if (c >= 0 && isLiveArea(sizes[c], maxD[c])) liveL[lab[i]] = 1; }
    const to = new Uint8Array(256); for (let q = 0; q < 256; q++) to[q] = q;
    for (let q = 0; q < k; q++) if (!liveL[q]){ let bd = 1e18, bq = -1;
      for (let r2 = 0; r2 < k; r2++) if (liveL[r2]){ const a = Cn[q*3] - Cn[r2*3], b = Cn[q*3+1] - Cn[r2*3+1], e = Cn[q*3+2] - Cn[r2*3+2], dd = a*a + b*b + e*e; if (dd < bd){ bd = dd; bq = r2; } }
      if (bq >= 0) to[q] = bq; }
    for (let i = 0; i < n; i++) lab[i] = to[lab[i]];
  }
  const sum = new Float64Array(k * 3), cnt = new Int32Array(k);
  for (let i = 0; i < n; i++){ const q = lab[i]; if (q === 255) continue; sum[q*3] += B[i*3]; sum[q*3+1] += B[i*3+1]; sum[q*3+2] += B[i*3+2]; cnt[q]++; }
  const used = []; for (let q = 0; q < k; q++) if (cnt[q]) used.push({q, c:[0,1,2].map(j => Math.round(sum[q*3+j] / cnt[q]))});
  if (!used.length) used.push({q:0, c:[255,255,255]});
  used.sort((A2, B2) => { const a = rgb2hsl(...A2.c), b = rgb2hsl(...B2.c);
    const ka = a[1] < .14 ? -1 : Math.floor(a[0] * 12) % 12, kb = b[1] < .14 ? -1 : Math.floor(b[0] * 12) % 12;
    return ka !== kb ? ka - kb : a[2] - b[2]; });
  const map = new Uint8Array(256).fill(255); used.forEach((u, i) => map[u.q] = i);
  for (let i = 0; i < n; i++) lab[i] = map[lab[i]];
  smoothLabels(lab, w, h, SMOOTH_R);
  return {v:4, w, h, lab, sk, lines:linesOpt, pal:used.map(u => u.c), src:cvs.toDataURL('image/jpeg', 0.95)};
}

function detectLines(src){
  const sc = Math.min(1, 700 / Math.max(src.width, src.height)), w = Math.max(16, Math.round(src.width * sc)), h = Math.max(16, Math.round(src.height * sc));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', {willReadFrequently:true});
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, Y = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) Y[i] = (0.299 * d[i*4] + 0.587 * d[i*4+1] + 0.114 * d[i*4+2]) / 255;
  const sk = sketchLines(Y, w, h, 700, LINES[2].gam); let k = 0; for (let i = 0; i < sk.length; i++) if (sk[i] > 128) k++;
  return k / sk.length < 0.03 ? 3 : 2;       // imagem clarinha/pouco traço: linhas fortes
}

/* ---------------- traço limpo (estilo livro de colorir) ---------------- */
// distância (em pixels, aproximada) até o pixel marcado mais próximo
function chamfer(mask, W, H){
  const N = W * H, d = new Float32Array(N), D2 = Math.SQRT2;
  for (let i = 0; i < N; i++) d[i] = mask[i] ? 0 : 1e9;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const i = y * W + x; let v = d[i]; if (!v) continue;
    if (x > 0 && d[i-1] + 1 < v) v = d[i-1] + 1;
    if (y > 0){ if (d[i-W] + 1 < v) v = d[i-W] + 1; if (x > 0 && d[i-W-1] + D2 < v) v = d[i-W-1] + D2; if (x < W - 1 && d[i-W+1] + D2 < v) v = d[i-W+1] + D2; }
    d[i] = v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--){ const i = y * W + x; let v = d[i]; if (!v) continue;
    if (x < W - 1 && d[i+1] + 1 < v) v = d[i+1] + 1;
    if (y < H - 1){ if (d[i+W] + 1 < v) v = d[i+W] + 1; if (x < W - 1 && d[i+W+1] + D2 < v) v = d[i+W+1] + D2; if (x > 0 && d[i+W-1] + D2 < v) v = d[i+W-1] + D2; }
    d[i] = v; }
  return d;
}
// alisa as bordas entre as áreas (cada cor desfocada; vence a mais forte em cada pixel)
function smoothLabels(lab, w, h, r){
  const n = w * h, K = 256, x0 = new Int32Array(K).fill(w), x1 = new Int32Array(K).fill(-1), y0 = new Int32Array(K).fill(h), y1 = new Int32Array(K).fill(-1);
  for (let i = 0; i < n; i++){ const q = lab[i]; if (q === 255) continue; const x = i % w, y = (i / w) | 0;
    if (x < x0[q]) x0[q] = x; if (x > x1[q]) x1[q] = x; if (y < y0[q]) y0[q] = y; if (y > y1[q]) y1[q] = y; }
  const best = new Float32Array(n).fill(-1), out = lab.slice(), m = 3 * r + 1;
  for (let q = 0; q < 255; q++){ if (x1[q] < 0) continue;
    const ax = Math.max(0, x0[q] - m), bx = Math.min(w - 1, x1[q] + m), ay = Math.max(0, y0[q] - m), by = Math.min(h - 1, y1[q] + m), bw = bx - ax + 1, bh = by - ay + 1;
    let t = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (lab[(ay + y) * w + ax + x] === q) t[y * bw + x] = 1;
    for (let k = 0; k < 3; k++) t = boxMean(t, bw, bh, r);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++){ const v = t[y * bw + x], i = (ay + y) * w + ax + x;
      if (v > best[i] && lab[i] !== 255){ best[i] = v; out[i] = q; } } }
  lab.set(out);
}
// traço do desenho limpo: só os riscos firmes, em preto, com borda suave; tira manchas e sujeirinha
function cleanInk(sk, W, H){
  const N = W * H, sc = W / 2600; let s = new Float32Array(N); for (let i = 0; i < N; i++) s[i] = sk[i];
  for (let k = 0; k < 3; k++) s = boxMean(s, W, H, 1);
  const m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = s[i] > 122 ? 1 : 0;
  const L = label8(m, W, H), minC = 90 * sc * sc, minS = W / 45, keep = new Uint8Array(N);
  for (let i = 0; i < N; i++){ const c = L.id[i]; if (c >= 0 && L.cnt[c] >= minC && Math.max(L.bw[c], L.bh[c]) >= minS) keep[i] = 1; }
  const near = boxSum(Float32Array.from(keep), W, H, 2), out = new Uint8Array(N);
  for (let i = 0; i < N; i++){ if (near[i] < 0.5) continue; let a = (s[i] - 95) / 55; out[i] = a <= 0 ? 0 : a >= 1 ? 255 : Math.round(a * 255); }
  return out;
}
// linhas entre áreas: finas; entre cores bem diferentes: contorno mais grosso. Devolve opacidade 0..255
function regionLines(ids, W, H, regCol, live, pal){
  const N = W * H, L = pal.map(c => rgb2lab(...c)), K = pal.length, strong = new Uint8Array(K * K);
  for (let a = 0; a < K; a++) for (let b = 0; b < K; b++){ const d0 = L[a][0] - L[b][0], d1 = L[a][1] - L[b][1], d2 = L[a][2] - L[b][2]; strong[a * K + b] = d0*d0 + d1*d1 + d2*d2 > 900 ? 1 : 0; }
  const bd = new Uint8Array(N), st = new Uint8Array(N);
  const mark = (i, j) => { const a = ids[i], b = ids[j]; if (a === b || a < 0 || b < 0 || !live[a] || !live[b]) return;
    bd[i] = bd[j] = 1; if (strong[regCol[a] * K + regCol[b]]) st[i] = st[j] = 1; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const i = y * W + x; if (x < W - 1) mark(i, i + 1); if (y < H - 1) mark(i, i + W); }
  const dT = chamfer(bd, W, H), dS = chamfer(st, W, H), thick = Math.max(1.4, 1.9 * W / 2600), out = new Uint8Array(N);
  for (let i = 0; i < N; i++){ let a = Math.min(1, Math.max(0, 0.9 - dT[i])) * 0.85, b = Math.min(1, Math.max(0, thick + 0.5 - (dS[i] + 0.5)));
    const v = a > b ? a : b; if (v > 0) out[i] = Math.round(v * 255); }
  return out;
}

/* ---------------- linhas por IA dentro do site (modelo lineart.onnx + onnxruntime-web) ---------------- */
let _aiSess = null;
async function aiSession(base){
  if (_aiSess) return _aiSess;
  if (!window.ort) throw new Error('onnxruntime não carregou');
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = base;
  _aiSess = await ort.InferenceSession.create(base + 'lineart.onnx', {executionProviders:['wasm']});
  return _aiSess;
}
// devolve um canvas (mesmo tamanho da imagem) com as linhas pretas em fundo branco
async function aiLineArt(src, base, maxSide = 1280){
  const sess = await aiSession(base), s = Math.min(1, maxSide / Math.max(src.width, src.height));
  const W = Math.max(8, Math.round(src.width * s / 8) * 8), H = Math.max(8, Math.round(src.height * s / 8) * 8);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', {willReadFrequently:true});
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, n = W * H, inp = new Float32Array(3 * n);
  for (let i = 0; i < n; i++){ inp[i] = d[i*4] / 255; inp[n + i] = d[i*4+1] / 255; inp[2*n + i] = d[i*4+2] / 255; }
  const out = (await sess.run({img:new ort.Tensor('float32', inp, [1, 3, H, W])})).line.data;
  const im = x.createImageData(W, H), o = im.data;
  for (let i = 0; i < n; i++){ let v = 255 - Math.min(255, Math.max(0, out[i] * 255)); v = Math.min(1, Math.max(0, (v - 18) / 90)); const g = Math.round(255 * (1 - Math.pow(v, 0.8)));
    o[i*4] = o[i*4+1] = o[i*4+2] = g; o[i*4+3] = 255; }
  x.putImageData(im, 0, 0);
  const r = document.createElement('canvas'); r.width = src.width; r.height = src.height; const rx = r.getContext('2d'); rx.imageSmoothingQuality = 'high'; rx.drawImage(c, 0, 0, src.width, src.height);
  return r;
}

/* ---------------- modo "desenho em linhas" (linhas prontas feitas por IA) ----------------
   As áreas vêm das linhas; as cores vêm da imagem original (encaixada por cima das linhas). */
function grayOf(canvas){
  const x = canvas.getContext('2d', {willReadFrequently:true}), d = x.getImageData(0, 0, canvas.width, canvas.height).data, n = canvas.width * canvas.height, g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = 0.299 * d[i*4] + 0.587 * d[i*4+1] + 0.114 * d[i*4+2];
  return g;
}
function shrinkTo(src, w, h, W, H){ // média de blocos (para o encaixe)
  const out = new Float32Array(W * H), cnt = new Float32Array(W * H);
  for (let y = 0; y < h; y++){ const Y = Math.min(H - 1, (y * H / h) | 0);
    for (let x = 0; x < w; x++){ const o = Y * W + Math.min(W - 1, (x * W / w) | 0); out[o] += src[y * w + x]; cnt[o]++; } }
  for (let i = 0; i < W * H; i++) out[i] /= cnt[i] || 1; return out;
}
function sobelMag(Y, w, h){
  const m = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++){ const i = y * w + x;
    const gx = (Y[i-w+1] + 2 * Y[i+1] + Y[i+w+1]) - (Y[i-w-1] + 2 * Y[i-1] + Y[i+w-1]);
    const gy = (Y[i+w-1] + 2 * Y[i+w] + Y[i+w+1]) - (Y[i-w-1] + 2 * Y[i-w] + Y[i-w+1]); m[i] = Math.sqrt(gx * gx + gy * gy); }
  return m;
}
// acha escala e deslocamento que encaixam a imagem original nas linhas da IA
function alignToLines(lineG, origG, w, h){
  const prep = (W) => { const H = Math.max(8, Math.round(h * W / w));
    let a = shrinkTo(lineG, w, h, W, H); for (let i = 0; i < a.length; i++) a[i] = 255 - a[i]; a = boxMean(a, W, H, 1);
    let b = sobelMag(shrinkTo(origG, w, h, W, H), W, H); b = boxMean(b, W, H, 1);
    const norm = v => { let m = 0; for (const t of v) m += t; m /= v.length; let sd = 0; for (let i = 0; i < v.length; i++){ v[i] -= m; sd += v[i] * v[i]; } sd = Math.sqrt(sd / v.length) || 1; for (let i = 0; i < v.length; i++) v[i] /= sd; };
    norm(a); norm(b); return {a, b, W, H}; };
  const score = (P, s, tx, ty, step) => { const {a, b, W, H} = P, cx = W / 2, cy = H / 2; let sum = 0, k = 0;
    for (let y = 0; y < H; y += step){ const oy = Math.round(cy + s * (y - cy) + ty); if (oy < 0 || oy >= H) continue;
      for (let x = 0; x < W; x += step){ const ox = Math.round(cx + s * (x - cx) + tx); if (ox < 0 || ox >= W) continue; sum += a[y * W + x] * b[oy * W + ox]; k++; } }
    return k ? sum / k : -1e9; };
  const P1 = prep(110); let best = {v:-1e9, s:1, tx:0, ty:0};
  const R1 = Math.round(P1.W * 0.12);
  for (let s = 0.84; s <= 1.161; s += 0.02) for (let ty = -R1; ty <= R1; ty++) for (let tx = -R1; tx <= R1; tx++){
    const v = score(P1, s, tx, ty, 2); if (v > best.v) best = {v, s, tx, ty}; }
  const P2 = prep(300), f = P2.W / P1.W; let b2 = {v:-1e9, s:best.s, tx:best.tx * f, ty:best.ty * f};
  for (let s = best.s - 0.02; s <= best.s + 0.021; s += 0.005) for (let ty = Math.round(best.ty * f) - 4; ty <= Math.round(best.ty * f) + 4; ty++) for (let tx = Math.round(best.tx * f) - 4; tx <= Math.round(best.tx * f) + 4; tx++){
    const v = score(P2, s, tx, ty, 2); if (v > b2.v) b2 = {v, s, tx, ty}; }
  return {s:b2.s, tx:b2.tx / P2.W, ty:b2.ty / P2.H};
}
// ajuste fino por partes: cada pedaço da foto procura o melhor encaixe nas linhas (campo de deslocamento suave).
// base(x,y) -> posição na foto (pixels da imagem cheia); devolve uma função refinada.
function warpLevel(lineG, origG, w, h, base, W, G, R, win, pen){
  const H = Math.max(8, Math.round(h * W / w)), f = w / W;
  let a = shrinkTo(lineG, w, h, W, H); for (let i = 0; i < a.length; i++) a[i] = 255 - a[i]; a = boxMean(a, W, H, 1);
  let b = sobelMag(shrinkTo(origG, w, h, W, H), W, H); b = boxMean(b, W, H, 1);
  const nrm = v => { let m = 0; for (const t of v) m += t; m /= v.length; let sd = 0; for (let i = 0; i < v.length; i++){ v[i] -= m; sd += v[i] * v[i]; } sd = Math.sqrt(sd / v.length) || 1; for (let i = 0; i < v.length; i++) v[i] /= sd; };
  nrm(a); nrm(b);
  const gx = Math.ceil(W / G) + 1, gy = Math.ceil(H / G) + 1, dx = new Float32Array(gx * gy), dy = new Float32Array(gx * gy), conf = new Float32Array(gx * gy);
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++){
    const px = Math.min(W - 1, i * G), py = Math.min(H - 1, j * G), pts = [];
    for (let y = Math.max(0, py - win); y < Math.min(H, py + win); y += 2) for (let x = Math.max(0, px - win); x < Math.min(W, px + win); x += 2){
      const av = a[y * W + x]; if (av <= 0.3) continue; const m = base(x * f, y * f); pts.push(av, m[0] / f, m[1] / f); }
    let energy = 0; for (let t = 0; t < pts.length; t += 3) energy += pts[t];
    let best = -1e9, bx = 0, by = 0, zero = 0;
    for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++){ let sum = 0;
      for (let t = 0; t < pts.length; t += 3){ const sx = Math.round(pts[t+1] + ox), sy = Math.round(pts[t+2] + oy); if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue; sum += pts[t] * b[sy * W + sx]; }
      sum -= pen * Math.sqrt(ox * ox + oy * oy) * energy / 50; if (!ox && !oy) zero = sum; if (sum > best){ best = sum; bx = ox; by = oy; } }
    const k = j * gx + i; dx[k] = bx; dy[k] = by; conf[k] = energy > 25 && best > zero ? 1 : 0.15; }
  const med = (src) => { const out = new Float32Array(src.length); for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++){ const v = [];
      for (let yy = Math.max(0, j - 1); yy <= Math.min(gy - 1, j + 1); yy++) for (let xx = Math.max(0, i - 1); xx <= Math.min(gx - 1, i + 1); xx++) v.push(src[yy * gx + xx]);
      v.sort((p, q) => p - q); out[j * gx + i] = v[v.length >> 1]; } return out; };
  let fx = med(dx), fy = med(dy);
  for (let it = 0; it < 3; it++){ const nx = new Float32Array(fx.length), ny = new Float32Array(fy.length);
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++){ let sx = 0, sy = 0, sw = 0;
      for (let yy = Math.max(0, j - 1); yy <= Math.min(gy - 1, j + 1); yy++) for (let xx = Math.max(0, i - 1); xx <= Math.min(gx - 1, i + 1); xx++){ const k = yy * gx + xx, wt = conf[k] * (k === j * gx + i ? 2 : 1); sx += fx[k] * wt; sy += fy[k] * wt; sw += wt; }
      nx[j * gx + i] = sx / sw; ny[j * gx + i] = sy / sw; }
    fx = nx; fy = ny; }
  return (x, y) => { const u = x / f / G, v = y / f / G, i0 = Math.max(0, Math.min(gx - 2, Math.floor(u))), j0 = Math.max(0, Math.min(gy - 2, Math.floor(v))), tu = Math.min(1, Math.max(0, u - i0)), tv = Math.min(1, Math.max(0, v - j0));
    const k = j0 * gx + i0, ix = (fx[k] * (1 - tu) + fx[k+1] * tu) * (1 - tv) + (fx[k+gx] * (1 - tu) + fx[k+gx+1] * tu) * tv, iy = (fy[k] * (1 - tu) + fy[k+1] * tu) * (1 - tv) + (fy[k+gx] * (1 - tu) + fy[k+gx+1] * tu) * tv;
    const m = base(x, y); return [m[0] + ix * f, m[1] + iy * f]; };
}
function localWarp(lineG, origG, w, h, al){
  const cx = w / 2, cy = h / 2, glob = (x, y) => [cx + al.s * (x - cx) + al.tx * w, cy + al.s * (y - cy) + al.ty * h];
  const l1 = warpLevel(lineG, origG, w, h, glob, 300, 20, 9, 18, 0.6);
  const l2 = warpLevel(lineG, origG, w, h, l1, 600, 18, 5, 16, 0.5);
  return warpLevel(lineG, origG, w, h, l2, Math.min(1000, w), 18, 3, 14, 0.4);
}
const hueSort = (A, B) => { const a = rgb2hsl(...A), b = rgb2hsl(...B);
  const ka = a[1] < .14 ? -1 : Math.floor(a[0] * 12) % 12, kb = b[1] < .14 ? -1 : Math.floor(b[0] * 12) % 12; return ka !== kb ? ka - kb : a[2] - b[2]; };
async function lineArtProject(lineSrc, origSrc, lv, step, aligned){
  const sc = Math.min(1, 2000 / Math.max(lineSrc.width, lineSrc.height)), w = Math.round(lineSrc.width * sc), h = Math.round(lineSrc.height * sc), n = w * h;
  const mk = (src) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', {willReadFrequently:true});
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h); return c; };
  const LC = mk(lineSrc), OC = mk(origSrc), lg = grayOf(LC), od = OC.getContext('2d').getImageData(0, 0, w, h).data, og = grayOf(OC);
  step && step('Encaixando as cores…'); await wait(20);
  const mx = new Float32Array(n), my = new Float32Array(n);
  if (aligned){ for (let i = 0; i < n; i++){ mx[i] = i % w; my[i] = (i / w) | 0; } }
  else { const al = alignToLines(lg, og, w, h), lw = localWarp(lg, og, w, h, al), cx0 = w / 2, cy0 = h / 2;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2){ const m = lw(x, y), ddx = m[0] - x, ddy = m[1] - y;
    for (let yy = y; yy < Math.min(h, y + 2); yy++) for (let xx = x; xx < Math.min(w, x + 2); xx++){ const i = yy * w + xx;
      mx[i] = Math.min(w - 1, Math.max(0, xx + ddx)); my[i] = Math.min(h - 1, Math.max(0, yy + ddy)); } } }
  // foto original moldada ao desenho da IA
  const WC = document.createElement('canvas'); WC.width = w; WC.height = h; const wx = WC.getContext('2d'), wimg = wx.createImageData(w, h), wd = wimg.data;
  for (let i = 0; i < n; i++){ const X = mx[i], Y = my[i], x0 = Math.min(w - 2, X | 0), y0 = Math.min(h - 2, Y | 0), tx = X - x0, ty = Y - y0, q = (y0 * w + x0) * 4;
    for (let ch = 0; ch < 3; ch++) wd[i*4+ch] = (od[q+ch] * (1 - tx) + od[q+4+ch] * tx) * (1 - ty) + (od[q+w*4+ch] * (1 - tx) + od[q+w*4+4+ch] * tx) * ty;
    wd[i*4+3] = 255; }
  wx.putImageData(wimg, 0, 0);
  // linhas
  const lab = new Uint8Array(n), sk = new Uint8Array(n);
  for (let i = 0; i < n; i++){ const g = lg[i]; if (g < 170) lab[i] = 255; let a = (240 - g) / 180; sk[i] = a <= 0 ? 0 : a >= 1 ? 255 : Math.round(a * 255); }
  // paleta da imagem original (cores suavizadas)
  step && step('Separando as cores…'); await wait(20);
  const B = new Uint8Array(n * 3), C = new Float32Array(n);
  for (let ch = 0; ch < 3; ch++){ for (let i = 0; i < n; i++) C[i] = od[i*4+ch]; const S = boxMean(C, w, h, 2); for (let i = 0; i < n; i++) B[i*3+ch] = Math.round(S[i]); }
  const k = Math.min(lv.colors + 4, 60), hist = new Int32Array(32768);
  for (let i = 0; i < n; i++) hist[((B[i*3] >> 3) << 10) | ((B[i*3+1] >> 3) << 5) | (B[i*3+2] >> 3)]++;
  const bins = []; for (let q = 0; q < 32768; q++) if (hist[q]) bins.push(q);
  const Lb = new Float32Array(bins.length * 3), Wt = new Float32Array(bins.length);
  bins.forEach((q, j) => { const l = rgb2lab(((q >> 10) << 3) + 4, (((q >> 5) & 31) << 3) + 4, ((q & 31) << 3) + 4); Lb[j*3] = l[0]; Lb[j*3+1] = l[1]; Lb[j*3+2] = l[2]; Wt[j] = Math.pow(hist[q], 0.6); });
  const Cn = kmeansW(Lb, Wt, bins.length, k, rng(12345)), qOf = new Uint8Array(n), cache = new Int16Array(32768).fill(-1);
  const sum = new Float64Array(k * 3), cnt = new Float64Array(k);
  for (let i = 0; i < n; i++){ const key = ((B[i*3] >> 3) << 10) | ((B[i*3+1] >> 3) << 5) | (B[i*3+2] >> 3); let q = cache[key];
    if (q < 0){ const l = rgb2lab(((key >> 10) << 3) + 4, (((key >> 5) & 31) << 3) + 4, ((key & 31) << 3) + 4); let bd = 1e18; q = 0;
      for (let c = 0; c < k; c++){ const a = l[0] - Cn[c*3], b = l[1] - Cn[c*3+1], e = l[2] - Cn[c*3+2], dd = a*a + b*b + e*e; if (dd < bd){ bd = dd; q = c; } } cache[key] = q; }
    qOf[i] = q; sum[q*3] += od[i*4]; sum[q*3+1] += od[i*4+1]; sum[q*3+2] += od[i*4+2]; cnt[q]++; }
  // áreas = brancos entre as linhas; cada uma pega a cor que mais aparece na imagem original naquele lugar
  step && step('Pintando as áreas…'); await wait(20);
  const {comp, count} = components(lab, w, h), inkM = new Uint8Array(n); for (let i = 0; i < n; i++) inkM[i] = lab[i] === 255 ? 1 : 0;
  const dist = chamfer(inkM, w, h), votes = new Float32Array(count * k), hasCore = new Uint8Array(count);
  for (let i = 0; i < n; i++){ const c = comp[i]; if (c >= 0 && dist[i] >= 3) hasCore[c] = 1; }
  for (let i = 0; i < n; i++){ const c = comp[i]; if (c < 0 || (hasCore[c] && dist[i] < 3)) continue;
    votes[c * k + qOf[Math.round(my[i]) * w + Math.round(mx[i])]] += 1; }
  const rq = new Uint8Array(count);
  for (let c = 0; c < count; c++){ let bq = 0, bv = -1; for (let q = 0; q < k; q++) if (votes[c * k + q] > bv){ bv = votes[c * k + q]; bq = q; } rq[c] = bq; }
  // paleta só com as cores usadas
  const used = new Uint8Array(k); for (let c = 0; c < count; c++) used[rq[c]] = 1;
  let pal = []; const idx = new Int16Array(k).fill(-1);
  for (let q = 0; q < k; q++) if (used[q] && cnt[q]) pal.push({q, c:[0, 1, 2].map(j => Math.round(sum[q*3+j] / cnt[q]))});
  pal.sort((A, B2) => hueSort(A.c, B2.c)); pal.forEach((p, j) => idx[p.q] = j);
  for (let c = 0; c < count; c++) rq[c] = Math.max(0, idx[rq[c]]);
  for (let i = 0; i < n; i++){ const c = comp[i]; if (c >= 0) lab[i] = rq[c]; }
  const r = {v:5, w, h, lab, sk, lines:-1, pal:pal.map(p => p.c), rid:comp, rq};
  r.photo = WC; r.src = WC.toDataURL('image/jpeg', 0.93);        // ao pintar aparece a foto original (moldada ao desenho)
  return r;
}
// desenho pronto: cores lisas + linhas por cima
function renderFlat(r){
  const w = r.w, h = r.h, n = w * h, L = r.lab, base = L.slice();
  for (let pass = 0; pass < 8; pass++){ let left = 0; const nx = base.slice();
    for (let i = 0; i < n; i++){ if (base[i] !== 255) continue; const x = i % w; let v = 255;
      if (x > 0 && base[i-1] !== 255) v = base[i-1]; else if (x < w - 1 && base[i+1] !== 255) v = base[i+1]; else if (i >= w && base[i-w] !== 255) v = base[i-w]; else if (i + w < n && base[i+w] !== 255) v = base[i+w];
      if (v !== 255) nx[i] = v; else left++; }
    base.set(nx); if (!left) break; }
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
  for (let i = 0; i < n; i++){ const p = base[i] === 255 ? [255, 255, 255] : r.pal[base[i]], a = (r.sk ? r.sk[i] : 0) / 255;
    d[i*4] = p[0] * (1 - a) + 26 * a; d[i*4+1] = p[1] * (1 - a) + 26 * a; d[i*4+2] = p[2] * (1 - a) + 26 * a; d[i*4+3] = 255; }
  x.putImageData(im, 0, 0); return c;
}
// troca a cor de uma área (site); devolve o índice da área tocada
function recolorRegion(r, c, q){ r.rq[c] = q; for (let i = 0; i < r.w * r.h; i++) if (r.rid[i] === c) r.lab[i] = q; }
// tira da paleta as cores que não sobraram em nenhuma área
function compactPalette(r){
  const used = new Uint8Array(256); for (let i = 0; i < r.lab.length; i++) if (r.lab[i] !== 255) used[r.lab[i]] = 1;
  const map = new Uint8Array(256).fill(255), pal = []; r.pal.forEach((p, q) => { if (used[q]){ map[q] = pal.length; pal.push(p); } });
  for (let i = 0; i < r.lab.length; i++) if (r.lab[i] !== 255) r.lab[i] = map[r.lab[i]];
  if (r.rq) for (let c = 0; c < r.rq.length; c++) r.rq[c] = map[r.rq[c]] === 255 ? 0 : map[r.rq[c]];
  r.pal = pal;
}

/* ---------------- pacote do catálogo (.pbn) ----------------
   Desenho já convertido, para o app abrir exatamente igual à prévia aprovada no site. */
async function gz(bytes, mode){
  const cs = mode === 'c' ? new CompressionStream('gzip') : new DecompressionStream('gzip');
  const out = new Response(new Blob([bytes]).stream().pipeThrough(cs));
  return new Uint8Array(await out.arrayBuffer());
}
async function packProject(r){
  const head = new TextEncoder().encode(JSON.stringify({v:r.v, w:r.w, h:r.h, pal:r.pal, lines:r.lines}));
  const n = r.w * r.h, buf = new Uint8Array(4 + head.length + n * 2);
  new DataView(buf.buffer).setUint32(0, head.length); buf.set(head, 4); buf.set(r.lab, 4 + head.length); buf.set(r.sk || new Uint8Array(n), 4 + head.length + n);
  return gz(buf, 'c');
}
async function unpackProject(bytes){
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await gz(bytes, 'd');
  const hl = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + hl)));
  const n = head.w * head.h, o = 4 + hl;
  return {...head, lab:bytes.slice(o, o + n), sk:bytes.slice(o + n, o + 2 * n)};
}
/* prévia simples da página em branco (usada pelo site) */
function previewPage(r, maxW = 900){
  let w = r.w, h = r.h, L = r.lab, sk = r.sk;
  if (r.v >= 4 && Math.max(w, h) < 1800){ const u = upsampleProject(r, 2); L = u.lab; sk = u.sk; w = u.W; h = u.H; }
  const N = w * h, ids = new Int32Array(N); for (let i = 0; i < N; i++) ids[i] = L[i] === 255 ? -1 : L[i];
  const live = new Uint8Array(256).fill(1), regCol = new Uint8Array(256); for (let q = 0; q < 256; q++) regCol[q] = q;
  const ed = regionLines(ids, w, h, regCol, live, r.pal), ink = r.v === 4 && sk ? cleanInk(sk, w, h) : sk;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
  for (let i = 0; i < N; i++){ const a = Math.max(ed[i], ink ? ink[i] : 0), g = Math.round(255 - a * (255 - 30) / 255);
    d[i*4] = d[i*4+1] = d[i*4+2] = g; d[i*4+3] = 255; }
  x.putImageData(im, 0, 0);
  if (w <= maxW) return c;
  const o = document.createElement('canvas'); o.width = maxW; o.height = Math.round(h * maxW / w);
  const ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(c, 0, 0, o.width, o.height); return o;
}
