// 3. Viajes: las pipas, su ruta en el mapa y la lista de espera.
import { decir, etiqueta, h, hora, icono, km, litros, numero, pesos, plural, porLitro } from "../util.js";
import { boton, cambiar, casas, enlace, hacer, ir, nuevaDemo } from "../nucleo.js";
import { Cambios, porSalir, siCambia } from "../piezas.js";
import { colorDe, deLaDemo } from "../mapa.js";
import { Mapas } from "../mapas.js";
import { Dia } from "../dia.js";
import { Guia, mostrarGuia } from "../guia.js";
import { invitar } from "../invitar.js";
import { Pipa } from "../pipa.js";

const ABIERTOS = ["en_puerta", "cobrando", "qr_vencido", "en_revision", "pagado"];

export function viajes() {
  const guia = new Guia(), cambios = new Cambios(), resumen = h("p", { class: "entrada" });
  const lugar = h("div", { class: "viajes" }), espera = h("section", { class: "espera" }), hueco = h("div", { class: "mapa" });
  const fichas = new Map(), siEspera = siCambia(), dia = new Dia(() => mapa.pintar(...deLaDemo(ultimo), { animar: false }));
  let mapa, ultimo;

  const cancelar = (p) => boton(`Cancelar casa ${p.casa}`, async () => {
    await hacer("POST", `/api/pedidos/${p.id}/cancelar`);
    decir(cambios.mostrar() ?? "");
  }, "discreto");

  function fila(v, p, sigue) {
    const abierta = ABIERTOS.includes(p.estado);
    return h("li", { class: p.estado + (p === sigue && p.estado !== "asignado" ? " actual" : "") },
      h("a", { class: "datos-parada", href: `/casa?p=${p.id}`, "data-clave": `casa${p.id}` },
        h("strong", {}, `Casa ${p.casa}${p.propio ? " (tu pedido)" : ""}`), h("time", {}, hora(p.hora)),
        h("span", {}, litros(p.litros)), h("span", {}, pesos(p.total))),
      h("div", { class: "pie-parada" }, etiqueta(p.estado),
        p.hora > p.hasta && p.estado === "asignado" && h("span", { class: "nota" }, "Fuera de su horario"),
        h("div", { class: "acciones" },
          (p.estado === "asignado" || p.estado === "en_puerta") && cancelar(p),
          p === sigue && p.estado === "asignado" && boton("Llegó la pipa", async () => {
            await hacer("POST", `/api/pedidos/${p.id}/llegada`);
            await ir(`/puerta?p=${p.id}`);
          }, "llego"),
          abierta && enlace(p.estado === "pagado" ? "Descargar" : "Ver el cobro", `/puerta?p=${p.id}`, "llego"),
          p.estado === "descargado" && enlace("Ver recibo", `/recibo?p=${p.id}`, "discreto"))));
  }

  function ficha() {
    const pipa = new Pipa(), titulo = h("h2"), datos = h("p", { class: "datos" }), paradas = h("ol", { class: "paradas" }), si = siCambia();
    return {
      el: h("section", { class: "viaje" }, h("div", { class: "viaje-cabeza" }, titulo, datos), pipa.el, paradas),
      pintar(v, i) {
        pipa.pintar(v.paradas, v.capacidad);
        si([v, i], () => {
          const muestra = h("i", { class: "muestra", "aria-hidden": "true" });
          muestra.style.background = colorDe(i);
          titulo.replaceChildren(muestra, v.pipa, v.terminado ? " terminó" : "");
          cambiar(datos, [
            `${v.retraso ? `Sale a las ${hora(v.inicio)}, ${v.retraso} minutos tarde,` : `Sale a las ${hora(v.inicio)}`} y regresa a las ${hora(v.regreso)}.`,
            `${km(v.km)}, distancia estimada.`,
            v.libres ? `${litros(v.libres)} libres de ${numero(v.capacidad)}.` : `Va llena, con ${litros(v.capacidad)}.`,
            v.precio_litro && `${porLitro(v.precio_litro)} por litro, máximo ${porLitro(v.precio_litro_max)}.`,
            v.calificacion && `${v.calificacion.promedio.toFixed(1)} de 5 estrellas, ${plural(v.calificacion.cuantas, "casa", "casas")}.`,
          ].filter(Boolean).map((t) => h("span", {}, t)));
          const sigue = v.paradas.find((p) => p.estado !== "descargado");
          cambiar(paradas, v.paradas.map((p) => fila(v, p, sigue)));
        });
      },
    };
  }

  function pintarEspera(e) {
    const libres = e.pipas_libres.filter((p) => p.activa);
    cambiar(espera, h("h2", {}, "Lista de espera"),
      e.espera.length ? h("ul", {}, e.espera.map((p) => h("li", {},
        h("a", { class: "datos-parada", href: `/casa?p=${p.id}`, "data-clave": `casa${p.id}` }, h("strong", {}, `Casa ${p.casa}${p.propio ? " (tu pedido)" : ""}`), h("span", {}, litros(p.litros)),
          h("span", { class: "nota" }, p.motivo)),
        p.propio && cancelar(p)))) : h("p", {}, "Nadie está esperando."),
      e.espera.length > 0 && libres.map(porSalir),
      h("div", { class: "botones" }, enlace("Pedir agua", "/pedir", "principal", icono("gota")), boton("Invitar a un vecino", () => invitar(), "", icono("compartir")),
        enlace("Hacer un cartel", "/cartel", "", icono("cartel"))),
      h("p", { class: "nota vivo" }, `${plural(e.pantallas || 1, "pantalla ve", "pantallas ven")} esta demo en vivo.`),
      boton("Empezar de nuevo", async () => { mostrarGuia(); await nuevaDemo(); await ir("/viaje"); }, "discreto"));
  }

  return {
    el: h("div", { class: "ancho pagina-viaje" }, h("div", { class: "cabeza" }, h("h1", {}, "Viajes de hoy"), resumen),
      h("div", { class: "arriba" }, guia.el, cambios.el), h("div", { class: "lado" }, h("div", { class: "mapa-y-dia" }, hueco, dia.el), espera), lugar),
    montar() { mapa = new Mapas(hueco); },
    quitar() { dia.cerrar(); mapa?.quitar(); },
    pintar(e) {
      ultimo = e;
      guia.pintar(e);
      cambios.pintar(e);
      const total = e.viajes.reduce((t, v) => t + v.km, 0), solos = e.viajes.reduce((t, v) => t + v.km_separados, 0), n = casas(e).length;
      resumen.textContent = n ? `${plural(n, "casa", "casas")} con ${plural(e.viajes.length, "viaje", "viajes")}: ${km(total)} en lugar de los ${km(solos)} de surtir casa por casa.` : "No hay viajes armados. Pide agua o empieza de nuevo.";
      const vivos = new Set(e.viajes.map((v) => v.id));
      for (const [id, f] of fichas) if (!vivos.has(id)) { f.el.remove(); fichas.delete(id); }
      e.viajes.forEach((v, i) => {
        if (!fichas.has(v.id)) { const f = ficha(); fichas.set(v.id, f); lugar.append(f.el); }
        fichas.get(v.id).pintar(v, i);
      });
      siEspera([e.espera, e.pipas_libres, e.pantallas], () => pintarEspera(e));
      if (mapa && !dia.activo) mapa.pintar(...deLaDemo(e));
      if (mapa) dia.pintar(e, mapa);
    },
  };
}
