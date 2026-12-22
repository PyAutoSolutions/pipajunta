// Física en toda la página: tarjetas que se inclinan, ondas al tocar, gotas que caen y la pipa que se puede jalar.
import { quieto } from "./util.js";

// ---------- el agua dentro de la pipa de las fotos ----------
// Cada parte del tanque es un resorte: se ladea con lo que se mueve la pipa, con la página y con el celular.
const pipas = new Set(); let anda = false, celular = 0, ultimoY = scrollY, bajada = 0;
export function darVida(pipa) {
  const el = pipa.el, ruedas = [[15.74, 86.5], [28.51, 86.5], [82.23, 86.5]].map(([x, y]) => { const r = document.createElement("i"); r.className = "llanta-foto"; r.dataset.x = x; r.dataset.y = y; el.append(r); return r; });
  const p = { el, ruedas, x: 0, v: 0, meta: null, rueda: 0, olas: new WeakMap(), t: Math.random() * 9 }; pipas.add(p);
  const medir = () => { const w = el.clientWidth, a = el.clientHeight, d = w * 0.1085; for (const r of ruedas) { const x = (r.dataset.x / 100) * w, y = (r.dataset.y / 100) * a; Object.assign(r.style, { width: `${d}px`, height: `${d}px`, left: `${x - d / 2}px`, top: `${y - d / 2}px`, backgroundSize: `${w}px ${a}px`, backgroundPosition: `${-(x - d / 2)}px ${-(y - d / 2)}px` }); } mover(); };
  new ResizeObserver(medir).observe(el); new IntersectionObserver(([e]) => { p.ve = e.isIntersecting; if (p.ve) mover(); }).observe(el);
  let x0 = null; el.addEventListener("pointerdown", (e) => { if (quieto()) return; x0 = e.clientX - p.x; el.setPointerCapture(e.pointerId); el.classList.add("jalada"); }); el.addEventListener("pointermove", (e) => { if (x0 == null) return; p.meta = Math.max(Math.min(e.clientX - x0, 130), -130); mover(); });
  for (const n of ["pointerup", "pointercancel"]) el.addEventListener(n, () => { x0 = null; p.meta = null; el.classList.remove("jalada"); mover(); });
}
function mover() { if (anda || quieto()) return; anda = true; let antes = performance.now(); const f = (t) => { const d = Math.min((t - antes) / 1000, 0.04); antes = t; let sigue = false; for (const p of pipas) { if (!p.el.isConnected) { if (p.estuvo) pipas.delete(p); continue; } p.estuvo = true; if (p.ve && paso(p, d)) sigue = true; } bajada *= 0.8; if (sigue && !document.hidden) requestAnimationFrame(f); else anda = false; }; requestAnimationFrame(f); }
function paso(p, d) {
  const va = p.v, m = p.meta ?? 0; p.v += ((m - p.x) * (p.meta == null ? 34 : 120) - p.v * (p.meta == null ? 5 : 14)) * d; p.x += p.v * d; const ac = (p.v - va) / Math.max(d, 0.004); p.rueda += (p.v * d) / Math.max(p.el.clientWidth * 0.0543, 1); p.t += d;
  p.el.style.transform = Math.abs(p.x) > 0.05 ? `translateX(${p.x.toFixed(2)}px) rotate(${(Math.max(Math.min(ac * 0.00035, 1.1), -1.1)).toFixed(3)}deg)` : ""; for (const r of p.ruedas) r.style.transform = `rotate(${p.rueda.toFixed(3)}rad)`;
  let vivo = Math.abs(p.v) + Math.abs(p.x) > 0.1;
  for (const a of p.el.querySelectorAll(".agua")) { const o = p.olas.get(a) ?? p.olas.set(a, { s: 0, v: 0, b: 0, bv: 0 }).get(a); o.v += (-o.s * 60 - o.v * 1.9 - ac * 0.03 + celular * 60) * d; o.s = Math.max(Math.min(o.s + o.v * d, 16), -16); o.bv += (-o.b * 85 - o.bv * 2.6 + bajada * 5) * d; o.b = Math.max(Math.min(o.b + o.bv * d, 9), -9); const q = Math.min(Math.abs(o.v) * 0.05 + Math.abs(o.bv) * 0.03, 3) + 0.7, pts = []; for (let i = 0; i <= 8; i++) { const x = i / 8; pts.push(`${x * 100}% ${(12 + (x - 0.5) * 2 * o.s + Math.cos(x * 6.283) * o.b + Math.sin(x * 9 + p.t * 4.2) * q).toFixed(2)}%`); } a.style.setProperty("--orilla", `polygon(${pts.join(",")},100% 100%,0 100%)`); if (Math.abs(o.s) + Math.abs(o.v) + Math.abs(o.b) + Math.abs(o.bv) > 0.02) vivo = true; }
  return vivo || p.ve;
}

