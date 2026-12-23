// Piezas que se repiten: cambios recientes, medidor, mensajes, confirmación del pago y numerito de litros.
import { liga } from "./aparato.js";
import { avisar, etiqueta, fecha, guardado, h, icono, km, lista, litros, numero, pesos, plural, recordatorio, descargar, reloj } from "./util.js";
import { app, boton, cambiar, hacer, todas, viajeDe, vistos } from "./nucleo.js";

// Solo repinta si cambió lo que se enseña: así no se pierde lo que alguien está escribiendo.
export function siCambia() {
  let firma;
  return (valor, pintar) => {
    const nueva = JSON.stringify(valor);
    if (nueva !== firma) { firma = nueva; pintar(); }
  };
}

// Cuántas personas viven en la casa. Se acuerda en este aparato.
export class Gente {
  constructor(alCambiar) {
    const g = guardado.leer("personas", 4);
    this.n = g >= 1 && g <= 20 ? Math.round(g) : 4;
    this.cuantas = h("output", { class: "cuantas" });
    const paso = (d) => h("button", { type: "button", class: "paso chico", "aria-label": d > 0 ? "Una persona más" : "Una persona menos", onclick: () => this.poner(this.n + d) }, d > 0 ? "+" : "−");
    this.el = h("div", { class: "gente" }, h("span", {}, "En casa son"), paso(-1), this.cuantas, paso(1));
    this.alCambiar = alCambiar;
    this.cuantas.textContent = plural(this.n, "persona", "personas");
  }
  poner(n) {
    this.n = Math.min(Math.max(n, 1), 20);
    guardado.poner("personas", this.n);
    this.cuantas.textContent = plural(this.n, "persona", "personas");
    this.alCambiar(this.n);
  }
}
// La ONU considera suficientes de 50 a 100 litros diarios por persona.
export const diasQueAlcanza = (l, personas) => [Math.floor(l / personas / 100), Math.floor(l / personas / 50)];

// Cuánto falta para que salga una pipa.
export function medidor(valor, meta, texto) {
  const barra = h("i", { class: valor >= meta ? "lleno" : "" });
  barra.style.width = `${Math.min(valor / meta, 1) * 100}%`;
  return h("div", { class: "medidor" }, h("div", { "aria-hidden": "true" }, barra), h("p", {}, texto));
}

// Lo que más llenaría a una pipa libre con la lista de espera de ahorita.
export const porSalir = (p) => medidor(p.juntos, p.minimo, p.juntos < p.minimo ? `La ${p.nombre} sale con ${litros(p.minimo)}. Van ${numero(p.juntos)}.`
  : `La ${p.nombre} ya juntaría ${litros(p.juntos)}, pero los horarios de esas casas no caben en un solo viaje.`);

// ---------- qué cambió ----------

const enlistar = (ns) => `${ns.length === 1 ? "la casa" : "las casas"} ${lista(ns)}`;

function comparar(c) {
  const ruta = (titulo, orden, k, otro) => h("div", {}, h("dt", {}, titulo), h("dd", {},
    h("span", { class: "orden" }, orden.map((n) => h("i", { class: otro.includes(n) ? "" : "distinta" }, String(n)))), h("b", {}, km(k))));
  return h("dl", { class: "antes-despues" }, ruta("Antes", c.orden_antes, c.km_antes, c.orden_despues), ruta("Ahora", c.orden_despues, c.km_despues, c.orden_antes));
}

