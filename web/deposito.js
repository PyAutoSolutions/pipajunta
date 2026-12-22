// Tinaco o cisterna: cuánto le cabe, cuánta agua tiene y cuánta falta. Se acuerda del último en este aparato.
import { guardado, h, litros, nivelar, puede3D } from "./util.js";

const MODELOS = [450, 600, 750, 1100, 2500, 5000], INICIAL = { tipo: "tinaco", tinaco: 1100, largo: 2, ancho: 1.5, fondo: 1.5 };
const MEDIDAS = [["largo", "Largo"], ["ancho", "Ancho"], ["fondo", "Fondo"]];

function leer(nivel) {
  const g = guardado.leer("deposito", {}), f = { ...INICIAL, nivel };
  if (g.tipo === "cisterna") f.tipo = "cisterna";
  if (MODELOS.includes(g.tinaco)) f.tinaco = g.tinaco;
  for (const k of ["largo", "ancho", "fondo"]) if (g[k] >= 0.3 && g[k] <= 10) f[k] = g[k];
  if (g.nivel >= 0 && g.nivel <= 100) f.nivel = g.nivel;
  return f;
}

export class Deposito {
  constructor(alCambiar, nivel = 30) {
    this.f = leer(nivel);
    this.alCambiar = alCambiar;
    this.agua = h("i");
    this.dibujo = h("div", { class: "deposito", "aria-hidden": "true" }, this.agua);
    this.medidas = h("div", { class: "medidas" });
    this.nivel = h("input", { id: "nivel", type: "range", min: "0", max: "100", step: "5" });
    this.nivel.value = this.f.nivel;
    this.cuanto = h("output", { for: "nivel" });
    this.nivel.addEventListener("input", () => { this.f.nivel = Number(this.nivel.value); this.revisar(); });
    const opcion = (v, t) => h("label", {}, h("input", { type: "radio", name: "deposito", checked: v === this.f.tipo, onchange: () => { this.f.tipo = v; this.pintarMedidas(); } }), h("span", {}, t));
    this.el = h("div", { class: "con-medidas" },
      h("fieldset", {}, h("legend", {}, "¿Dónde la guardas?"), h("div", { class: "opciones" }, opcion("tinaco", "Tinaco"), opcion("cisterna", "Cisterna"))),
      h("div", { class: "con-deposito" }, this.dibujo, this.medidas),
      h("div", { class: "campo" }, h("label", { for: "nivel" }, "¿Qué tan lleno está?"), h("div", { class: "con-rango" }, this.nivel, this.cuanto)));
  }
  get capacidad() { const f = this.f; return f.tipo === "tinaco" ? f.tinaco : Math.round(f.largo * f.ancho * f.fondo * 1000); }
  get tiene() { return Math.round((this.capacidad * this.f.nivel) / 100); }
  get caben() { return Math.floor((this.capacidad - this.tiene) / 100) * 100; }

  empezar() { this.pintarMedidas(); this.traer3D(); return this; }
  async traer3D() {
    if (!puede3D()) return;
    try { const { Tinaco3D } = await import("./tres/tinaco.js"); if (!this.dibujo.isConnected) return; this.dibujo.classList.add("en3d"); this.tres = new Tinaco3D(this.dibujo); this.tres.tipo(this.f.tipo); this.tres.nivel(this.f.nivel); }
    catch (e) { console.error(e); this.dibujo.classList.remove("en3d"); }
  }
  quitar() { this.tres?.quitar(); }
  pintarMedidas() {
    const f = this.f, cisterna = f.tipo === "cisterna";
    this.medidas.classList.toggle("lados", cisterna);
    this.dibujo.classList.toggle("cisterna", cisterna);
    this.tres?.tipo(f.tipo);
    this.medidas.replaceChildren(...(cisterna
      ? [h("p", { class: "nota" }, "Por dentro, en metros"), ...MEDIDAS.map(([k, t]) => {
          const i = h("input", { id: `cisterna-${k}`, type: "number", inputmode: "decimal", min: "0.3", max: "10", step: "0.1" });
          i.value = f[k];
          i.addEventListener("input", () => { f[k] = Math.min(Math.max(Number(i.value) || 0, 0), 10); this.revisar(); });
          return h("div", { class: "campo" }, h("label", { for: i.id }, t), i);
        })]
      : [h("div", { class: "campo" }, h("label", { for: "tinaco" }, "¿De cuántos litros es?"),
          h("select", { id: "tinaco", onchange: (e) => { f.tinaco = Number(e.target.value); this.revisar(); } }, MODELOS.map((n) => h("option", { value: String(n), selected: n === f.tinaco }, litros(n)))))]));
    this.revisar();
  }
  revisar() {
    this.agua.style.height = this.cuanto.textContent = `${this.f.nivel}%`;
    this.tres?.nivel(this.f.nivel);
    nivelar(this.nivel);
    guardado.poner("deposito", this.f);
    this.alCambiar(this);
  }
}