// ---------- tarjetas, botones y barra ----------
const QUE = ".fichas a, .marco-foto, .misiones button";
export function animarTarjetas(raiz) {
  if (quieto() || !matchMedia("(hover: hover)").matches) return;
  for (const t of raiz.querySelectorAll(QUE)) { if (t.classList.contains("viva")) continue; t.classList.add("viva"); t.addEventListener("pointermove", (e) => { const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; t.classList.add("sigue"); t.style.setProperty("--gx", `${((x - 0.5) * 9).toFixed(2)}deg`); t.style.setProperty("--gy", `${((0.5 - y) * 9).toFixed(2)}deg`); t.style.setProperty("--lx", `${x * 100}%`); t.style.setProperty("--ly", `${y * 100}%`); }); t.addEventListener("pointerleave", () => { t.classList.remove("sigue"); t.style.setProperty("--gx", "0deg"); t.style.setProperty("--gy", "0deg"); }); }
}
document.addEventListener("pointerdown", (e) => { const b = e.target.closest?.(".boton"); if (!b || b.disabled || quieto()) return; const r = b.getBoundingClientRect(), o = document.createElement("i"); o.className = "onda-boton"; o.style.setProperty("--ox", `${e.clientX - r.left}px`); o.style.setProperty("--oy", `${e.clientY - r.top}px`); o.setAttribute("aria-hidden", "true"); b.append(o); setTimeout(() => o.remove(), 800); });
const barra = document.createElement("i"); barra.className = "nivel-pagina"; barra.setAttribute("aria-hidden", "true"); document.querySelector(".barra")?.append(barra);
addEventListener("scroll", () => { const a = document.documentElement.scrollHeight - innerHeight; barra.style.transform = `scaleX(${a > 60 ? Math.min(scrollY / a, 1) : 0})`; bajada = Math.max(Math.min(scrollY - ultimoY, 50), -50); ultimoY = scrollY; if (pipas.size) mover(); }, { passive: true });
addEventListener("deviceorientation", (e) => { if (e.gamma == null) return; const g = Math.max(Math.min(e.gamma, 40), -40) * 0.35; if (Math.abs(g - celular) > 0.3) { celular = g; if (pipas.size) mover(); } });

// ---------- gotas que caen en la pantalla cuando llega un pago ----------
export function llover(x = innerWidth / 2, y = innerHeight * 0.35, n = 110) {
  if (quieto()) return; const c = document.createElement("canvas"), r = Math.min(devicePixelRatio || 1, 2), g = c.getContext("2d"); c.className = "capa-gotas"; c.width = innerWidth * r; c.height = innerHeight * r; document.body.append(c); g.scale(r, r);
  const G = Array.from({ length: n }, () => { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 260 + Math.random() * 620; return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() ** 2 * 11, q: 0 }; }); let antes = performance.now(); const fin = antes + 4200;
  const f = (t) => { const d = Math.min((t - antes) / 1000, 0.03); antes = t; g.clearRect(0, 0, innerWidth, innerHeight); for (const p of G) { p.vy += 1500 * d; p.vx *= 0.996; p.x += p.vx * d; p.y += p.vy * d; if (p.y > innerHeight - p.r) { p.y = innerHeight - p.r; p.vy *= -0.32; p.vx *= 0.7; p.r *= 0.86; } const e = Math.min(1 + Math.abs(p.vy) / 1500, 1.6), q = g.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.45, 0, p.x, p.y, p.r * 1.2); q.addColorStop(0, "#fff"); q.addColorStop(0.35, "rgb(150 225 250 / .9)"); q.addColorStop(1, "rgb(0 119 168 / .75)"); g.fillStyle = q; g.beginPath(); g.ellipse(p.x, p.y, p.r / Math.sqrt(e), p.r * e, 0, 0, 7); g.fill(); } if (t < fin) requestAnimationFrame(f); else c.remove(); }; requestAnimationFrame(f);
}
// Cambio de página con transición, si el navegador la tiene.
export function transicion(f) {
  if (!document.startViewTransition || quieto() || document.hidden) return f();
  const t = document.startViewTransition(f);
  for (const x of [t.ready, t.finished]) x.catch(() => { /* si se toca otra página antes de terminar, el navegador se la salta */ });
  return t.updateCallbackDone;
}
