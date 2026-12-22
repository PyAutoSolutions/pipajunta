// Hoja de ruta: las paradas de una pipa en papel, por si el pipero se queda sin señal.
import { IMPRIMIR, imprimir } from "../aparato.js";
import { fecha, h, hora, icono, km, litros, numero, pesos } from "../util.js";
import { app, boton, cambiar, enlace, parametro, reemplazar } from "../nucleo.js";
import { enGoogleMaps, siCambia } from "../piezas.js";

export function hoja() {
  const titulo = h("h1"), cuerpo = h("div", { class: "pila" }), si = siCambia();
  return {
    el: h("div", { class: "ancho pagina-hoja" }, titulo, cuerpo),
    pintar(e) {
      const v = e.viajes.find((x) => x.pipa_id === Number(parametro("pipa"))) ?? e.viajes[0];
      si([e.viajes.map((x) => x.pipa), v], () => {
        titulo.textContent = v ? `Hoja de ruta de la ${v.pipa}` : "Hoja de ruta";
        if (!v) { cambiar(cuerpo, h("p", { class: "entrada" }, "Ahorita ninguna pipa tiene viaje."), enlace("Ver los viajes", "/viaje", "principal")); return; }
        const entrada = (p) => [p.angosta && "Calle angosta", ...p.indicaciones.map((i) => app.info.indicaciones[i])].filter(Boolean).join(". ") || "Sin indicaciones";
        const celda = (t) => h("td", {}, t);
        cambiar(cuerpo,
          e.viajes.length > 1 && h("nav", { class: "pipas no-imprimir", "aria-label": "Elegir pipa" }, e.viajes.map((x) => h("button", { type: "button", "data-clave": x.pipa, "aria-pressed": String(x === v), onclick: () => reemplazar(`/hoja?pipa=${x.pipa_id}`) }, x.pipa))),
          h("p", {}, `Para el ${fecha(new Date(e.ahora_ms))}. Sale a las ${hora(v.inicio)} y regresa a las ${hora(v.regreso)}. Lleva ${litros(v.litros)} y recorre ${km(v.km)}.`),
          h("div", { class: "tabla", role: "region", "aria-label": "Paradas", tabindex: "0" }, h("table", { class: "hoja-ruta" },
            h("thead", {}, h("tr", {}, ["", "Casa", "Hora", "Litros", "Entrada", "Total del ejemplo", "Folio del pago", "Firma"].map((t) => h("th", { scope: "col" }, t || h("span", { class: "oculto" }, "Parada"))))),
            h("tbody", {}, v.paradas.map((p, i) => h("tr", {}, celda(String(i + 1)), h("th", { scope: "row" }, `Casa ${p.casa}`), celda(hora(p.hora)), celda(numero(p.litros)), h("td", { class: "larga" }, entrada(p)), celda(pesos(p.total)), celda(p.pago?.folio ?? ""), h("td", { class: "firma" })))))),
          h("p", { class: "nota" }, "Nadie descarga sin pago confirmado: si la columna del folio está vacía, revisa primero la pantalla. Casas, pipas y precios son ficticios."),
          h("div", { class: "botones" }, boton(IMPRIMIR, () => imprimir(titulo.textContent), "principal", icono("imprimir")),
            enGoogleMaps(v) && h("a", { class: "boton", href: enGoogleMaps(v), target: "_blank", rel: "noopener" }, icono("ruta"), "Ruta en Google Maps"), enlace("Volver al panel", `/pipero?pipa=${v.pipa_id}`, "discreto")));
      });
    },
  };
}
