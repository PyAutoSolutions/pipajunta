// Entradas suaves al bajar la página. Con «menos movimiento» no hace nada.
import { quieto } from "./util.js";
let ver;
const QUE = ".tarjeta, .fichas > li, .pruebas > li, .puede > li, .con-foto, .kpis > div, .cifras-portada > div, .globo-mensaje";
export function animar(raiz) {
  ver?.disconnect();
  if (quieto() || !("IntersectionObserver" in window)) return;
  ver = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.remove("por-ver"); ver.unobserve(e.target); } }, { rootMargin: "0px 0px -6% 0px" });
  const alto = innerHeight; let n = 0;
  for (const el of raiz.querySelectorAll(QUE)) { if (el.getBoundingClientRect().top < alto || el.closest(".por-ver")) continue; el.classList.add("por-ver"); el.style.setProperty("--retraso", `${(n++ % 4) * 70}ms`); ver.observe(el); }
}
addEventListener("beforeprint", () => document.querySelectorAll(".por-ver").forEach((e) => e.classList.remove("por-ver")));
// Cuenta hasta su número cuando aparece.
export function contar(el, hasta, formato = (n) => String(Math.round(n))) {
  el.textContent = formato(hasta);
  if (quieto()) return;
  const v = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; v.disconnect(); const t0 = performance.now(), p = (t) => { const x = Math.min((t - t0) / 1400, 1); el.textContent = formato(hasta * (1 - (1 - x) ** 4)); if (x < 1 && el.isConnected) requestAnimationFrame(p); }; requestAnimationFrame(p); });
  v.observe(el);
}
