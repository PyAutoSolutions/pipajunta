// Gráficas en HTML: barras de lo que paga cada casa y agenda de cada pipa.
import { ESTADOS, h, hora, km, litros, nivelar, numero, pesos, pesosCortos, s } from "./util.js";

const MINUTOS_DESCARGA = 15;

// Un solo globo para todas las marcas. Sale al pasar el cursor, con el teclado o al tocar.
const globo = h("div", { class: "globo", role: "status", hidden: true });
function conGlobo(el, titulo, filas) {
  const mostrar = () => {
    globo.replaceChildren(h("strong", {}, titulo), ...filas.map((t) => h("span", {}, t)));
    if (!globo.isConnected) document.body.append(globo);
    globo.hidden = false;
    const r = el.getBoundingClientRect(), g = globo.getBoundingClientRect();
    globo.style.left = `${Math.min(Math.max(r.left + r.width / 2 - g.width / 2, 8), innerWidth - g.width - 8)}px`;
    globo.style.top = `${(r.top > g.height + 12 ? r.top - g.height - 8 : r.bottom + 8) + scrollY}px`;
  };
  const ocultar = () => (globo.hidden = true);
  el.tabIndex = 0;
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", [titulo, ...filas].join(". "));
  for (const t of ["pointerenter", "focus"]) el.addEventListener(t, mostrar);
  for (const t of ["pointerleave", "blur"]) el.addEventListener(t, ocultar);
  return el;
}
export const quitarGlobo = () => globo.remove();

export const leyenda = (cosas) => h("ul", { class: "leyenda" }, cosas.map(([clase, t]) => h("li", {}, h("i", { class: clase, "aria-hidden": "true" }), t)));

// Lo que paga cada casa contra lo que cuesta su pipa completa. Una sola escala para todas.
export function barrasDePago(viajes) {
  const maximo = Math.max(...viajes.map((v) => v.precio), 1), ancho = (n) => `${(n / maximo) * 100}%`;
  return h("div", { class: "barras" }, viajes.flatMap((v) => [h("h3", {}, v.pipa),
    ...[...v.paradas].sort((a, b) => a.casa - b.casa).map((p) => {
      const completa = h("i", { class: "completa" }), paga = h("i", { class: "paga" }), valor = h("b", {}, pesosCortos(p.total));
      completa.style.width = ancho(v.precio);
      paga.style.width = valor.style.left = ancho(p.total);
      return conGlobo(h("div", { class: "barra-casa" }, h("span", {}, `Casa ${p.casa}`), h("div", { class: "riel" }, completa, paga, valor)),
        `Casa ${p.casa}, ${litros(p.litros)}`, [`Paga ${pesos(p.total)}`, `La pipa completa cuesta ${pesos(v.precio)}`, `Ahorra ${pesos(v.precio - p.total)}`]);
    })]));
}

// Kilómetros de varias formas de repartir, con la misma escala. filas: [[nombre, km, clase]]
export function barrasDeKm(filas) {
  const maximo = Math.max(...filas.map(([, n]) => n), 0.1);
  return h("dl", { class: "barras-km" }, filas.map(([nombre, n, clase]) => {
    const barra = h("i", { class: clase });
    barra.style.width = `${(n / maximo) * 100}%`;
    return h("div", {}, h("dt", {}, nombre), h("dd", {}, h("span", { "aria-hidden": "true" }, barra), h("b", {}, km(n))));
  }));
}

// Una curva con cuerpo: frente de agua, canto de arriba y costado. Sirve para el precio y para la bitácora.
export function liston(p, piso, f = 16, k = 10) {
  const n = p.length - 1, q = p.map(([x, y]) => [x * (1 - f / (p[n][0] || 1)) , y + k]), r = q.map(([x, y]) => [x + f, y - k]), j = (a) => a.map((c) => c.map((v) => v.toFixed(1)).join(" ")).join("L"), id = `ag${Math.random().toString(36).slice(2, 8)}`, P = (d, fill) => s("path", { d, fill }), a = [];
  for (let i = 0; i < n; i++) { const m = (q[i + 1][1] - q[i][1]) / Math.max(q[i + 1][0] - q[i][0], 0.1), l = Math.round(Math.min(Math.max(74 - m * 16, 58), 88)); a.push(P(`M${j([q[i], q[i + 1], r[i + 1], r[i]])}z`, `hsl(196 78% ${l}%)`)); }
  return [s("linearGradient", { id, x1: 0, x2: 0, y1: 0, y2: 1 }, s("stop", { offset: 0, "stop-color": "#25A5D6" }), s("stop", { offset: 1, "stop-color": "#005A80" })), P(`M${j([[q[n][0], piso], [r[n][0], piso - k], r[n], q[n]])}z`, "#004A6B"), P(`M${q[0][0]} ${piso}L${j(q)}L${q[n][0]} ${piso}z`, `url(#${id})`), ...a];
}
export function bola(x, y, r, t) { const id = `bo${Math.random().toString(36).slice(2, 8)}`; return [s("radialGradient", { id, cx: 0.35, cy: 0.3, r: 0.75 }, s("stop", { offset: 0, "stop-color": "#FFF1C4" }), s("stop", { offset: 0.45, "stop-color": "#FFC21A" }), s("stop", { offset: 1, "stop-color": "#A87400" })), s("circle", { cx: x, cy: y, r, fill: `url(#${id})` }, t && s("title", {}, t))]; }