function contarCambio(c, e) {
  const p = todas(e).find((x) => x.id === c.pedido), v = p && viajeDe(e, p);
  const formado = c.viajes_nuevos?.length > 0 && h("p", {}, `Con la lista de espera se formó otro viaje: ${lista(c.viajes_nuevos)}.`);
  const reprogramado = c.reprogramado && h("p", {}, `La ${c.pipa} no llega al 80% de su carga y se reprograma. Sus casas pasan a la lista de espera y a nadie se le cobra.`);
  switch (c.tipo) {
    case "cancelacion": {
      const vuelve = !todas(e).some((x) => x.casa === c.casa) && boton(`La casa ${c.casa} vuelve a pedir`, () => hacer("POST", `/api/pedidos/${c.pedido}/regresar`), "discreto");
      if (!c.pipa) return [`La casa ${c.casa} salió de la lista de espera`, formado, vuelve];
      if (c.reprogramado) return [`La casa ${c.casa} canceló y la ${c.pipa} se reprograma`, reprogramado, formado, vuelve];
      return [c.entraron.length ? `Salió la casa ${c.casa} y ${c.entraron.length === 1 ? "entró" : "entraron"} la ${lista(c.entraron)}` : `Salió la casa ${c.casa} y nadie más cabía`,
        comparar(c), !c.entraron.length && h("p", {}, "El viaje sigue. El precio por litro sube un poco, sin pasar del máximo de cada casa."), formado, vuelve];
    }
    case "pedido": case "regreso": {
      if (!p) return null;
      const quien = c.tipo === "pedido" ? `Tu pedido es la casa ${c.casa} y` : `La casa ${c.casa} volvió a pedir y`;
      const libre = e.pipas_libres.find((x) => x.activa && x.juntos && x.juntos < x.minimo);
      return [`${quien} ${v ? `va en la ${v.pipa}` : "quedó en lista de espera"}`,
        h("p", {}, v ? `Paga ${pesos(p.total)} por ${litros(p.litros)}. Su precio máximo es ${pesos(p.precio_max)}.`
          : libre ? `La ${libre.nombre} sale cuando la lista junte ${litros(libre.minimo)}. Van ${numero(libre.juntos)}.` : p.motivo)];
    }
    case "cambio": return [`La casa ${c.casa} ${c.quedo_en ? `va en la ${c.quedo_en}` : "quedó en lista de espera"} con su pedido nuevo`,
      c.orden_despues && c.orden_antes.join() !== c.orden_despues.join() && comparar(c), reprogramado, formado];
    case "retraso": return [c.minutos ? `La ${c.pipa} va ${c.minutos} minutos tarde` : `La ${c.pipa} ya va a tiempo`,
      h("p", {}, c.minutos ? "Se movió la hora de llegada de las casas que faltan." : "Las horas de llegada volvieron a las del plan."),
      c.salieron.length > 0 && h("p", {}, `Ya no alcanza el horario de ${enlistar(c.salieron)}. Se le busca lugar en otra pipa.`), reprogramado, formado];
    case "suspension": return [`La ${c.pipa} no puede seguir`,
      c.movidas.length > 0 && h("p", {}, `Pasaron a otra pipa ${enlistar(c.movidas)}.`),
      c.esperan.length > 0 && h("p", {}, `En lista de espera: ${enlistar(c.esperan)}. A nadie se le cobra.`)];
    case "pipa": return [c.nueva ? `La ${c.pipa} ya está disponible` : `La ${c.pipa} volvió a estar disponible`,
      formado || h("p", {}, "Saldrá cuando la lista de espera junte el 80% de su carga.")];
  }
  return null;
}

export class Cambios {
  constructor() {
    this.el = h("div", { class: "hueco-cambio" });
    this.si = siCambia();
  }
  pintar(e) {
    const c = e.ultimo_cambio;
    this.si([c, e.pipas_libres, todas(e).map((p) => [p.id, p.estado])], () => {
      const oculto = guardado.leer("cambio-visto") === JSON.stringify(c);
      const [titulo, ...resto] = (c && !oculto && contarCambio(c, e)) || [];
      cambiar(this.el, titulo && h("section", { class: "cambio", "data-tipo": c.tipo }, h("h2", {}, titulo), ...resto,
        h("button", { type: "button", class: "cerrar", "aria-label": "Ocultar este aviso", onclick: () => { guardado.poner("cambio-visto", JSON.stringify(c)); this.el.replaceChildren(); } }, icono("equis"))));
    });
  }
  mostrar() {
    const el = this.el.querySelector(".cambio");
    el?.scrollIntoView({ block: "nearest", behavior: "instant" });
    return el?.querySelector("h2")?.textContent;
  }
}

