// Planeación: riesgo del día, puntos de entrega, calendario de pipas, prioridades y turnos.
import { IMPRIMIR, imprimir } from "../aparato.js";
import { avisar, descargar, guardado, h, hora, icono, litros, nivelar, numero, plural, mandarWhatsApp, recordatorio, s, puede3D } from "../util.js";
import { boton, cambiar, conDemo } from "../nucleo.js";
import { barras } from "../estudio/motor.js";
import { MINUTOS_DESCARGA } from "../dia.js";

const azar = (n) => () => { n |= 0; n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const cabeza = (t, d) => h("div", { class: "cabeza-estudio" }, h("h1", {}, t), h("p", { class: "entrada" }, d));
function rango(id, texto, ini, min, max, paso, u, al) { const i = h("input", { type: "range", id, min: String(min), max: String(max), step: String(paso) }), o = h("output", { for: id }); const f = () => { nivelar(i); o.textContent = `${numero(Number(i.value))}${u}`; }; i.value = ini; i.addEventListener("input", () => { f(); al(Number(i.value)); }); f(); return h("div", { class: "campo" }, h("label", { for: id }, texto), h("div", { class: "con-rango" }, i, o)); }

// ---------- riesgo del día ----------
export function riesgo() {
  let e, trafico = 25, falla = 3;
  const res = h("div", { class: "salida-estudio", "aria-live": "polite" });
  function pintar(nuevo) {
    e = nuevo ?? e; if (!e) return;
    const N = 3000, r = azar(42), normal = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(6.2832 * r()), fines = [], llega = new Map(), todoBien = { n: 0 };
    for (let k = 0; k < N; k++) {
      let fin = 0, bien = true;
      for (const v of e.viajes) {
        let t = v.inicio, plan = v.inicio;
        for (const p of v.paradas) {
          const viaje = Math.max(p.hora - plan, 0), real = viaje * Math.max(0.6, 1 + 0.05 + (trafico / 100) * normal()) + (r() < falla / 100 ? 20 + 40 * r() : 0);
          t += real; const a = llega.get(p.id) ?? { p, x: [], tarde: 0 }; a.x.push(t); if (t > p.hasta) { a.tarde++; bien = false; } llega.set(p.id, a);
          plan = p.hora + MINUTOS_DESCARGA; t += MINUTOS_DESCARGA * (0.85 + 0.35 * r());
        }
        fin = Math.max(fin, t + Math.max(v.regreso - plan, 0));
      }
      fines.push(fin); if (bien) todoBien.n++;
    }
    fines.sort((a, b) => a - b); const q = (x, p) => x[Math.floor((x.length - 1) * p)], a = fines[0], b = q(fines, 0.995), n = 9, paso = (b - a) / n || 1;
    cambiar(res, h("p", { class: "resultado-estudio" }, `${Math.floor((todoBien.n / N) * 100)}% de los días todos reciben a tiempo`), h("p", { class: "entrada" }, `Se ensayaron ${numero(N)} días con tráfico distinto. En 9 de cada 10 las pipas terminan antes de las ${hora(Math.round(q(fines, 0.9)))}.`),
      barras(Array.from({ length: n }, (_, i) => [hora(Math.round(a + i * paso)), (fines.filter((x) => x >= a + i * paso && (i === n - 1 || x < a + (i + 1) * paso)).length / N) * 100]), "%", "Hora en que termina el día y qué tan seguido pasa"),
      h("div", { class: "tabla", tabindex: "0", role: "region", "aria-label": "Tabla" }, h("table", {}, h("thead", {}, h("tr", {}, ["Casa", "Plan", "Lo más probable", "Su límite", "A tiempo"].map((t) => h("th", { scope: "col" }, t)))), h("tbody", {}, [...llega.values()].sort((x, y) => x.p.casa - y.p.casa).map(({ p, x, tarde }) => { x.sort((c, d) => c - d); const ok = 1 - tarde / N; return h("tr", {}, h("th", { scope: "row" }, `Casa ${p.casa}`), h("td", {}, hora(p.hora)), h("td", {}, `${hora(Math.round(q(x, 0.1)))} a ${hora(Math.round(q(x, 0.9)))}`), h("td", {}, hora(p.hasta)), h("td", {}, h("b", { class: ok < 0.8 ? "mal" : "bien" }, `${Math.floor(ok * 100)}%`))); })))));
  }
  return { pintar, el: h("div", { class: "ancho herramienta-estudio" }, cabeza("Riesgo del día", "¿Qué tan probable es que todos reciban a tiempo? Se ensaya el día miles de veces con los viajes de tu demo."), h("div", { class: "dos-estudio" }, h("section", { class: "tarjeta" }, rango("trafico", "Qué tanto cambia el tráfico", trafico, 0, 80, 5, "%", (x) => { trafico = x; pintar(); }), rango("falla", "Contratiempos por tramo", falla, 0, 30, 1, "%", (x) => { falla = x; pintar(); }), h("p", { class: "nota" }, "Cada tramo se alarga o se acorta al azar. Un contratiempo agrega de 20 a 60 minutos. Es un ensayo: no cambia ningún pedido.")), h("section", { class: "tarjeta" }, res))) };
}

// ---------- puntos de entrega ----------
export function puntos() {
  let k = 3, semilla = 5, radio = 250, casas = [], mapa, ver;
  const lienzo = h("div", { class: "mapa3d" }), texto = h("div", { "aria-live": "polite" });
  const nueva = () => { const r = azar(semilla); casas = Array.from({ length: 48 }, () => { const c = Math.floor(r() * 4); return [[260, 180], [700, 150], [420, 400], [780, 420]][c].map((x, i) => Math.min(Math.max(x + (r() + r() + r() - 1.5) * (i ? 170 : 230), 30), i ? 490 : 930)); }); };
  function agrupar() {
    let mejor; const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    for (let v = 0; v < 8; v++) { const r = azar(v * 99 + semilla); let c = [casas[Math.floor(r() * casas.length)]]; while (c.length < k) { const w = casas.map((x) => Math.min(...c.map((y) => d(x, y))) ** 2), t = w.reduce((a, b) => a + b, 0); let u = r() * t, i = 0; while ((u -= w[i]) > 0 && i < w.length - 1) i++; c.push(casas[i]); }
      let de; for (let i = 0; i < 25; i++) { de = casas.map((x) => c.reduce((m, y, j) => (d(x, y) < d(x, c[m]) ? j : m), 0)); c = c.map((y, j) => { const g = casas.filter((_, n) => de[n] === j); return g.length ? [0, 1].map((z) => g.reduce((t, x) => t + x[z], 0) / g.length) : y; }); }
      const t = casas.reduce((a, x, n) => a + d(x, c[de[n]]), 0); if (!mejor || t < mejor.t) mejor = { c, de, t }; }
    return mejor;
  }
  function pintar() {
    const { c, de, t } = agrupar(), col = ["#0077A8", "#C0307A", "#8A6A00", "#16794A", "#5B4BA8", "#B4532A", "#2F7F86", "#8C3A3A"], lejos = casas.map((x, n) => Math.hypot(x[0] - c[de[n]][0], x[1] - c[de[n]][1]) * 1.0), dentro = lejos.filter((x) => x <= radio).length;
    const en = ([x, y]) => [-(y - 260) / 110_540, (x - 480) / 105_000]; ver = () => mapa?.armar(casas.map((x, n) => ({ puntos: [en(x), en(c[de[n]])], color: col[de[n]] })), c.map((x, j) => ({ punto: en(x), texto: String.fromCharCode(65 + j), color: col[j] })), { cajas: casas.map((x, n) => ({ punto: en(x), color: col[de[n]], lejos: lejos[n] > radio })), hilos: true }); ver();
    cambiar(texto, h("p", { class: "resultado-estudio" }, `${numero(t / casas.length)} metros en promedio`), h("p", {}, `${dentro} de ${casas.length} casas quedan a menos de ${radio} metros de su punto. La pipa hace ${k} paradas en lugar de ${casas.length}.`));
  }
  nueva(); pintar();
  return { async montar() { if (!puede3D()) { lienzo.append(h("p", { class: "nota" }, "Este aparato no puede mostrar el mapa en 3D.")); return; } const { ColoniaToca } = await import("../tres/toca.js"); if (!lienzo.isConnected) return; mapa = new ColoniaToca(lienzo, { sur: -260 / 110_540, norte: 260 / 110_540, oeste: -480 / 105_000, este: 480 / 105_000 }, { etiqueta: "Puntos de entrega en la colonia en 3D" }); ver(); }, quitar: () => mapa?.quitar(), el: h("div", { class: "ancho herramienta-estudio" }, cabeza("Puntos de entrega", "Cuando la calle no deja pasar a la pipa, encuentra los mejores lugares para que todos caminen lo menos posible."), h("div", { class: "dos-estudio invertido" }, h("section", { class: "tarjeta" }, rango("k", "Puntos de entrega", k, 1, 8, 1, "", (x) => { k = x; pintar(); }), rango("radio", "Distancia que pueden caminar", radio, 50, 600, 10, " m", (x) => { radio = x; pintar(); }), boton("Otra colonia", () => { semilla = Math.floor(Math.random() * 1e6); nueva(); pintar(); }, "chico", icono("casa")), texto, h("p", { class: "nota" }, "Colonia ficticia de 960 por 520 metros, medida en línea recta.")), h("section", { class: "tarjeta" }, lienzo))) };
}

// ---------- calendario de pipas ----------
export function semana() {
  const g = guardado.leer("semana", null) ?? [["Casa 1", 2000, 7], ["Casa 2", 1500, 5], ["Casa 3", 3000, 10], ["Casa 4", 1000, 4], ["Casa 5", 2500, 8]]; let cap = guardado.leer("semana-pipa", 10000);
  const filas = h("div", { class: "filas-semana" }), cal = h("div");
  let plan = [];
  function planear() {
    plan = []; const toca = g.map(([, , d]) => d);
    for (let dia = 0; dia < 28; dia++) {
      if (!toca.some((t) => t <= dia)) continue;
      // Sale una pipa cuando a alguien ya le toca y se suben los que están por necesitar.
      const orden = g.map((x, i) => i).sort((a, b) => toca[a] - toca[b]); let carga = 0; const van = [];
      for (const i of orden) if (toca[i] <= dia + g[i][2] * 0.55 && carga + g[i][1] <= cap) { carga += g[i][1]; van.push(i); toca[i] = dia + g[i][2]; }
      for (const i of orden) if (!van.includes(i) && toca[i] <= dia) toca[i] = dia + 1;
      plan.push({ dia, van, carga });
    }
  }
  function pintar() {
    guardado.poner("semana", g); guardado.poner("semana-pipa", cap); planear(); const h0 = new Date(), de = (n) => new Date(h0.getFullYear(), h0.getMonth(), h0.getDate() + n, 9), corre = (h0.getDay() + 6) % 7, solos = g.reduce((t, [, , d]) => t + Math.floor(27 / d), 0);
    cambiar(cal, h("p", { class: "resultado-estudio" }, `${plural(plan.length, "pipa", "pipas")} en 4 semanas`), g.some((x) => x[1] > cap) && h("p", { class: "alto" }, icono("alerta"), `${g.filter((x) => x[1] > cap).map((x) => x[0]).join(", ")}: pide más de lo que le cabe a la pipa, así que no entra en el calendario.`), h("p", {}, `Cada quien por su cuenta pediría ${solos}. La pipa sale llena al ${Math.round((plan.reduce((t, p) => t + p.carga, 0) / Math.max(plan.length * cap, 1)) * 100)}% en promedio.`),
      h("div", { class: "calendario" }, ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((d) => h("b", {}, d)), Array.from({ length: corre }, () => h("span")), Array.from({ length: 28 }, (_, n) => { const p = plan.find((x) => x.dia === n), b = h("i"); if (p) b.style.height = `${(p.carga / cap) * 100}%`; return h("div", { class: p ? "con-pipa" : "", title: p ? p.van.map((i) => g[i][0]).join(", ") : null }, p && b, h("strong", {}, String(de(n).getDate())), p && h("small", {}, `${numero(p.carga)} L`)); })),
      h("ol", { class: "lista-plan" }, plan.slice(0, 8).map((p) => h("li", {}, h("strong", {}, de(p.dia).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" })), h("span", {}, `${litros(p.carga)}: ${p.van.map((i) => g[i][0]).join(", ")}`)))),
      h("div", { class: "botones" }, boton("Poner la siguiente en mi calendario", () => { const p = plan[0]; if (!p) return; descargar("pipa.ics", recordatorio({ titulo: "Llega la pipa compartida", texto: `${p.van.map((i) => g[i][0]).join(", ")}. ${litros(p.carga)}.`, cuando: de(p.dia) })); }, "chico principal", icono("calendario")), boton("Mandar el plan", () => { mandarWhatsApp(`Plan de pipas:\n${plan.map((p) => `${de(p.dia).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}: ${p.van.map((i) => g[i][0]).join(", ")} (${litros(p.carga)})`).join("\n")}`); }, "chico", icono("mensaje"))));
  }
  function editar() {
    filas.replaceChildren(h("div", { class: "fila-semana cab", "aria-hidden": "true" }, h("span", {}, "Casa"), h("span", {}, "Litros"), h("span", {}, "Cada cuántos días"), h("span")), ...g.map((x, i) => { const en = (j, t, min, max) => { const e = h("input", { type: j ? "number" : "text", "aria-label": `${t} de ${x[0]}`, maxlength: "24", min, max }); e.value = x[j]; e.addEventListener("input", () => { x[j] = j ? Math.min(Math.max(Number(e.value) || min, min), max) : e.value.slice(0, 24); pintar(); }); return e; }; return h("div", { class: "fila-semana" }, en(0, "Nombre"), en(1, "Litros", 100, 30000), en(2, "Días", 1, 28), h("button", { type: "button", class: "cerrar", "aria-label": `Quitar ${x[0]}`, disabled: g.length < 2, onclick: () => { g.splice(i, 1); editar(); pintar(); } }, icono("equis"))); }), boton("Agregar casa", () => { if (g.length >= 20) throw new Error("Caben hasta 20 casas."); let n = g.length + 1; while (g.some((x) => x[0] === `Casa ${n}`)) n++; g.push([`Casa ${n}`, 1500, 7]); editar(); pintar(); }, "chico", icono("mas")));
  }
  editar(); pintar();
  return { el: h("div", { class: "ancho herramienta-estudio" }, cabeza("Calendario de pipas", "Pon cada cuándo necesita agua cada casa y sale el calendario que junta los pedidos."), h("div", { class: "dos-estudio" }, h("section", { class: "tarjeta" }, filas, rango("cap", "Litros de la pipa", cap, 1000, 30000, 500, " L", (x) => { cap = x; pintar(); })), h("section", { class: "tarjeta" }, cal))) };
}

// ---------- prioridades ----------
export function prioridad() {
  const pesosDe = { dias: 35, salud: 30, gente: 20, reserva: 15 }, TXT = { dias: "Días sin agua", salud: "Personas enfermas, bebés o mayores", gente: "Personas en la casa", reserva: "No tener dónde guardar" };
  const r = azar(8), casas = Array.from({ length: 12 }, (_, i) => ({ n: i + 1, dias: Math.floor(r() * 9), salud: Math.floor(r() * 3), gente: 1 + Math.floor(r() * 8), reserva: r() < 0.4 ? 1 : 0, l: 500 + Math.floor(r() * 5) * 250 }));
  let hay = 6000; const tabla = h("div", { class: "tabla", tabindex: "0", role: "region", "aria-label": "Tabla" }), texto = h("div", { "aria-live": "polite" });
  function pintar() {
    const t = Object.values(pesosDe).reduce((a, b) => a + b, 0) || 1, pts = (c) => ((c.dias / 8) * pesosDe.dias + (c.salud / 2) * pesosDe.salud + (c.gente / 8) * pesosDe.gente + c.reserva * pesosDe.reserva) / t * 100;
    let q = hay; const x = casas.map((c) => ({ ...c, p: pts(c) })).sort((a, b) => b.p - a.p).map((c) => { const va = q >= c.l; if (va) q -= c.l; return { ...c, va }; });
    cambiar(texto, h("p", { class: "resultado-estudio" }, `Alcanza para ${x.filter((c) => c.va).length} casas`), h("p", {}, `Sobran ${litros(q)}. La primera es la casa ${x[0].n}.`));
    cambiar(tabla, h("table", {}, h("thead", {}, h("tr", {}, ["Casa", "Puntos", "Días sin agua", "Vulnerables", "Personas", "Sin reserva", "Litros", ""].map((c) => h("th", { scope: "col" }, c || h("span", { class: "oculto" }, "¿Va?"))))), h("tbody", {}, x.map((c) => h("tr", { class: c.va ? "va" : "" }, h("th", { scope: "row" }, `Casa ${c.n}`), h("td", {}, h("b", {}, String(Math.round(c.p)))), h("td", {}, String(c.dias)), h("td", {}, String(c.salud)), h("td", {}, String(c.gente)), h("td", {}, c.reserva ? "Sí" : "No"), h("td", {}, numero(c.l)), h("td", {}, c.va ? h("b", { class: "bien" }, "Recibe") : "Espera"))))));
  }
  pintar();
  return { el: h("div", { class: "ancho herramienta-estudio" }, cabeza("¿A quién surtir primero?", "Cuando no alcanza para todos, la colonia decide qué pesa más y el orden sale claro para todos."), h("div", { class: "dos-estudio" }, h("section", { class: "tarjeta" }, rango("hay", "Agua disponible", hay, 500, 20000, 250, " L", (x) => { hay = x; pintar(); }), Object.keys(pesosDe).map((k) => rango(`p-${k}`, TXT[k], pesosDe[k], 0, 100, 5, "", (x) => { pesosDe[k] = x; pintar(); })), h("p", { class: "nota" }, "Las 12 casas son ficticias. El orden es una propuesta: la decisión es de los vecinos.")), h("section", { class: "tarjeta" }, texto, tabla))) };
}

// ---------- turnos y cuentas cruzadas ----------
export function turnos() {
  const area = (id, texto, v, al) => { const a = h("textarea", { id, rows: "5" }, v); a.addEventListener("input", () => al(a.value)); return h("div", { class: "campo" }, h("label", { for: id }, texto), a); };
  let gente = guardado.leer("turnos", "Ana\nBeto\nCarla\nDavid"), tareas = guardado.leer("turnos-t", "Coordinar el pedido\nRecibir la pipa\nAnotar los pagos"), deudas = guardado.leer("turnos-d", "Ana 1800\nBeto 0\nCarla 350\nDavid 0");
  const rol = h("div", { class: "tabla", tabindex: "0", role: "region", "aria-label": "Tabla" }), saldo = h("div", { "aria-live": "polite" }), L = (t) => t.split("\n").map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 30);
  function pintar() {
    guardado.poner("turnos", gente); guardado.poner("turnos-t", tareas); guardado.poner("turnos-d", deudas);
    const p = L(gente), t = L(tareas), d0 = new Date(), lunes = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + ((8 - d0.getDay()) % 7 || 7));
    cambiar(rol, p.length && t.length ? h("table", {}, h("thead", {}, h("tr", {}, ["Semana del", ...t].map((x) => h("th", { scope: "col" }, x)))), h("tbody", {}, Array.from({ length: 8 }, (_, s) => { const f = new Date(+lunes); f.setDate(f.getDate() + s * 7); return h("tr", {}, h("th", { scope: "row" }, f.toLocaleDateString("es-MX", { day: "numeric", month: "short" })), t.map((_, i) => h("td", {}, p[(s + i) % p.length]))); }))) : h("p", {}, "Escribe al menos un nombre y una tarea."));
    // Quién le debe a quién, con el menor número de pagos que se puede sin complicarse.
    const x = L(deudas).map((r) => { const m = r.match(/^(.*?)[\s:$]+([\d,.]+)$/); return m ? [m[1], Math.round(Number(m[2].replace(/,/g, "")) * 100) || 0] : [r, 0]; }), tot = x.reduce((a, b) => a + b[1], 0), base = Math.floor(tot / Math.max(x.length, 1)), resto = tot - base * x.length, s = x.map(([n, m], i) => [n, m - base - (i < resto ? 1 : 0)]), pagos = [];
    for (let v = 0; v < 60; v++) { s.sort((a, b) => a[1] - b[1]); const a = s[0], b = s.at(-1); if (!a || a[1] >= 0) break; const m = Math.min(-a[1], b[1]); pagos.push([a[0], b[0], m]); a[1] += m; b[1] -= m; }
    const $ = (c) => `$${(c / 100).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;
    cambiar(saldo, h("p", { class: "resultado-estudio" }, pagos.length ? plural(pagos.length, "pago y quedan a mano", "pagos y quedan a mano") : "Ya están a mano"), h("p", {}, `Entre todos pusieron ${$(tot)}; a cada quien le tocan ${$(base)}.`), pagos.length > 0 && h("ul", { class: "pagos-cruzados" }, pagos.map(([a, b, m]) => h("li", {}, h("strong", {}, a), icono("flecha"), h("strong", {}, b), h("b", {}, $(m))))), pagos.length > 0 && boton("Mandar al grupo", () => { mandarWhatsApp(`Para quedar a mano:\n${pagos.map(([a, b, m]) => `${a} le paga ${$(m)} a ${b}`).join("\n")}`); }, "chico", icono("mensaje")));
  }
  pintar();
  return { el: h("div", { class: "ancho herramienta-estudio" }, cabeza("Turnos y cuentas", "Reparte las tareas sin discutir y salda quién le debe a quién con los menos pagos posibles."), h("div", { class: "dos-estudio" }, h("section", { class: "tarjeta" }, h("h2", {}, "Turnos"), area("gente", "Vecinos, uno por línea", gente, (v) => { gente = v; pintar(); }), area("tareas", "Tareas, una por línea", tareas, (v) => { tareas = v; pintar(); }), rol, boton(IMPRIMIR, () => imprimir("Turnos y cuentas"), "chico", icono("imprimir"))), h("section", { class: "tarjeta" }, h("h2", {}, "¿Quién le debe a quién?"), area("deudas", "Cuánto puso cada quien", deudas, (v) => { deudas = v; pintar(); }), saldo, h("p", { class: "nota" }, "Escribe el nombre y lo que puso. Se divide parejo.")))) };
}
