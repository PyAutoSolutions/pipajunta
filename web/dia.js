// El día en el mapa: las pipas avanzan con el reloj de la ruta. Es una vista previa y no cambia ningún pedido.
import { h, hora, icono, litros, nivelar, numero, quieto } from "./util.js";
import { deLaDemo } from "./mapa.js";

export const MINUTOS_DESCARGA = 15;
const MINUTOS_POR_SEGUNDO = 9;

// Los tramos de una pipa: va a una casa, descarga, va a la siguiente y regresa.
export function tramosDe(v) {
  const tramos = [];
  let aqui = v.salida, sale = v.inicio;
  for (const p of v.paradas) {
    const casa = [p.lat, p.lng];
    tramos.push({ desde: sale, hasta: p.hora, de: aqui, a: casa, texto: `va a la casa ${p.casa}` },
      { desde: p.hora, hasta: p.hora + MINUTOS_DESCARGA, de: casa, a: casa, texto: `descarga ${litros(p.litros)} en la casa ${p.casa}` });
    aqui = casa;
    sale = p.hora + MINUTOS_DESCARGA;
  }
  return [...tramos, { desde: sale, hasta: v.regreso, de: aqui, a: v.salida, texto: "va de regreso" }];
}

export class Dia {
  constructor(alCerrar) {
    this.activo = false;
    this.abrir = h("button", { type: "button", class: "boton", onclick: () => this.empezar() }, icono("empezar"), "Ver el recorrido en el mapa");
    this.tocar = h("button", { type: "button", class: "paso", onclick: () => (this.corre ? this.pausar() : this.seguir()) });
    this.barra = h("input", { type: "range", step: "1", "aria-label": "Hora del día" });
    this.barra.addEventListener("input", () => { this.pausar(); this.ver(Number(this.barra.value)); });
    this.reloj = h("output", { class: "hora-dia" });
    this.texto = h("p");
    this.panel = h("div", { class: "dia-panel", hidden: true },
      h("div", { class: "dia-control" }, this.tocar, this.reloj, this.barra), this.texto,
      h("div", { class: "dia-pie" }, h("p", { class: "nota" }, "Vista previa con las horas estimadas. No cambia ningún pedido."),
        h("button", { type: "button", class: "boton chico", onclick: () => { this.cerrar(); alCerrar(); this.abrir.focus(); } }, "Cerrar")));
    this.el = h("div", { class: "dia" }, this.abrir, this.panel);
  }

  pintar(e, mapa) {
    this.e = e;
    this.mapa = mapa;
    this.el.hidden = !e.viajes.length;
    if (!this.activo) return;
    if (!e.viajes.length) { this.cerrar(); return; }
    this.preparar();
    this.ver(Math.min(Math.max(this.minuto, this.desde), this.hasta));
  }
  preparar() {
    this.tramos = new Map(this.e.viajes.map((v) => [v.pipa_id, tramosDe(v)]));
    this.desde = Math.min(...this.e.viajes.map((v) => v.inicio));
    this.hasta = Math.max(...this.e.viajes.map((v) => v.regreso));
    this.barra.min = this.desde;
    this.barra.max = this.hasta;
  }
  empezar() {
    this.activo = true;
    this.abrir.hidden = true;
    this.panel.hidden = false;
    this.preparar();
    this.ver(this.desde);
    this.tocar.hidden = quieto();
    if (quieto()) { this.pausar(); this.barra.focus(); } else { this.seguir(); this.tocar.focus({ preventScroll: true }); }
  }
  cerrar() {
    this.pausar();
    this.activo = false;
    this.abrir.hidden = false;
    this.panel.hidden = true;
  }
  seguir() {
    this.corre = true;
    this.tocar.replaceChildren(icono("pausa"));
    this.tocar.setAttribute("aria-label", "Pausar");
    if (this.minuto >= this.hasta) this.minuto = this.desde;
    let antes = performance.now();
    const paso = (t) => {
      if (!this.corre) return;
      if (!this.el.isConnected) { this.corre = false; return; }
      this.ver(Math.min(this.minuto + ((t - antes) / 1000) * MINUTOS_POR_SEGUNDO, this.hasta));
      antes = t;
      if (this.minuto >= this.hasta) this.pausar(); else requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
  pausar() {
    this.corre = false;
    this.tocar.replaceChildren(icono("empezar"));
    this.tocar.setAttribute("aria-label", "Seguir");
  }

  ver(minuto) {
    this.minuto = minuto;
    this.barra.value = minuto;
    nivelar(this.barra);
    const [viajes, espera] = deLaDemo(this.e), frases = [];
    let entregados = 0;
    this.e.viajes.forEach((v, i) => {
      const hechas = v.paradas.filter((p) => p.hora + MINUTOS_DESCARGA <= minuto).length, enCasa = v.paradas.findIndex((p) => p.hora <= minuto && minuto < p.hora + MINUTOS_DESCARGA);
      viajes[i].paradas.forEach((p, n) => (p.clase = n === enCasa ? "actual" : n < hechas ? "hecha" : null));
      viajes[i].camion = "vista previa";   // así el dibujo nunca se confunde con el de verdad
      entregados += v.paradas.slice(0, hechas).reduce((t, p) => t + p.litros, 0);
      const t = this.tramos.get(v.pipa_id).find((x) => minuto >= x.desde && minuto < x.hasta);
      frases.push(`La ${v.pipa} ${minuto < v.inicio ? `sale a las ${hora(v.inicio)}` : t ? t.texto : "ya regresó"}.`);
      const avance = t && t.hasta > t.desde ? (minuto - t.desde) / (t.hasta - t.desde) : 0;
      this.mapa.poner(v.pipa_id, t && [t.de[0] + (t.a[0] - t.de[0]) * avance, t.de[1] + (t.a[1] - t.de[1]) * avance], v.salida);
    });
    this.mapa.pintar(viajes, espera, { encuadrar: false, animar: false, camiones: false });
    const reloj = hora(Math.floor(minuto)), texto = `${frases.join(" ")} Van ${numero(entregados)} litros entregados.`;
    this.reloj.textContent = reloj;
    this.barra.setAttribute("aria-valuetext", `${reloj}. ${texto}`);
    if (this.texto.textContent !== texto) this.texto.textContent = texto;
  }
}
