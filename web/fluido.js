// Agua hecha de partículas: cada gota empuja a sus vecinas según qué tan apretadas están (relajación de doble densidad).
// Los cuerpos flotan o se hunden por esos mismos empujones. Medidas: una caja de 160 por 100.
export const W = 160, H = 100;
const R = 4.2, RHO = 1.75, K = 0.16, KN = 0.5, GRUESO = 1.15, SUB = 2;
export const MAX = 1700;

export class Fluido {
  constructor() {
    this.x = new Float32Array(MAX); this.y = new Float32Array(MAX); this.px = new Float32Array(MAX); this.py = new Float32Array(MAX); this.vx = new Float32Array(MAX); this.vy = new Float32Array(MAX); this.ro = new Float32Array(MAX); this.an = new Float32Array(MAX);
    this.cols = Math.ceil(W / R) + 2; this.filas = Math.ceil(H / R) + 2; this.cab = new Int32Array(this.cols * this.filas); this.sig = new Int32Array(MAX); this.vec = new Int32Array(64); this.q = new Float32Array(64); this.dxs = new Float32Array(64); this.dys = new Float32Array(64);
    this.gx = 0; this.gy = -1; this.reiniciar({});
  }
  reiniciar(e) {
    this.e = e; this.n = 0; this.t = 0; this.salio = 0; this.datos = {}; this.ax = 0;
    this.orilla = [[0, 0, W, 0], [0, 0, 0, H + 60], [W, 0, W, H + 60]]; this.muros = (e.muros ?? []).map((m) => [...m]); this.valvulas = (e.valvulas ?? []).map((v) => ({ ...v, abierta: Boolean(v.abierta) })); this.trazos = [];
    this.cuerpos = (e.cuerpos ?? []).map((c) => this.cuerpo(c)); for (const [x, y, w, h] of e.agua ?? []) this.llenar(x, y, w, h); this.chorros = (e.chorros ?? []).map((c) => ({ ...c, on: c.on ?? true, a: 0 })); e.inicio?.(this);
  }
  cuerpo(c) { const r = c.r ?? Math.hypot(c.w, c.h) / 2, area = c.w ? c.w * c.h : Math.PI * r * r, m = (area * c.d) / 4.2; return { vx: 0, vy: 0, a: 0, va: 0, ...c, rr: r, m, i: c.w ? (m * (c.w ** 2 + c.h ** 2)) / 12 : (m * r * r) / 2 }; }
  llenar(x, y, w, h, s = 2.05) { let f = 0; for (let j = y + 1; j < y + h; j += s * 0.9, f++) for (let i = x + 1 + (f % 2 ? s / 2 : 0); i < x + w; i += s) this.gota(i, j); }
  gota(x, y, vx = 0, vy = 0) { if (this.n >= MAX) return; const i = this.n++; this.x[i] = this.px[i] = x + Math.random() * 0.1; this.y[i] = this.py[i] = y; this.vx[i] = vx; this.vy[i] = vy; this.ro[i] = this.an[i] = 0; }
  quitar(i) { const u = --this.n; for (const a of [this.x, this.y, this.px, this.py, this.vx, this.vy, this.ro, this.an]) a[i] = a[u]; }
  *paredes() { yield* this.orilla; yield* this.muros; yield* this.trazos; for (const v of this.valvulas) if (!v.abierta) yield v.m; }
  contar(x, y, w, h) { let c = 0; for (let i = 0; i < this.n; i++) if (this.x[i] > x && this.x[i] < x + w && this.y[i] > y && this.y[i] < y + h) c++; return c; }
  nivel(x, w, desde = 0, hasta = H) { const a = []; for (let i = 0; i < this.n; i++) if (this.x[i] > x && this.x[i] < x + w && this.y[i] > desde && this.y[i] < hasta) a.push(this.y[i]); if (a.length < 6) return 0; a.sort((p, q) => p - q); return a[Math.floor(a.length * 0.96)]; }
  soplar(x, y, dx, dy, radio = 11) { for (let i = 0; i < this.n; i++) { const a = this.x[i] - x, b = this.y[i] - y, d = a * a + b * b; if (d < radio * radio) { const k = 1 - Math.sqrt(d) / radio; this.vx[i] += dx * k * 0.35; this.vy[i] += dy * k * 0.35; } } }

