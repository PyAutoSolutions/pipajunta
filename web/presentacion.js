// Modo presentación: recorre PipaJunta solo, con textos grandes y la voz del narrador. No hace cobros.
import { esperar, h, icono, quieto } from "./util.js";
import { app, ir, nuevaDemo } from "./nucleo.js";
import { PRESENTACION as GUION } from "./narrador.js";
import { callarNarrador, narrar } from "./voces.js";
let corre = null;
export async function presentar() {
  corre?.(); let sigue = true, pausa = false, salta = 0, n = 0;
  const texto = h("p", { "aria-live": "polite" }), barra = h("i"), b = (t, ic, f) => h("button", { type: "button", "aria-label": t, onclick: f }, icono(ic)), pz = b("Pausar", "pausa", () => { pausa = !pausa; pz.replaceChildren(icono(pausa ? "empezar" : "pausa")); pz.setAttribute("aria-label", pausa ? "Seguir" : "Pausar"); if (pausa) callarNarrador(); });
  const el = h("div", { class: "presentacion", role: "region", "aria-label": "Presentación" }, h("div", { class: "pres-barra" }, barra), texto, h("div", { class: "pres-botones" }, b("Anterior", "volver", () => (salta = -1)), pz, b("Siguiente", "empezar", () => (salta = 1)), b("Salir", "equis", () => corre?.())));
  document.body.append(el); document.documentElement.classList.add("presentando");
  corre = () => { sigue = false; corre = null; el.remove(); document.documentElement.classList.remove("presentando"); callarNarrador(); };
  if (!app.estado) await nuevaDemo();
  while (sigue && n < GUION.length) {
    const [ruta, t] = GUION[n]; await ir(ruta); texto.textContent = t; barra.style.width = `${((n + 1) / GUION.length) * 100}%`;
    let hablando = true; narrar(t).then((v) => { if (!v) hablando = false; else v.acaba.then(() => (hablando = false)); });
    const dura = 7200; let va = 0; salta = 0; const alto = document.documentElement.scrollHeight - innerHeight;
    while (sigue && !salta && (va < dura || (hablando && va < 16000))) { await esperar(40); if (pausa) continue; va += 40; if (!quieto() && alto > 200 && va > 1400) scrollTo({ top: Math.min(((va - 1400) / (dura - 1400)) ** 1.3, 1) * Math.min(alto, 1100), behavior: "instant" }); }
    n = Math.max(n + (salta || 1), 0);
  }
  corre?.();
}
addEventListener("keydown", (e) => { if (e.key === "Escape") corre?.(); });
