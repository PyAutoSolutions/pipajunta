// Recorrido de la demo en cinco pasos. Avanza sola con lo que de verdad va pasando.
import { guardado, h, icono, pesos } from "./util.js";
import { lugar } from "./aparato.js";
import { app, boton, cambiar, casas, enlace, hacer, ir } from "./nucleo.js";

const siguiente = (e, ...estados) => casas(e).find((p) => estados.includes(p.estado));
function primeraParada(e) {
  for (const v of e.viajes) {
    const p = v.paradas.find((x) => x.estado !== "descargado");
    if (p?.estado === "asignado") return p;
  }
}

const PASOS = [
  { hecho: "cancelacion", titulo: "Cancela la casa 2", texto: "Mira quién entra de la lista de espera y cómo cambia la ruta.",
    accion(e) {
      const p = casas(e).find((x) => x.casa === 2 && x.estado === "asignado");
      return p && boton("Cancelar casa 2", async () => {
        await hacer("POST", `/api/pedidos/${p.id}/cancelar`);
        if (lugar.ruta !== "/viaje") await ir("/viaje");
      }, "llego");
    } },
  { hecho: "llegada", titulo: "La pipa llega a la primera casa", texto: "El pipero avisa que ya está en la puerta.",
    accion(e) {
      const p = primeraParada(e);
      return p && boton("Llegó la pipa", async () => { await hacer("POST", `/api/pedidos/${p.id}/llegada`); await ir(`/puerta?p=${p.id}`); }, "llego");
    } },
  { hecho: "cobro", titulo: "Genera el cobro", lugar: "/puerta", texto: () => (app.info.cobro_listo ? `Confirma los litros que caben. Sale un cobro real de ${pesos(app.info.cobro_real_centavos)}, que no se devuelve.`
      : "Aquí se confirman los litros. El cobro CoDi todavía no está conectado, así que el recorrido llega hasta aquí. Nadie puede saltarse el pago."),
    accion: (e) => { const p = siguiente(e, "en_puerta", "qr_vencido"); return p && enlace("Ir a la puerta", `/puerta?p=${p.id}`, "llego"); } },
  { hecho: "pago", titulo: "Paga con la app de tu banco", lugar: "/pagar", texto: "No toques nada más: la pantalla cambia sola cuando llega tu pago.",
    accion: (e) => { const p = siguiente(e, "cobrando", "qr_vencido"); return p && enlace("Ver el QR", `/pagar?p=${p.id}`, "llego"); } },
  { hecho: "descarga", titulo: "Termina la descarga", lugar: "/puerta", texto: "El tinaco se llena, la pipa se vacía y sale el recibo.",
    accion: (e) => { const p = siguiente(e, "pagado"); return p && enlace("Ir a descargar", `/puerta?p=${p.id}`, "llego"); } },
];

export class Guia {
  constructor() {
    this.el = h("section", { class: "guia", "aria-label": "Guía de la demo" });
  }
  pintar(e) {
    if (guardado.leer("sin-guia")) { this.el.hidden = true; return; }
    this.el.hidden = false;
    const listos = PASOS.map((p) => e.hechos.includes(p.hecho)), ultimo = listos.lastIndexOf(true), actual = ultimo + 1;
    const firma = JSON.stringify([listos, lugar.ruta, casas(e).map((p) => [p.id, p.estado])]);
    if (firma === this.firma) return;
    this.firma = firma;
    const avance = h("div", { class: "avance", "aria-hidden": "true" }, PASOS.map((_, i) => h("i", { class: listos[i] ? "hecho" : i === actual ? "ahora" : "" }, listos[i] ? icono("listo") : String(i + 1))));
    const cerrar = h("button", { type: "button", class: "cerrar", "aria-label": "Ocultar la guía", onclick: () => { guardado.poner("sin-guia", true); this.el.hidden = true; } }, icono("equis"));
    if (actual >= PASOS.length) {
      const p = [...casas(e)].reverse().find((x) => x.estado === "descargado");
      cambiar(this.el, avance, h("div", { class: "guia-texto" }, h("strong", {}, "Listo, viste el recorrido completo"), h("span", {}, "Sigue con otra casa, revisa el resumen o prueba el optimizador con otra colonia.")),
        h("div", { class: "guia-accion" }, enlace("Probar otra colonia", "/laboratorio", "llego"), p && lugar.ruta !== "/resumen" && enlace("Ver el resumen", "/resumen")), cerrar);
      return;
    }
    const paso = PASOS[actual];
    const aqui = paso.lugar && (lugar.ruta === paso.lugar || (innerWidth >= 1000 && ["/puerta", "/pagar"].includes(lugar.ruta)));
    cambiar(this.el, avance,
      h("div", { class: "guia-texto" }, h("strong", {}, `Paso ${actual + 1} de ${PASOS.length}: ${paso.titulo.charAt(0).toLowerCase()}${paso.titulo.slice(1)}`), h("span", {}, typeof paso.texto === "function" ? paso.texto() : paso.texto)),
      !aqui && h("div", { class: "guia-accion" }, paso.accion(e) || null), cerrar);
  }
}
export const mostrarGuia = () => guardado.quitar("sin-guia");
