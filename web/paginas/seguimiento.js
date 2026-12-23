// Seguimiento de una casa: en qué va su pedido, a qué hora llega la pipa y qué puede hacer.
import { avisar, dialogo, ESTADOS, h, hora, icono, litros, pesos, plural } from "../util.js";
import { app, boton, cambiar, datos, enlace, hacer, ir, parametro, reemplazar, todas, viajeDe } from "../nucleo.js";
import { calificar, Cambios, Mensajes, selectorCasas, siCambia } from "../piezas.js";
import { CurvaPrecio } from "../graficas.js";
import { formularioPedido, horarioDe, nombreHorario } from "../formulario.js";
import { CasaDibujo } from "../casa.js";

const PASOS = ["en_espera", "asignado", "en_puerta", "cobrando", "pagado", "descargado"];

const elegida = (e) => todas(e).find((p) => p.id === Number(parametro("p"))) ?? todas(e).find((p) => p.propio) ?? todas(e)[0];

function frase(p, v) {
  if (!v) return p.motivo;
  const faltan = v.paradas.findIndex((x) => x.id === p.id) - v.paradas.filter((x) => x.estado === "descargado").length;
  return {
    asignado: `La ${v.pipa} llega a las ${hora(p.hora)}. ${faltan === 0 ? "Eres la siguiente parada." : `Antes va a ${plural(faltan, "casa", "casas")}.`}`,
    en_puerta: "La pipa está en la puerta. El pipero está confirmando los litros que caben.",
    cobrando: "El cobro está listo. Págalo con la app de tu banco.",
    qr_vencido: "El cobro venció sin pago. Pide otro para continuar.",
    en_revision: "Llegó un pago con otro monto. La descarga queda detenida hasta revisarlo.",
    pagado: "Tu pago llegó. El pipero ya puede descargar.",
    descargado: `Se descargaron ${litros(p.litros)}.`,
  }[p.estado];
}

function cambiarPedido(p) {
  const f = formularioPedido({
    id: "cambio",
    inicial: { litros: p.litros_pedidos, espacio: p.espacio_libre, horario: horarioDe(p), angosta: p.angosta, indicaciones: p.indicaciones, punto: [p.lat, p.lng] },
    texto: "Guardar cambios",
    async alEnviar(d) {
      try { await hacer("PUT", `/api/pedidos/${p.id}`, d); ventana.close(); }
      catch (e) { avisar(e.message, "mal"); }
    },
  });
  const ventana = dialogo(`Cambiar el pedido de la casa ${p.casa}`, h("p", { class: "nota" }, "Si ya no cabe en su pipa, se le busca lugar en otra o pasa a la lista de espera."), f.el);
  ventana.classList.add("grande");
  f.montar();
  ventana.addEventListener("close", f.quitar);
}

export function recepcion(p, v) {
  const mandar = (problema) => hacer("POST", `/api/pedidos/${p.id}/recepcion`, { problema });
  if (p.recepcion === "completo") return h("div", { class: "pila" }, h("p", { class: "recibido" }, icono("listo"), `La casa ${p.casa} confirmó que recibió sus ${litros(p.litros)}.`), calificar(p, v));
  if (p.recepcion) return h("div", { class: "recibido mal" }, h("p", {}, icono("alerta"), `Reportaste que ${app.info.problemas[p.recepcion]}. El pipero ya lo ve en su panel.`), boton("Ya se arregló", () => mandar(null), "chico"));
  return h("section", { class: "pregunta" }, h("h2", {}, `¿Te llegaron tus ${litros(p.litros)}?`),
    h("div", { class: "botones" }, boton("Sí, completos", () => mandar(null), "pagado", icono("listo")), boton("Hubo un problema", () => {
      const d = dialogo("¿Qué pasó?", h("div", { class: "pila" }, Object.entries(app.info.problemas).map(([k, t]) =>
        boton(t.charAt(0).toUpperCase() + t.slice(1), async () => { await mandar(k); d.close(); }))));
    })));
}

