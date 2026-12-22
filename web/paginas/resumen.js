// Resumen del día: cuánto se ahorró, la agenda de las pipas y todo lo que fue pasando.
import { ESTADOS, h, hora, icono, numero, pesos, pesosCortos, reloj } from "../util.js";
import { cambiar, casas, enlace } from "../nucleo.js";
import { agenda, barrasDePago, leyenda, quitarGlobo } from "../graficas.js";
import { siCambia } from "../piezas.js";

const KM_POR_LITRO = 3, CO2_POR_LITRO = 2.69;   // supuesto de consumo; kg de CO₂ por litro de diésel según la EPA
const DIBUJOS = { inicio: "casa", cancelacion: "equis", pedido: "gota", cambio: "cambiar", viaje_nuevo: "pipa", llegada: "pipa", cobro: "qr", pago: "listo", duplicado: "alerta",
  revision: "alerta", vencido: "reloj", descarga: "gota", retraso: "reloj", suspension: "alerta", pipa: "pipa", recibido: "listo", problema: "alerta", estrellas: "estrella" };

export function resumen() {
  const cifras = h("div"), pagos = h("div"), dia = h("div"), tabla = h("div"), bitacora = h("ol", { class: "bitacora" });
  const siNumeros = siCambia(), siBitacora = siCambia();
  return {
    el: h("div", { class: "ancho resumen" }, h("h1", {}, "Resumen del día"), cifras,
      h("div", { class: "dos-col" },
        h("section", {}, h("h2", {}, "Lo que paga cada casa"), leyenda([["paga", "Su parte"], ["completa", "La pipa completa"]]), pagos),
        h("section", {}, h("h2", {}, "La agenda de las pipas"), h("p", { class: "nota" }, "Cada bloque es una descarga de 15 minutos. Las horas son estimadas."), dia,
          leyenda([["turno asignado", "Por llegar"], ["turno cobrando", "En la puerta"], ["turno pagado", "Pagado"], ["turno descargado", "Descargado"]]),
          h("details", { class: "ayuda" }, h("summary", {}, "Ver todo en una tabla"), tabla))),
      h("section", {}, h("h2", {}, "Qué fue pasando"), bitacora)),
    pintar(e) {
      siNumeros(e.viajes, () => {
        const todas = casas(e), completo = e.viajes.reduce((t, v) => t + v.precio * v.paradas.length, 0), juntas = todas.reduce((t, p) => t + p.total, 0);
        const evitados = e.viajes.reduce((t, v) => t + v.km_separados - v.km, 0), entregados = e.viajes.reduce((t, v) => t + v.entregados, 0);
        const reales = todas.filter((p) => p.pago);
        if (!todas.length) { cambiar(cifras, h("p", { class: "entrada" }, "Todavía no hay viajes."), enlace("Pedir agua", "/pedir", "principal")); pagos.replaceChildren(); dia.replaceChildren(); tabla.replaceChildren(); return; }
        cambiar(cifras,
          h("div", { class: "cifra-grande" }, h("strong", {}, pesosCortos(completo - juntas)), h("p", {}, `se ahorran entre todas. Si cada una de las ${todas.length} casas pidiera su pipa completa pagarían ${pesosCortos(completo)}; compartiendo pagan ${pesosCortos(juntas)}.`)),
          h("dl", { class: "cifras" },
            h("div", {}, h("dt", {}, "Kilómetros que no se recorren"), h("dd", {}, evitados.toFixed(1))),
            h("div", {}, h("dt", {}, "CO₂ que no se emite"), h("dd", {}, `${numero(evitados / KM_POR_LITRO * CO2_POR_LITRO)} kg`)),
            h("div", {}, h("dt", {}, "Litros entregados"), h("dd", {}, numero(entregados))),
            h("div", {}, h("dt", {}, "Cobros reales confirmados"), h("dd", {}, reales.length ? `${reales.length}, por ${pesos(reales.reduce((t, p) => t + p.pago.monto, 0))}` : "0"))),
          h("p", { class: "nota" }, `Los precios y las distancias son de ejemplo. El CO₂ supone ${KM_POR_LITRO} km por litro de diésel y ${CO2_POR_LITRO} kg de CO₂ por litro, según la `,
            h("a", { href: "https://www.epa.gov/energy/greenhouse-gas-equivalencies-calculator-calculations-and-references", target: "_blank", rel: "noopener" }, "EPA"), "."));
        cambiar(pagos, barrasDePago(e.viajes));
        cambiar(dia, agenda(e.viajes));
        cambiar(tabla, h("div", { class: "tabla", role: "region", "aria-label": "Todas las paradas", tabindex: "0" }, h("table", {}, h("thead", {}, h("tr", {}, ["Pipa", "Casa", "Hora", "Litros", "Paga", "Estado"].map((t) => h("th", { scope: "col" }, t)))),
          h("tbody", {}, e.viajes.flatMap((v) => v.paradas.map((p) => h("tr", {}, [v.pipa, String(p.casa), hora(p.hora), numero(p.litros), pesosCortos(p.total), ESTADOS[p.estado][0]].map((t) => h("td", {}, t)))))))));
      });
      siBitacora(e.bitacora, () => bitacora.replaceChildren(...e.bitacora.map((b) => h("li", { "data-tipo": b.tipo }, h("i", {}, icono(DIBUJOS[b.tipo] ?? "reloj")), h("span", {}, b.texto), h("time", {}, reloj(b.cuando * 1000))))));
    },
    quitar: quitarGlobo,
  };
}
