// Una franja de mar en 3D: una malla de agua con perspectiva y luz. Reacciona al bajar la página y al dedo, y salpica.
import { h, quieto } from "./util.js";

const NX = 72, NZ = 13;
export class Ola {
  constructor({ alto = 150 } = {}) {
    this.el = h("canvas", { class: "ola-viva", "aria-hidden": "true" }); this.g = this.el.getContext("2d"); this.alto = alto; this.y = new Float32Array(NX * NZ); this.v = new Float32Array(NX * NZ); this.gotas = []; this.t = 0; this.px = new Float32Array(NX * NZ); this.py = new Float32Array(NX * NZ); this.yy = new Float32Array(NX * NZ);
    this.el.addEventListener("pointermove", (e) => this.tocar(e, 0.05)); this.el.addEventListener("pointerdown", (e) => this.tocar(e, 0.4)); this.antes = scrollY;
    this.alBajar = () => { const d = scrollY - this.antes; this.antes = scrollY; if (!this.ve) return; const f = Math.max(Math.min(d, 60), -60); for (let i = 0; i < NX; i++) this.v[(NZ - 2) * NX + i] += f * 0.0009 * (0.6 + Math.sin(i * 0.31 + this.t) * 0.8); if (Math.abs(f) > 14) this.salpicar(Math.random() * this.w, Math.min(Math.abs(f) / 8, 5)); this.andar(); }; addEventListener("scroll", this.alBajar, { passive: true });
    this.ver = new IntersectionObserver(([e]) => { this.ve = e.isIntersecting; if (this.ve) this.andar(); }); this.ver.observe(this.el);
    this.medir = new ResizeObserver(() => { const r = Math.min(devicePixelRatio || 1, 1.5); this.w = this.el.clientWidth; this.el.width = this.w * r; this.el.height = this.alto * r; this.g.setTransform(r, 0, 0, r, 0, 0); this.pintar(); }); this.medir.observe(this.el);
  }
  tocar(e, f) { const r = this.el.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, j = Math.min(Math.max(Math.round(((e.clientY - r.top) / r.height - 0.25) * 1.3 * NZ), 1), NZ - 2), i = Math.round((0.5 + (u - 0.5) * (1 - 0.32 * (1 - j / (NZ - 1)))) * (NX - 1)); for (let a = -3; a <= 3; a++) for (let b = -2; b <= 2; b++) { const p = (j + b) * NX + i + a; if (i + a >= 0 && i + a < NX && j + b >= 0 && j + b < NZ) this.v[p] += f * Math.exp(-(a * a + b * b) * 0.3); } if (f > 0.2) this.salpicar(e.clientX - r.left, 14, e.clientY - r.top); this.andar(); }
  salpicar(x, n, y = 58) { for (let k = 0; k < n; k++) this.gotas.push({ x, y, y0: y, vx: (Math.random() - 0.5) * 5, vy: -3 - Math.random() * 6, r: 1.4 + Math.random() * 4 }); }
  andar() { if (this.corre || quieto()) return; this.corre = true; const p = () => { if (!this.ve || this.fin || document.hidden) { this.corre = false; return; } this.paso(); this.pintar(); requestAnimationFrame(p); }; requestAnimationFrame(p); }
  paso() {
    this.t += 0.016; const { y, v } = this; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const p = j * NX + i; v[p] = (v[p] + (y[j * NX + Math.max(i - 1, 0)] + y[j * NX + Math.min(i + 1, NX - 1)] + y[Math.max(j - 1, 0) * NX + i] + y[Math.min(j + 1, NZ - 1) * NX + i] - 4 * y[p]) * 0.14 - y[p] * 0.01) * 0.98; } for (let p = 0; p < y.length; p++) y[p] += v[p];
    for (const g of this.gotas) { g.vy += 0.32; g.x += g.vx; g.y += g.vy; } this.gotas = this.gotas.filter((g) => g.y < g.y0 + 6 && g.x > -20 && g.x < this.w + 20).slice(-140);
  }
  pintar() {
    const { g, w, alto: a, t, px, py, yy } = this; if (!w) return; g.clearRect(0, 0, w, a); const an = Math.max(w / 1100, 0.45);
    for (let j = 0; j < NZ; j++) { const u = j / (NZ - 1), pe = 1 / (2.1 - 1.1 * u); for (let i = 0; i < NX; i++) { const p = j * NX + i, x = i * 0.34 * an, z = j * 0.5; yy[p] = this.y[p] * 1.6 + Math.sin(x * 0.9 + t * 1.5 + z * 0.35) * 0.2 + Math.sin(x * 1.9 - t * 1.9 + z * 0.8) * 0.09 + Math.sin(z * 1.4 + t * 2.1 + x * 0.4) * 0.12; px[p] = w / 2 + (i / (NX - 1) - 0.5) * w * (1.04 + 0.5 * pe); py[p] = 16 + (pe - 0.476) / 0.524 * (a * 0.62) + 12 - yy[p] * 34 * pe; } }
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const p = j * NX + i, q = p + NX, dx = yy[p + 1] - yy[p], dz = yy[q] - yy[p], l = Math.min(Math.max(0.42 - dz * 1.5 - dx * 1.1 + (yy[p] + 0.2) * 0.35, 0), 1), br = Math.max(0, l - 0.72) * 3.2; g.fillStyle = g.strokeStyle = `rgb(${(6 + l * 90 + br * 150) | 0} ${(78 + l * 125 + br * 50) | 0} ${(118 + l * 112 + br * 20) | 0})`; g.beginPath(); g.moveTo(px[p], py[p]); g.lineTo(px[p + 1], py[p + 1]); g.lineTo(px[q + 1], py[q + 1]); g.lineTo(px[q], py[q]); g.closePath(); g.fill(); g.stroke();
    }
    // El corte de enfrente enseña lo hondo.
    const b = (NZ - 1) * NX, q = g.createLinearGradient(0, a * 0.7, 0, a); q.addColorStop(0, "#0a86b8"); q.addColorStop(1, "#003c58"); g.fillStyle = q; g.beginPath(); g.moveTo(px[b], py[b]); for (let i = 1; i < NX; i++) g.lineTo(px[b + i], py[b + i]); g.lineTo(w + 40, a); g.lineTo(-40, a); g.closePath(); g.fill(); g.strokeStyle = "rgb(210 244 255 / .8)"; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < NX; i++) g.lineTo(px[b + i], py[b + i]); g.stroke(); g.lineWidth = 1;
    for (const p of this.gotas) { const c = g.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, 0, p.x, p.y, p.r); c.addColorStop(0, "#fff"); c.addColorStop(0.45, "#8fdcf7"); c.addColorStop(1, "#0077A8"); g.fillStyle = c; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
  }
  quitar() { this.fin = true; removeEventListener("scroll", this.alBajar); this.ver.disconnect(); this.medir.disconnect(); }
}