// ---------- mensajes entre pipero y vecino ----------

export class Mensajes {
  constructor(de) {
    this.de = de;
    this.resumen = h("summary");
    this.cuerpo = h("div", { class: "hilo" });
    this.el = h("details", { class: "mensajes" }, this.resumen, this.cuerpo);
    this.si = siCambia();
  }
  pintar(p) {
    this.si([p.id, p.mensajes, p.estado], () => {
      const puede = !["en_espera", "cancelado"].includes(p.estado), otro = this.de === "pipero" ? "el vecino" : "el pipero";
      this.el.hidden = !puede;
      const nuevos = p.mensajes.length > (this.cuantos ?? p.mensajes.length) && p.mensajes.at(-1).de !== this.de;
      this.cuantos = p.mensajes.length;
      if (nuevos) this.el.open = true;
      this.resumen.replaceChildren(icono("mensaje"), p.mensajes.length ? `Mensajes con ${otro} (${p.mensajes.length})` : `Escribirle ${otro === "el vecino" ? "al vecino" : "al pipero"}`);
      cambiar(this.cuerpo,
        p.mensajes.length > 0 && h("ol", {}, p.mensajes.map((m) => h("li", { class: m.de === this.de ? "mio" : "suyo" }, m.texto, h("time", {}, reloj(m.cuando * 1000))))),
        h("div", { class: "rapidos" }, Object.entries(app.info.mensajes[this.de]).map(([codigo, texto]) =>
          boton(texto, () => hacer("POST", `/api/pedidos/${p.id}/mensaje`, { de: this.de, codigo }), "chico"))));
    });
  }
}

// ---------- después de la entrega ----------

export const calificar = (p, v) => h("fieldset", { class: "estrellas" }, h("legend", {}, `¿Cómo te fue con la ${v.pipa}?`),
  h("div", {}, [1, 2, 3, 4, 5].map((n) => h("label", { class: n <= (p.estrellas ?? 0) ? "puesta" : "" },
    h("input", { type: "radio", name: "estrellas", value: String(n), checked: p.estrellas === n, "data-clave": `estrella${n}`,
      onchange: () => hacer("POST", `/api/pedidos/${p.id}/calificacion`, { estrellas: n }).catch((e) => avisar(e.message, "mal")) }),
    icono("estrella"), h("span", { class: "oculto" }, plural(n, "estrella", "estrellas"))))));

// Cuánto dura el agua que llegó y cuándo conviene volver a pedir.
export function paraLaProxima(p) {
  const dura = h("p"), hueco = h("div", { class: "botones" });
  const pintar = () => {
    const [menos, mas] = diasQueAlcanza(p.litros, gente.n), dia = new Date();
    dia.setDate(dia.getDate() + Math.max(menos - 1, 1));
    dia.setHours(9, 0, 0, 0);
    dura.textContent = mas < 1 ? "Les alcanza para menos de un día." : `Les alcanza para ${menos || "menos de 1"} a ${plural(mas, "día", "días")}, con 50 a 100 litros diarios por persona.`;
    cambiar(hueco, boton(`Recordármelo el ${fecha(dia)}`, async () => {
      const listo = await descargar("volver-a-pedir-agua.ics", recordatorio({ titulo: "Pedir agua", texto: `Ya se está acabando el agua que llegó. Pide en ${liga("/pedir")}`, cuando: dia }));
      if (listo !== false) avisar("Abre el archivo para agregarlo a tu calendario.", "bien");
    }, "", icono("calendario")));
  };
  const gente = new Gente(pintar);
  pintar();
  return h("section", { class: "proxima" }, h("h2", {}, "¿Cuándo vuelves a pedir?"), gente.el, dura, hueco);
}