export function seguimiento() {
  const cambios = new Cambios(), mensajes = new Mensajes("vecino"), si = siCambia();
  const casas = h("div"), titulo = h("h1"), estado = h("p", { class: "entrada", "aria-live": "polite" }), pasos = h("ol", { class: "progreso" });
  const marco = h("div", { class: "marco-casa" }), acciones = h("div", { class: "pila" }), detalle = h("div"), extra = h("div");
  let dibujo, deQuien;

  return {
    el: h("div", { class: "ancho seguimiento" }, casas,
      h("div", { class: "seguir" }, marco, h("div", { class: "seguir-texto" }, titulo, estado, acciones)), cambios.el, pasos,
      h("div", { class: "dos-col" }, h("section", {}, h("h2", {}, "El pedido"), detalle), h("div", { class: "pila" }, extra, mensajes.el))),
    pintar(e) {
      cambios.pintar(e);
      const p = elegida(e);
      if (!p) { ir("/viaje"); return; }
      const v = viajeDe(e, p);
      mensajes.pintar(p);
      si([p, v?.paradas.map((x) => x.estado), v?.precio, v?.litros, v?.precio_fijo, todas(e).map((x) => [x.casa, x.estado])], () => {
        cambiar(casas, selectorCasas(e, p, (x) => reemplazar(`/casa?p=${x.id}`)));
        titulo.textContent = `Casa ${p.casa}`;
        estado.textContent = frase(p, v);
        if (deQuien !== p.id) {
          deQuien = p.id;
          dibujo = new CasaDibujo({ numero: p.casa, cisterna: p.indicaciones.includes("cisterna"), etiqueta: `Dibujo de la casa ${p.casa}` });
          marco.replaceChildren(dibujo.el);
          dibujo.el.getBoundingClientRect();
        }
        dibujo.poner(p.estado === "descargado" ? 0.95 : 0.15, !!v);

        const vencido = p.estado === "qr_vencido" || p.estado === "en_revision";
        const actual = vencido ? PASOS.indexOf("cobrando") : PASOS.indexOf(p.estado);
        pasos.replaceChildren(...PASOS.map((x, i) => {
          const nombre = i === actual && vencido ? p.estado : x;
          return h("li", { class: `${i < actual ? "hecho" : i === actual ? "ahora" : ""} ${i === actual ? p.estado : ""}`, "aria-current": i === actual && "step" },
            h("i", {}, icono(i < actual ? "listo" : ESTADOS[nombre][1])), h("span", {}, ESTADOS[nombre][0]));
        }));

        const movible = p.estado === "asignado" || p.estado === "en_espera";
        cambiar(acciones,
          ["cobrando", "qr_vencido"].includes(p.estado) && enlace(p.estado === "cobrando" ? "Pagar" : "Pedir otro cobro", `/pagar?p=${p.id}`, "principal"),
          p.pago && enlace("Ver recibo", `/recibo?p=${p.id}`, "principal"),
          p.estado === "asignado" && h("a", { class: "boton", href: `/api/pedidos/${p.id}/calendario.ics`, download: "" }, icono("calendario"), "Agregar a mi calendario"),
          movible && boton("Cambiar pedido", () => cambiarPedido(p), "", icono("cambiar")),
          (movible || p.estado === "en_puerta") && boton(`Cancelar casa ${p.casa}`, async () => { await hacer("POST", `/api/pedidos/${p.id}/cancelar`); await ir("/viaje"); }, "discreto"));
        cambiar(detalle, datos([
          ["Litros", litros(p.litros)],
          v && ["Paga en el ejemplo", pesos(p.total)],
          ["Su precio máximo", pesos(p.precio_max)],
          v && ["Esta pipa para ella sola", pesos(v.precio)],
          v && ["Ahorra", pesos(v.precio - p.total)],
          ["Puede recibir", nombreHorario(p)],
          ["Calle", p.angosta ? "Angosta" : "Normal"],
          p.indicaciones.length > 0 && ["Para el pipero", p.indicaciones.map((i) => app.info.indicaciones[i]).join(". ")],
        ]));
        cambiar(extra, p.estado === "descargado" && recepcion(p, v),
          p.estado === "asignado" && !v.precio_fijo && p.litros < v.capacidad * 0.8 && h("section", { class: "pila" }, h("h2", {}, "Por qué cambia tu precio"),
            h("p", {}, "Entre más litros junte la pipa, menos le toca a cada casa."), new CurvaPrecio({ precio: v.precio, capacidad: v.capacidad, mios: p.litros, juntos: v.litros }).el));
      });
    },
  };
}
