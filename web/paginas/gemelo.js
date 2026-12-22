// Gemelo digital: la pipa de la demo en 3D, con el agua de cada casa y su estado en vivo.
import { etiqueta, h, hora, icono, litros, numero, pesos, puede3D, quieto } from "../util.js";
import { boton, cambiar, enlace } from "../nucleo.js";
import { Pipa } from "../pipa.js";
import { sonar } from "../sonido.js";

const VISTAS = [["frente", "Frente"], ["lado", "Costado"], ["tanque", "Tanque"], ["valvula", "Válvula"], ["cabina", "Cabina"], ["atras", "Atrás"], ["arriba", "Desde arriba"]];

export function gemelo() {
  const escena = h("div", { class: "escena-gemelo" }), vistas = h("div", { class: "segmentos", role: "group", "aria-label": "Cámara" }), pipas = h("div", { class: "segmentos", role: "group", "aria-label": "Pipa" }), ficha = h("div", { class: "ficha-gemelo" });
  let camion, e, cual, turno;
  const ver = (v) => { camion?.vista(v); for (const b of vistas.children) b.setAttribute("aria-pressed", String(b.dataset.v === v)); };
  vistas.append(...VISTAS.map(([v, t]) => h("button", { type: "button", "data-v": v, "aria-pressed": String(v === "frente"), onclick: () => ver(v) }, t)));
  const recorrido = boton("Recorrido de cámara", async () => { clearInterval(turno); let i = 0; ver(VISTAS[0][0]); turno = setInterval(() => { i++; if (i >= VISTAS.length) { clearInterval(turno); ver("frente"); } else ver(VISTAS[i][0]); }, 2600); }, "chico", icono("empezar"));
  const acciones = h("div", { class: "botones" }, boton("Acelerar", () => { camion?.empujar(8); sonar("ola"); }, "chico principal", icono("pipa")), boton("Frenar", () => { camion?.empujar(-8); sonar("ola"); }, "chico", icono("pausa")), boton("Salpicar", () => { camion?.salpicar(-1.4, 60); sonar("gota"); }, "chico", icono("gota")), recorrido);
  function pintar(estado) {
    e = estado;
    const v = e.viajes.find((x) => x.pipa_id === cual) ?? e.viajes[0];
    if (!v) { cambiar(ficha, h("p", { class: "entrada" }, "Todavía no hay una pipa con casas."), enlace("Ver los viajes", "/viaje", "principal")); return; }
    cual = v.pipa_id;
    cambiar(pipas, e.viajes.map((x) => h("button", { type: "button", "data-clave": x.pipa, "aria-pressed": String(x === v), onclick: () => { cual = x.pipa_id; camion?.empujar(7); pintar(e); } }, x.pipa)));
    camion?.pintar(v.paradas, v.capacidad);
    const lleva = v.paradas.filter((p) => p.estado !== "descargado").reduce((t, p) => t + p.litros, 0);
    cambiar(ficha, h("dl", { class: "cifras" }, [["A bordo", litros(lleva)], ["Peso del agua", `${numero(lleva)} kg`], ["Regresa", hora(v.regreso)]].map(([a, b]) => h("div", {}, h("dt", {}, a), h("dd", {}, b)))),
      h("ul", { class: "cortes" }, [...v.paradas].sort((a, b) => a.casa - b.casa).map((p) => h("li", {}, h("strong", {}, `Casa ${p.casa}`), h("span", {}, `${litros(p.litros)}, ${pesos(p.total)}`), etiqueta(p.estado)))));
  }
  return {
    el: h("div", { class: "ancho pagina-gemelo" }, h("div", {}, h("h1", {}, "Gemelo digital"), h("p", { class: "entrada" }, "La misma pipa de tu demo, en 3D y en vivo. Si alguien paga, descarga o cancela, aquí cambia al momento.")),
      h("div", { class: "barra-gemelo" }, pipas, vistas), escena, acciones, ficha),
    async montar() {
      const respaldo = () => { const p = new Pipa(); escena.replaceChildren(p.el); camion = { pintar: (a, b) => p.pintar(a, b), vista() {}, empujar() {}, salpicar() {}, quitar() {} }; vistas.hidden = acciones.hidden = true; if (e) pintar(e); };
      if (!puede3D()) { respaldo(); return; }
      try { const { Camion3D } = await import("../tres/camion.js"); if (!escena.isConnected) return; camion = new Camion3D(escena, { orbita: true, etiqueta: "Pipa en 3D con el agua de cada casa. Arrastra para girarla." }); await camion.cargada; if (e) pintar(e); if (!quieto()) camion.empujar(7); } catch (x) { console.error(x); camion?.quitar(); respaldo(); }
    },
    pintar, quitar: () => { clearInterval(turno); camion?.quitar(); },
  };
}