// La ruta que le falta a una pipa, con todas sus paradas, para Google Maps.
export function enGoogleMaps(v) {
  const punto = (p) => `${p.lat},${p.lng}`, faltan = v.paradas.filter((p) => p.estado !== "descargado"), ultima = v.paradas.findLast((p) => p.estado === "descargado");
  if (!faltan.length) return null;
  const q = new URLSearchParams({ api: "1", travelmode: "driving", origin: ultima ? punto(ultima) : v.salida.join(","), destination: punto(faltan.at(-1)) });
  if (faltan.length > 1) q.set("waypoints", faltan.slice(0, -1).map(punto).join("|"));
  return `https://www.google.com/maps/dir/?${q}`;
}

// Lo que se llevaría una terminal de tarjeta: 3.50% más IVA, la tarifa que publica Point de Mercado Pago.
export const comisionTarjeta = (centavos) => Math.round(centavos * 0.035 * 1.16);

// ---------- la primera vez que alguien paga con CoDi ----------

export const primeraVez = () => [
  h("ol", { class: "numerada" }, ["Entra a la app de tu banco y busca CoDi. Puede decir «Pagar con CoDi», «Operaciones con QR» o «Cobro digital».", "Si nunca lo has usado, actívalo ahí mismo.",
    "Escanea el QR del cobro.", "Revisa que el monto sea el mismo que en la pantalla.", "Autoriza como en cualquier transferencia: con tu clave, tu huella o tu cara."].map((t) => h("li", {}, t))),
  h("p", { class: "nota" }, "CoDi no cobra comisión. Los nombres de las opciones cambian en cada banco. ",
    h("a", { href: "https://www.banxico.org.mx/sistemas-de-pago/codi-cobro-digital-banco-me.html", target: "_blank", rel: "noopener" }, "Más información en Banxico"))];

// ---------- los siete pasos con los que se confirma un pago ----------

export function confirmacion(p) {
  const g = p.pago, aviso = g.via === "aviso", visto = vistos.get(p.id);
  const ms = (n) => (n < 1000 ? `${plural(Math.max(Math.round(n), 1), "milésima", "milésimas")} después` : `${(n / 1000).toFixed(1)} segundos después`);
  const pasos = [
    [aviso ? "Llegó el aviso de pey" : "PipaJunta le preguntó a pey por este cobro", reloj(g.recibido_ms, true)],
    [aviso ? "La firma del aviso es válida" : "pey respondió que ya está pagado"],
    ["Ese pago no estaba registrado"],
    [`Corresponde al cobro de la casa ${p.casa}`],
    [`El monto coincide: ${pesos(g.monto)}`],
    ["Se guardó el pago y se abrió la descarga, en un solo paso", ms(g.guardado_ms - g.recibido_ms)],
    ["Las pantallas cambiaron solas", visto && ms(visto - g.guardado_ms)],
  ];
  return h("ol", { class: "confirmacion" }, pasos.map(([texto, cuando]) => h("li", {}, icono("listo"), h("span", {}, texto), cuando && h("time", {}, cuando))));
}

// ---------- fila de casas para cambiar rápido ----------

export function selectorCasas(e, elegida, alElegir) {
  return h("nav", { class: "selector", "aria-label": "Elegir casa" }, todas(e).sort((a, b) => a.casa - b.casa).map((p) =>
    h("button", { type: "button", "data-clave": `casa${p.casa}`, class: p.estado, "aria-pressed": String(p.id === elegida?.id), "aria-label": `Casa ${p.casa}`, onclick: () => alElegir(p) }, String(p.casa))));
}

export const resumenCasa = (p) => h("div", { class: "resumen-casa" }, h("strong", {}, `Casa ${p.casa}${p.propio ? " (tu pedido)" : ""}`), etiqueta(p.estado));