  paso() { for (let s = 0; s < SUB; s++) this.sub(); this.t += 1 / 60; this.e.paso?.(this); }
  sub() {
    const { x, y, px, py, vx, vy } = this, g = 0.02, gx = this.gx * g + this.ax * g, gy = this.gy * g, par = this.lista ??= []; par.length = 0; for (const p of this.paredes()) par.push(p);
    for (const c of this.chorros) if (c.on && this.n < (this.e.tope ?? 1500)) { c.a += c.cada / 120; while (c.a > 1) { c.a--; this.gota(c.x + (Math.random() - 0.5) * (c.ancho ?? 3), c.y + (Math.random() - 0.5), c.vx ?? 0, c.vy ?? -0.5); } }
    for (let i = 0; i < this.n; i++) { vx[i] += gx; vy[i] += gy; const v = Math.hypot(vx[i], vy[i]); if (v > 1.9) { vx[i] *= 1.9 / v; vy[i] *= 1.9 / v; } px[i] = x[i]; py[i] = y[i]; x[i] += vx[i]; y[i] += vy[i]; }
    const { cab, sig, cols, filas, vec, q, dxs, dys } = this; cab.fill(-1);
    for (let i = 0; i < this.n; i++) { const c = Math.min(Math.max(Math.floor(y[i] / R) + 1, 0), filas - 1) * cols + Math.min(Math.max(Math.floor(x[i] / R) + 1, 0), cols - 1); sig[i] = cab[c]; cab[c] = i; }
    for (let i = 0; i < this.n; i++) {
      const cx = Math.min(Math.max(Math.floor(x[i] / R) + 1, 0), cols - 1), cy = Math.min(Math.max(Math.floor(y[i] / R) + 1, 0), filas - 1); let ro = 0, rn = 0, m = 0;
      for (let b = Math.max(cy - 1, 0); b <= Math.min(cy + 1, filas - 1); b++) for (let a = Math.max(cx - 1, 0); a <= Math.min(cx + 1, cols - 1); a++) for (let j = cab[b * cols + a]; j >= 0; j = sig[j]) { if (j === i) continue; const dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy; if (d2 < R * R && m < 64) { const d = Math.sqrt(d2) || 0.01, z = 1 - d / R; ro += z * z; rn += z * z * z; vec[m] = j; q[m] = z; dxs[m] = dx / d; dys[m++] = dy / d; } }
      this.ro[i] = ro; const P = K * (ro - RHO), N = KN * rn; let ax = 0, ay = 0;
      for (let k = 0; k < m; k++) { let D = Math.min((P * q[k] + N * q[k] * q[k]) * 0.25, 0.5); const j = vec[k], u = (vx[i] - vx[j]) * dxs[k] + (vy[i] - vy[j]) * dys[k]; if (u > 0) D += Math.min(u, 1.5) * 0.06 * q[k]; const ex = dxs[k] * D, ey = dys[k] * D; x[j] += ex; y[j] += ey; ax -= ex; ay -= ey; }
      x[i] += ax; y[i] += ay;
    }
    this.mover(par, gx, gy);
    const dr = this.e.drena;
    for (let i = this.n - 1; i >= 0; i--) {
      for (const c of this.cuerpos) this.contra(c, i);
      for (const p of par) { const ux = p[2] - p[0], uy = p[3] - p[1], l = ux * ux + uy * uy, t = Math.min(Math.max(((x[i] - p[0]) * ux + (y[i] - p[1]) * uy) / l, 0), 1), nx = x[i] - p[0] - ux * t, ny = y[i] - p[1] - uy * t, d = Math.hypot(nx, ny);
        const a = (px[i] - p[0]) * uy - (py[i] - p[1]) * ux, b = (x[i] - p[0]) * uy - (y[i] - p[1]) * ux;   // si cruzó la pared, regresa a su lado
        if (a * b < 0 && t > 0 && t < 1) { const s = Math.sign(a) / Math.sqrt(l); x[i] = p[0] + ux * t + uy * s * GRUESO; y[i] = p[1] + uy * t - ux * s * GRUESO; } else if (d < GRUESO) { const k = GRUESO / (d || 1); x[i] = p[0] + ux * t + (d ? nx : 0.1) * k; y[i] = p[1] + uy * t + (d ? ny : 1) * k; } }
      vx[i] = x[i] - px[i]; vy[i] = y[i] - py[i];
      if (dr && x[i] > dr[0] && x[i] < dr[0] + dr[2] && y[i] > dr[1] && y[i] < dr[1] + dr[3]) { this.salio++; if (this.e.vuelve) { const c = this.e.vuelve; x[i] = px[i] = c[0] + Math.random() * c[2]; y[i] = py[i] = c[1] + Math.random() * 2; vx[i] = 0; vy[i] = -0.3; } else this.quitar(i); }
      else if (!(y[i] > -8 && y[i] < H + 80 && x[i] > -8 && x[i] < W + 8)) this.quitar(i);
    }
  }
  // Una gota contra un cuerpo: los dos se empujan.
  contra(c, i) {
    const dx = this.x[i] - c.x, dy = this.y[i] - c.y, r = c.rr + 1; if (dx * dx + dy * dy > r * r) return;
    let nx, ny, pen; if (c.w) { const s = Math.sin(c.a), k = Math.cos(c.a), u = dx * k + dy * s, v = -dx * s + dy * k, hx = c.w / 2 + 0.9, hy = c.h / 2 + 0.9; if (Math.abs(u) > hx || Math.abs(v) > hy) return; const ex = hx - Math.abs(u), ey = hy - Math.abs(v); let a = 0, b = 0; if (ex < ey) { a = Math.sign(u) || 1; pen = ex; } else { b = Math.sign(v) || 1; pen = ey; } nx = a * k - b * s; ny = a * s + b * k; } else { const d = Math.hypot(dx, dy) || 0.01; pen = c.rr + 0.9 - d; if (pen < 0) return; nx = dx / d; ny = dy / d; }
    this.x[i] += nx * pen; this.y[i] += ny * pen; if (c.fijo && !c.gira) return; const f = Math.min(pen, 0.9), rx = this.x[i] - c.x, ry = this.y[i] - c.y; if (!c.fijo) { c.vx -= (nx * f) / c.m; c.vy -= (ny * f) / c.m; } c.va -= ((rx * ny - ry * nx) * f) / c.i;
  }
  mover(par, gx, gy) {
    for (const c of this.cuerpos) {
      if (c.fijo && !c.gira) continue; if (c.gira) { c.va *= 0.997; c.a += c.va; continue; } if (c.agarrado) { c.vx = (c.agarrado[0] - c.x) * 0.16; c.vy = (c.agarrado[1] - c.y) * 0.16; } else { c.vx += gx; c.vy += gy; }
      c.vx *= 0.9985; c.vy *= 0.9985; c.va *= 0.992; const v = Math.hypot(c.vx, c.vy); if (v > 1.6) { c.vx *= 1.6 / v; c.vy *= 1.6 / v; } c.x += c.vx; c.y += c.vy; c.a += c.va;
      const puntos = c.w ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [(a * c.w) / 2, (b * c.h) / 2]) : [[0, 0]];
      for (const p of par) for (const [u, w2] of puntos) { const k = Math.cos(c.a), s = Math.sin(c.a), X = c.x + u * k - w2 * s, Y = c.y + u * s + w2 * k, ux = p[2] - p[0], uy = p[3] - p[1], l = ux * ux + uy * uy, t = Math.min(Math.max(((X - p[0]) * ux + (Y - p[1]) * uy) / l, 0), 1), nx = X - p[0] - ux * t, ny = Y - p[1] - uy * t, d = Math.hypot(nx, ny) || 0.01, r = c.w ? 0.7 : c.r + 0.5; if (d < r) { const e = r - d, a = nx / d, b = ny / d, rx = X - c.x, ry = Y - c.y, vn = (c.vx - c.va * ry) * a + (c.vy + c.va * rx) * b; c.x += a * e; c.y += b * e; if (vn < 0) { const rn = rx * b - ry * a, j = (-1.25 * vn) / (1 / c.m + (rn * rn) / c.i); c.vx += (j * a) / c.m; c.vy += (j * b) / c.m; c.va += (rn * j) / c.i; const tx = -b, vt = c.vx * tx + c.vy * a; c.vx -= tx * vt * 0.12; c.vy -= a * vt * 0.12; if (!c.w) c.va = c.va * 0.9 - (vt / c.r) * 0.1; } } }
      for (const o of this.cuerpos) { if (o === c || o.gira) continue; const dx = o.x - c.x, dy = o.y - c.y, d = Math.hypot(dx, dy) || 0.01, r = (c.w ? Math.min(c.w, c.h) / 2 : c.r) + (o.w ? Math.min(o.w, o.h) / 2 : o.r); if (d < r) { const k = o.fijo ? 1 : 0.5, e = (r - d) * k, a = dx / d, b = dy / d; c.x -= a * e; c.y -= b * e; if (!o.fijo) { o.x += a * e; o.y += b * e; } const v2 = (c.vx - o.vx) * a + (c.vy - o.vy) * b; if (v2 > 0) { const j = (1.3 * v2) / (1 / c.m + (o.fijo ? 0 : 1 / o.m)); c.vx -= (j * a) / c.m; c.vy -= (j * b) / c.m; if (o.fijo) continue; o.vx += (j * a) / o.m; o.vy += (j * b) / o.m; } } }
    }
  }
}
