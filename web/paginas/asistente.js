// Asistente: contesta preguntas sobre tu demo con sus datos de este momento. Son reglas escritas a mano; no manda la pregunta a ningún lado.
import { ESTADOS, h, hora, icono, km, litros, lista, numero, pesos, plural } from "../util.js";
import { app, casas, enlace, todas, viajeDe } from "../nucleo.js";
import { CALCULOS } from "../estudio/calculos.js";

const limpio = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export function contestar(pregunta, e) {
  const q = limpio(pregunta), n = Number(q.match(/casa\s*(\d+)/)?.[1]), p = n && todas(e).find((x) => x.casa === n), v = p && viajeDe(e, p), letra = q.match(/pipa\s+([a-z])\b/)?.[1], pv = letra && e.viajes.find((x) => limpio(x.pipa).endsWith(letra));
  const c = casas(e), hechas = c.filter((x) => x.estado === "descargado"), pend = c.filter((x) => x.estado !== "descargado").sort((a, b) => a.hora - b.hora);
  if (n && !p) return [`No hay una casa ${n} en esta demo.`, "/viaje", "Ver los viajes"];
  if (p) {
    if (!v) return [`La casa ${n} está en lista de espera con ${litros(p.litros)}. ${p.motivo ?? ""}`, `/casa?p=${p.id}`, "Seguir esa casa"];
    if (/cuanto|precio|paga|cuesta|cobr/.test(q)) return [`La casa ${n} paga ${pesos(p.total)} del ejemplo por ${litros(p.litros)}. Lo máximo que puede pagar es ${pesos(p.precio_max)}.`, `/casa?p=${p.id}`, "Ver su cuenta"];
    if (/falta|antes|turno|lugar|parada/.test(q)) { const i = v.paradas.filter((x) => x.estado !== "descargado").findIndex((x) => x.id === p.id); return [p.estado === "descargado" ? `La casa ${n} ya recibió su agua.` : i ? `Antes de la casa ${n} faltan ${plural(i, "casa", "casas")}.` : `La casa ${n} es la siguiente.`, `/casa?p=${p.id}`, "Seguir esa casa"]; }
    return [p.estado === "descargado" ? `La casa ${n} ya recibió ${litros(p.litros)}.` : `La ${v.pipa} llega a la casa ${n} a las ${hora(p.hora)} con ${litros(p.litros)}. Ahora está: ${ESTADOS[p.estado][0].toLowerCase()}.`, `/casa?p=${p.id}`, "Seguir esa casa"];
  }
  if (pv) return [`La ${pv.pipa} sale a las ${hora(pv.inicio)}, visita ${plural(pv.paradas.length, "casa", "casas")} (${lista(pv.paradas.map((x) => x.casa))}), recorre ${km(pv.km)} y regresa a las ${hora(pv.regreso)}.`, "/gemelo", "Verla en 3D"];
  if (/siguiente|proxim|ahorita|sigue/.test(q)) return pend[0] ? [`Sigue la casa ${pend[0].casa}, a las ${hora(pend[0].hora)}.`, "/pipero", "Abrir el panel"] : ["Ya no hay entregas pendientes.", "/resumen", "Ver el resumen"];
  if (/espera/.test(q)) return [e.espera.length ? `En lista de espera: casas ${lista(e.espera.map((x) => x.casa))}.` : "Nadie está en lista de espera.", "/viaje", "Ver los viajes"];
  if (/kilometr|distancia|recorr/.test(q)) return [`Las pipas recorren ${km(e.viajes.reduce((t, x) => t + x.km, 0))} en total. Es una distancia estimada.`, "/mando", "Ver el mapa en 3D"];
  if (/entreg|llevan|van/.test(q) && /litro|agua|casa|cuant/.test(q)) return [`Van ${litros(hechas.reduce((t, x) => t + x.litros, 0))} en ${plural(hechas.length, "casa", "casas")}. Faltan ${plural(pend.length, "casa", "casas")}.`, "/resumen", "Ver el resumen"];
  if (/termina|acaba|regres/.test(q)) return [`La última pipa regresa a las ${hora(Math.max(...e.viajes.map((x) => x.regreso)))}.`, "/riesgo", "Ver qué tan probable es"];
  if (/litro.*(cuesta|precio)|precio.*litro/.test(q)) return [e.viajes.map((x) => `${x.pipa}: $${x.precio_litro?.toFixed(4)} por litro`).join(". ") + ".", "/como-funciona", "Cómo se calcula"];
  if (/codi|seguro|dinero|tarjeta|pagar/.test(q)) return ["El pago va directo a la cuenta del pipero con CoDi. PipaJunta nunca junta ni guarda el dinero, y la descarga se abre solo cuando llega la confirmación.", "/como-funciona", "Cómo funciona"];
  if (/cancel/.test(q)) return ["Puedes cancelar mientras la pipa no haya generado tu cobro. Entra otra casa de la lista y la ruta se vuelve a calcular.", "/viaje", "Ver los viajes"];
  const calc = CALCULOS.map((x) => [x, limpio(`${x.t} ${x.d}`).split(/\W+/).filter((w) => w.length > 4 && q.includes(w.slice(0, 6))).length]).sort((a, b) => b[1] - a[1])[0];
  if (calc[1]) return [`Para eso sirve «${calc[0].t}»: ${calc[0].d}`, `/estudio?h=${calc[0].id}`, "Abrirla"];
  return null;
}
const EJEMPLOS = ["¿A qué hora llega la casa 4?", "¿Cuánto paga la casa 5?", "¿Quién sigue?", "¿Qué casas están en espera?", "¿A qué hora terminan?", "¿Cuántos litros van entregados?"];
export function asistente() {
  const charla = h("div", { class: "charla", role: "log", "aria-live": "polite" }, h("p", { class: "del-asistente" }, "Pregúntame por una casa, una pipa o el día. Contesto con los datos de tu demo en este momento.")), i = h("input", { type: "text", id: "pregunta", maxlength: "140", autocomplete: "off", placeholder: "¿A qué hora llega la casa 4?" });
  const preguntar = (t) => { if (!t.trim()) return; const r = contestar(t, app.estado); charla.append(h("p", { class: "de-uno" }, t), h("div", { class: "del-asistente" }, h("p", {}, r ? r[0] : "Esa todavía no la sé contestar. Prueba con el número de una casa o con una pipa."), r && enlace(r[2], r[1], "chico"))); i.value = ""; charla.lastChild.scrollIntoView({ block: "nearest" }); };
  return { el: h("div", { class: "ancho pagina-asistente" }, h("div", { class: "cabeza-estudio" }, h("h1", {}, "Pregúntale a tu demo"), h("p", { class: "nota" }, "Responde con reglas fijas y tus datos. Tu pregunta no sale de este aparato.")), h("section", { class: "tarjeta" }, charla, h("div", { class: "rapidos" }, EJEMPLOS.map((t) => h("button", { type: "button", class: "boton chico", onclick: () => preguntar(t) }, t))), h("form", { class: "con-pregunta", onsubmit: (e) => { e.preventDefault(); preguntar(i.value); } }, h("label", { for: "pregunta", class: "oculto" }, "Tu pregunta"), i, h("button", { type: "submit", class: "boton principal" }, icono("mensaje"), "Preguntar")))) };
}