// Lo que paga una casa según los litros que junte la pipa. Se mueve con el control o pasando el dedo por la curva.
let curvas = 0;
export class CurvaPrecio {
  constructor({ precio, capacidad, mios, juntos, minimo = capacidad * 0.8 }) {
    Object.assign(this, { precio, capacidad, mios, juntos: Math.max(juntos, mios), minimo });
    const id = `curva-${++curvas}`;
    this.lienzo = h("div", { class: "curva-lienzo", "aria-hidden": "true" });
    this.frase = h("p", { class: "curva-frase", "aria-live": "polite" });
    this.barra = h("input", { id, type: "range", min: mios, max: capacidad, step: "100" });
    this.barra.addEventListener("input", () => this.mover(Number(this.barra.value)));
    const alTocar = (e) => {
      if (e.type === "pointermove" && e.pointerType !== "mouse" && !e.buttons) return;
      const r = this.lienzo.getBoundingClientRect();
      this.mover(Math.round((this.mios + ((e.clientX - r.left) / r.width) * (this.capacidad - this.mios)) / 100) * 100);
    };
    for (const t of ["pointerdown", "pointermove"]) this.lienzo.addEventListener(t, alTocar);
    const filas = [...new Set([mios, ...[0.4, 0.6, 0.8, 1].map((x) => x * capacidad).filter((x) => x > mios)])];
    this.el = h("div", { class: "curva" }, this.frase, this.lienzo,
      h("div", { class: "campo" }, h("label", { for: id }, "Litros que junta la pipa"), this.barra),
      h("details", { class: "ayuda" }, h("summary", {}, "Ver en una tabla"), h("div", { class: "tabla", role: "region", "aria-label": "Precio según los litros", tabindex: "0" },
        h("table", {}, h("thead", {}, h("tr", {}, ["La pipa junta", "Pagas", "¿Sale?"].map((t) => h("th", { scope: "col" }, t)))),
          h("tbody", {}, filas.map((x) => h("tr", {}, [litros(x), pesos(this.cuanto(x)), x >= this.minimo ? "Sí" : "Todavía no"].map((t) => h("td", {}, t)))))))));
    new ResizeObserver(() => this.pintar()).observe(this.lienzo);
    this.mover(this.juntos);
  }
  cuanto(x) { return Math.round((this.precio * this.mios) / x); }
  mover(x) {
    this.juntos = Math.min(Math.max(x, this.mios), this.capacidad);
    this.barra.value = this.juntos;
    nivelar(this.barra);
    this.barra.setAttribute("aria-valuetext", `${litros(this.juntos)}, pagas ${pesos(this.cuanto(this.juntos))}`);
    const sale = this.juntos >= this.minimo;
    this.frase.replaceChildren(h("strong", {}, pesosCortos(this.cuanto(this.juntos))),
      ` por tus ${litros(this.mios)} si la pipa junta ${numero(this.juntos)}. `, this.juntos >= this.capacidad ? "Va llena: es lo menos que pagarías." : sale ? "Ya sale." : `Todavía no sale: le faltan ${numero(this.minimo - this.juntos)}.`);
    this.pintar();
  }
  pintar() {
    const W = Math.round(this.lienzo.clientWidth), H = 220, abajo = 34, arriba = 14;
    if (!W) return;
    const X = (x) => ((x - this.mios) / (this.capacidad - this.mios)) * W, Y = (c) => arriba + (1 - c / this.precio) * (H - arriba - abajo);
    const puntos = Array.from({ length: 61 }, (_, i) => this.mios + (i / 60) * (this.capacidad - this.mios));
    const x = X(this.juntos), y = Y(this.cuanto(this.juntos)), piso = H - abajo, sale = X(this.minimo);
    this.lienzo.replaceChildren(s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H },
      s("rect", { x: sale, y: arriba, width: W - sale, height: piso - arriba, class: "zona" }),
      s("path", { d: `M0 ${piso}H${W}`, class: "piso" }), s("path", { d: `M${sale} ${arriba}V${piso}`, class: "corte" }),
      ...liston(puntos.map((p) => [X(p), Y(this.precio * this.mios / p)]), piso),
      s("path", { d: `M${x} ${y}V${piso}`, class: "guia-curva" }), ...bola(Math.min(Math.max(x, 11), W - 11), y, 11),
      s("text", { x: 0, y: H - 8 }, numero(this.mios)), s("text", { x: W, y: H - 8, "text-anchor": "end" }, numero(this.capacidad)),
      s("text", { x: sale - 8, y: arriba + 18, "text-anchor": "end" }, "No sale"), s("text", { x: sale + 8, y: arriba + 18 }, "Sale")));
  }
}

// El día de cada pipa: cada bloque es una descarga de 15 minutos y la línea es el camino.
export function agenda(viajes) {
  return h("div", { class: "agenda" }, viajes.map((v) => {
    const rango = Math.max(v.regreso - v.inicio, 1), donde = (m) => `${((m - v.inicio) / rango) * 100}%`;
    const carril = h("div", { class: "carril" }, v.paradas.map((p) => {
      const b = conGlobo(h("div", { class: `turno ${p.estado}` }, String(p.casa)), `Casa ${p.casa}, de ${hora(p.hora)} a ${hora(p.hora + MINUTOS_DESCARGA)}`, [litros(p.litros), ESTADOS[p.estado][0]]);
      b.style.left = donde(p.hora);
      b.style.width = `${(MINUTOS_DESCARGA / rango) * 100}%`;
      return b;
    }));
    return h("section", {}, h("h3", {}, v.pipa), carril, h("div", { class: "extremos" }, h("span", {}, `Sale ${hora(v.inicio)}`), h("span", {}, `Regresa ${hora(v.regreso)}`)));
  }));
}
