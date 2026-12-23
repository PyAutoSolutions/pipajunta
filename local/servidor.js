// El servidor de PipaJunta (app/pedidos.py, piperos.py, vista.py, recibos.py, mis_datos.py y main.py) dentro del navegador.
// Sirve para abrir la app con un solo enlace, sin instalar nada. Los datos se quedan en este aparato.
// No cobra: el cobro CoDi necesita la llave de pey, que solo puede vivir en el servidor de verdad.
import { CARGA, DESCARGA, M_MIN, casa, insertar, laboratorio, leSirve, litrosDe, llegadas, mejorCarga, metros, metrosRuta, ordenar, pipa, planear, red, rellenar } from "./optimizador.js";

const SALIDA = [19.36, -99.29], ZONA = { sur: 19.34, norte: 19.39, oeste: -99.325, este: -99.255 };
const HORARIOS = { manana: [480, 720], tarde: [720, 1080], todo: [480, 1080] }, DIA = 86_400;
const INDICACIONES = { cisterna: "Descarga en cisterna", azotea: "Tinaco en la azotea", manguera: "Lleva manguera larga", porton: "Toca el portón, no hay timbre" };
const PIPAS = [["Pipa A", 10_000, 180_000, false, 480], ["Pipa B", 5_000, 95_000, true, 540]], PIPA_DE_ESPERA = ["Pipa C", 5_000, 95_000, true, 780];
const CASAS = [[1, 2000, 19.369, -99.2786, false, "cisterna"], [2, 2000, 19.3736, -99.2747, false, "azotea"], [3, 1500, 19.3717, -99.269, false, "azotea,manguera"], [4, 3000, 19.3781, -99.2671, false, "cisterna"], [5, 1500, 19.3808, -99.2757, false, "azotea,porton"], [6, 1500, 19.3672, -99.3014, false, "azotea"], [7, 1000, 19.3717, -99.3072, true, "azotea,manguera"], [8, 2500, 19.3555, -99.3043, false, "cisterna"]];
const CASAS_EN_ESPERA = [[9, 2000, 19.3817, -99.2719, false, "cisterna"], [10, 1000, 19.3618, -99.3129, true, "azotea,manguera"]];
const MENSAJES = {
  pipero: { camino: "Ya voy en camino.", llegue: "Ya llegué. ¿Me abres?", tarde: "Voy a llegar un poco tarde.", entrada: "Ten lista la entrada de tu tinaco o cisterna." },
  vecino: { abro: "Ya te abro.", espera: "Dame cinco minutos, por favor.", porton: "Toca fuerte el portón.", gracias: "Muchas gracias." },
};
const PROBLEMAS = { menos: "llegó menos agua", sucia: "el agua venía sucia", tarde: "la pipa llegó tarde", dano: "hubo un daño en la casa" };
const EN_CURSO = ["en_puerta", "cobrando", "qr_vencido", "en_revision", "pagado", "descargado"], MAX_PROPIOS = 10, MAX_PIPAS = 6;
const SIN_COBRO = "El cobro todavía no está conectado. No se te cobró nada.";

export class Problema extends Error { constructor(codigo, texto) { super(texto); this.codigo = codigo; } }
const falla = (c, t) => { throw new Problema(c, t); }, invalido = () => falla(422, "Revisa los datos: falta alguno o no es válido.");
const n = (x) => String(x).replace(/\B(?=(\d{3})+$)/g, ","), suma = (l, f) => l.reduce((a, x) => a + f(x), 0), km = (m) => red(m / 1000, 2);

// ---------- dónde se guarda ----------
let almacen = { leer: () => null, poner() {} }, D = null, avisados = () => {}, reloj = () => Date.now();
const ahora = () => Math.floor(reloj() / 1000);
export function preparar(a, avisar, r) { almacen = a; avisados = avisar ?? avisados; reloj = r ?? reloj; D = null; }
function cargar() { try { D = JSON.parse(almacen.leer()) ?? null; } catch { D = null; } vencio = !!D && (D.v !== 1 || D.vence <= ahora()); if (vencio) D = null; }
let vencio = false;
const sesion = () => D ?? falla(404, vencio ? "Tu sesión de la demo ya terminó. Empieza otra." : "Todavía no empiezas la demo.");
const anotar = (tipo, texto) => D.bitacora.push({ id: ++D.serie, cuando: ahora(), tipo, texto });

// ---------- precios ----------
const porLitros = (precio, l, base) => Math.floor((2 * precio * l + base) / (2 * base));
export function repartir(precio, ls, maximos) {
  const total = suma(ls, (x) => x), partes = ls.map((l) => porLitros(precio, l, total)); let falta = precio - suma(partes, (x) => x);
  for (let i = partes.length - 1; i >= 0 && falta; i--) { const libre = Math.max((maximos ? maximos[i] : precio) - partes[i], 0), a = falta > 0 ? Math.min(falta, libre) : Math.max(falta, -partes[i]); partes[i] += a; falta -= a; } return partes;
}
export const precioMaximo = (l, angosta = false) => Math.max(...[...PIPAS, PIPA_DE_ESPERA].filter((p) => p[3] || !angosta).map(([, cap, precio]) => Math.ceil((precio * l * 100) / (cap * CARGA))));

// ---------- lectura ----------
const casaDe = (p) => casa(p.id, p.lat, p.lng, p.litros, p.desde, p.hasta, p.angosta, p.precio_max), motorDe = (p) => pipa(p.id, p.capacidad, ...SALIDA, p.inicio + p.retraso, p.angosta_ok, p.precio);
const pedido = (id) => D.pedidos.find((p) => p.id === id), elPedido = (id) => pedido(id) ?? falla(404, "Ese pedido no existe en tu sesión.");
const paradasDe = (v) => v.paradas.map(pedido), enEspera = () => D.pedidos.filter((p) => p.estado === "en_espera"), viajeDe = (id) => D.viajes.find((v) => v.paradas.includes(id)), pipaDe = (v) => D.pipas.find((p) => p.id === v.pipa_id);
const terminado = (ps) => ps.length > 0 && ps.every((p) => p.estado === "descargado"), enCurso = (p) => EN_CURSO.includes(p.estado);
function totales(v, ps = paradasDe(v)) { if (v.fijo) return new Map(ps.map((p) => [p.id, p.total])); const f = [...ps].sort((a, b) => a.casa - b.casa), t = f.length ? repartir(pipaDe(v).precio, f.map((p) => p.litros), f.map((p) => p.precio_max)) : []; return new Map(f.map((p, i) => [p.id, t[i]])); }
const enlistar = (c) => (c.length === 1 ? `la casa ${c[0]}` : `las casas ${c.slice(0, -1).join(", ")} y ${c.at(-1)}`);

// ---------- viajes ----------
function guardarRuta(v, motor, ruta) { v.paradas = ruta.map((c) => c.id); for (const id of v.paradas) { const p = pedido(id); if (p.estado === "en_espera") p.estado = "asignado"; } v.km = km(metrosRuta(motor, ruta)); v.version++; }
function abrirViaje(pipa_id, motor, ruta) { const v = { id: ++D.serie, pipa_id, km: 0, version: 0, fijo: null, paradas: [] }; D.viajes.push(v); guardarRuta(v, motor, ruta); }
function formarViajes() {
  const formados = [], con = new Set(D.viajes.map((v) => v.pipa_id));
  for (const f of D.pipas.filter((p) => p.activa && !con.has(p.id))) { const m = motorDe(f), cs = enEspera().map(casaDe); if (mejorCarga(m, cs) * 100 < m.capacidad * CARGA) continue; const r = planear(cs, [m]).get(m.id); if (litrosDe(r) * 100 < m.capacidad * CARGA) continue; abrirViaje(f.id, m, r); formados.push(f.nombre); anotar("viaje_nuevo", `Con la lista de espera se formó el viaje de la ${f.nombre}: ${n(litrosDe(r))} litros para ${r.length} casas.`); } return formados;
}
function rellenarViaje(v, sin = new Set()) {
  const f = pipaDe(v), todas = paradasDe(v), ps = todas.filter((p) => !sin.has(p.id)), m = motorDe(f), fijas = ps.filter(enCurso).length; let ruta = ordenar(m, ps.map(casaDe), fijas), nuevas = [];
  if (!ruta) falla(409, "No se pudo recalcular la ruta. No se cambió nada."); if (f.activa && (sin.size || !terminado(todas))) [ruta, nuevas] = rellenar(m, ruta, enEspera().map(casaDe), fijas);
  if (ruta.map((c) => c.id).join() !== todas.map((p) => p.id).join()) guardarRuta(v, m, ruta); if (v.fijo) for (const c of nuevas) { const p = pedido(c.id); p.total = Math.min(p.precio_max, porLitros(f.precio, c.litros, v.fijo)); } return nuevas.map((c) => c.id);
}
const rellenarViajes = () => { for (const v of [...D.viajes]) rellenarViaje(v); };
const aLaEspera = (ids) => { for (const id of ids) { const p = pedido(id); p.estado = "en_espera"; p.total = null; } }, quitarViaje = (v) => { D.viajes = D.viajes.filter((x) => x !== v); };
function reacomodar(v, sin = new Set()) {
  const f = pipaDe(v), a = paradasDe(v), c = { pipa: f.nombre, orden_antes: a.map((p) => p.casa), km_antes: v.km, entraron: [], reprogramado: false }, ent = rellenarViaje(v, sin), d = paradasDe(v);
  if (!d.some(enCurso) && litrosDe(d) * 100 < f.capacidad * CARGA) { aLaEspera(d.map((p) => p.id)); quitarViaje(v); c.reprogramado = true; } else Object.assign(c, { entraron: d.filter((p) => ent.includes(p.id)).map((p) => p.casa), orden_despues: d.map((p) => p.casa), km_despues: v.km });
  c.viajes_nuevos = formarViajes(); return c;
}
function contar(c) { if (c.reprogramado) return `La ${c.pipa} se reprogramó porque no llegaba al ${CARGA}% de su carga.`; if (c.entraron.length) return `${c.entraron.length === 1 ? "Entró" : "Entraron"} ${enlistar(c.entraron)} y la ruta de la ${c.pipa} quedó en ${red(c.km_despues, 1).toFixed(1)} km.`; return `Nadie más cabía y la ${c.pipa} sigue con ${red(c.km_despues, 1).toFixed(1)} km de ruta.`; }

// ---------- empezar y pedir ----------
function ponerPedido(c, litros, espacio, lat, lng, [desde, hasta], angosta, indicaciones, propio = false) { const p = { id: ++D.serie, casa: c, alias: `Casa ${c}`, lat, lng, litros, litros_pedidos: litros, espacio, desde, hasta, angosta, indicaciones, propio, precio_max: precioMaximo(litros, angosta), total: null, estado: "en_espera", recepcion: null, estrellas: null, mensajes: [] }; D.pedidos.push(p); return p; }
function ponerPipa(nombre, capacidad, precio, angosta_ok, inicio) { const p = { id: ++D.serie, nombre, capacidad, precio, angosta_ok, inicio, activa: true, retraso: 0 }; D.pipas.push(p); return p; }
function crearDemo() {
  const t = ahora(); D = { v: 1, creada: t, vence: t + DIA, serie: 0, pedidos: [], pipas: [], viajes: [], bitacora: [], cambio: null }; const alta = (l) => l.forEach(([c, li, la, ln, an, ind]) => ponerPedido(c, li, li + 500, la, ln, HORARIOS.todo, an, ind ? ind.split(",") : []));
  alta(CASAS); const cs = enEspera().map(casaDe), pipas = PIPAS.map((p) => ponerPipa(...p)), sin = pipas.map((p) => ({ ...motorDe(p), precio: 0 })), plan = planear(cs.map((c) => ({ ...c, precio_max: 0 })), sin); for (const p of pipas) abrirViaje(p.id, motorDe(p), plan.get(p.id)); alta(CASAS_EN_ESPERA); ponerPipa(...PIPA_DE_ESPERA);
  anotar("inicio", `Empezó la demo: ${CASAS.length} casas en ${PIPAS.length} pipas y ${CASAS_EN_ESPERA.length} en lista de espera.`);
}
function validar({ litros, espacio_libre, lat, lng }) { if (litros < 500 || litros > 5000) falla(422, "Pide entre 500 y 5,000 litros."); if (espacio_libre < litros) falla(422, `En tu tinaco o cisterna solo caben ${n(espacio_libre)} litros. Pide esa cantidad o menos.`); if (!(ZONA.sur <= lat && lat <= ZONA.norte && ZONA.oeste <= lng && lng <= ZONA.este)) falla(422, "Ese punto queda fuera de la zona de la demo. Elige uno dentro del mapa."); }
const cabeOtro = () => { if (D.pedidos.filter((p) => p.propio).length >= MAX_PROPIOS) falla(429, `Llegaste a ${MAX_PROPIOS} pedidos en esta demo. Empieza otra para seguir.`); };
function acomodar(id) { rellenarViajes(); formarViajes(); const v = viajeDe(id); return v ? pipaDe(v).nombre : null; }
const recordar = (c) => { D.cambio = c; return c; };
function pedir(d) { validar(d); cabeOtro(); const c = Math.max(...D.pedidos.map((p) => p.casa)) + 1, p = ponerPedido(c, d.litros, d.espacio_libre, d.lat, d.lng, HORARIOS[d.horario], d.angosta, d.indicaciones, true); anotar("pedido", `La casa ${c} pidió ${n(d.litros)} litros.`); const en = acomodar(p.id); recordar({ tipo: "pedido", casa: c, pedido: p.id, pipa: en }); return { id: p.id, casa: c, pipa: en }; }
function cancelar(id) {
  const p = elPedido(id); if (!["en_espera", "asignado", "en_puerta"].includes(p.estado)) falla(409, "Esta casa ya no se puede cancelar porque su cobro ya empezó."); const v = viajeDe(id); p.estado = "cancelado"; let c = { tipo: "cancelacion", casa: p.casa, pedido: id, pipa: null, viajes_nuevos: [] };
  if (v) { c = { ...c, ...reacomodar(v, new Set([id])) }; anotar("cancelacion", `La casa ${p.casa} canceló. ${contar(c)}`); } else anotar("cancelacion", `La casa ${p.casa} salió de la lista de espera.`); return recordar(c);
}
function regresar(id) {
  const p = elPedido(id); if (p.estado !== "cancelado" || D.pedidos.some((x) => x.casa === p.casa && x.estado !== "cancelado")) falla(409, `La casa ${p.casa} ya tiene un pedido en curso.`); cabeOtro(); const q = ponerPedido(p.casa, p.litros_pedidos, p.espacio, p.lat, p.lng, [p.desde, p.hasta], p.angosta, p.indicaciones, p.propio);
  anotar("pedido", `La casa ${p.casa} volvió a pedir ${n(p.litros_pedidos)} litros.`); const en = acomodar(q.id); recordar({ tipo: "regreso", casa: p.casa, pedido: q.id, pipa: en }); return { id: q.id, casa: p.casa, pipa: en };
}
function cambiar(id, d) {
  validar(d); const p = elPedido(id); if (!["en_espera", "asignado"].includes(p.estado)) falla(409, "La pipa ya llegó a esta casa. El pedido ya no se puede cambiar."); const [desde, hasta] = HORARIOS[d.horario];
  Object.assign(p, { litros: d.litros, litros_pedidos: d.litros, espacio: d.espacio_libre, desde, hasta, lat: d.lat, lng: d.lng, angosta: d.angosta, indicaciones: d.indicaciones, precio_max: precioMaximo(d.litros, d.angosta) }); let v = viajeDe(id), c = { tipo: "cambio", casa: p.casa, pedido: id, pipa: null, viajes_nuevos: [] };
  if (v) { const f = pipaDe(v), ps = paradasDe(v), m = motorDe(f), cs = ps.map(casaDe), km_antes = v.km, fijas = ps.filter(enCurso).length, r = litrosDe(cs) <= m.capacidad ? ordenar(m, cs, fijas) : null; if (r?.length && cs.slice(fijas).every((x) => leSirve(m, x))) { guardarRuta(v, m, r); if (v.fijo) p.total = Math.min(p.precio_max, porLitros(f.precio, d.litros, v.fijo)); c = { ...c, ...reacomodar(v), km_antes }; } else { aLaEspera([id]); c = { ...c, ...reacomodar(v, new Set([id])) }; rellenarViajes(); } } else acomodar(id);
  v = viajeDe(id); c.quedo_en = v ? pipaDe(v).nombre : null; anotar("cambio", `La casa ${p.casa} cambió su pedido a ${n(d.litros)} litros. ` + (v ? `Va en la ${c.quedo_en}.` : "Quedó en la lista de espera.")); return recordar(c);
}

// ---------- en la puerta ----------
function llegada(id) {
  const p = elPedido(id), v = viajeDe(id); if (p.estado !== "asignado" || !v) falla(409, "Esta casa no está lista para recibir la pipa."); const ps = paradasDe(v), s = ps.find((x) => x.estado !== "descargado"); if (s.id !== id) falla(409, `Primero hay que terminar en la casa ${s.casa}.`);
  if (!v.fijo) { for (const [i, t] of totales(v, ps)) pedido(i).total = t; v.fijo = litrosDe(ps); } p.estado = "en_puerta"; anotar("llegada", `La ${pipaDe(v).nombre} llegó a la casa ${p.casa}.`);
}
function cobrar(id) { const p = elPedido(id); if (p.estado !== "en_puerta") falla(409, "Este pedido no está listo para cobrarse."); falla(503, SIN_COBRO); }
const yaDescargado = (p, t) => p.estado === "descargado" || falla(409, t);
function recibirAgua(id, pr) { const p = elPedido(id); yaDescargado(p, "Podrás confirmar cuando el pipero termine la descarga."); p.recepcion = pr ?? "completo"; anotar(pr ? "problema" : "recibido", pr ? `La casa ${p.casa} reportó un problema: ${PROBLEMAS[pr]}.` : `La casa ${p.casa} confirmó que recibió sus ${n(p.litros)} litros.`); }
function calificar(id, e) { const p = elPedido(id); yaDescargado(p, "Podrás calificar cuando el pipero termine la descarga."); p.estrellas = e; anotar("estrellas", `La casa ${p.casa} calificó a la ${pipaDe(viajeDe(id)).nombre} con ${e} ${e === 1 ? "estrella" : "estrellas"}.`); }
function mensaje(id, { de, codigo }) { if (!Object.hasOwn(MENSAJES[de], codigo)) falla(422, "Ese mensaje no existe."); const p = elPedido(id); if (["cancelado", "en_espera"].includes(p.estado)) falla(409, "Esta casa todavía no tiene pipa."); if (p.mensajes.length >= 20) falla(429, "Ya hay muchos mensajes en este pedido."); p.mensajes.push({ id: ++D.serie, de, codigo, cuando: ahora() }); }

// ---------- pipero ----------
const elViaje = (id) => D.viajes.find((v) => v.id === id) ?? falla(404, "Ese viaje ya no existe en tu sesión.");
function retrasar(id, minutos) {
  const v = elViaje(id), ps = paradasDe(v); if (terminado(ps)) falla(409, "Ese viaje ya terminó."); const f = pipaDe(v); f.retraso = minutos; const m = motorDe(f), cs = ps.map(casaDe), fijas = ps.filter(enCurso).length, fuera = [];
  while (ordenar(m, cs, fijas) === null) { const h = llegadas(m, cs); let peor = fijas; for (let i = fijas; i < cs.length; i++) if (h[i] - cs[i].hasta >= h[peor] - cs[peor].hasta) peor = i; fuera.push(cs.splice(peor, 1)[0].id); } aLaEspera(fuera);
  const c = { tipo: "retraso", minutos, salieron: ps.filter((p) => fuera.includes(p.id)).map((p) => p.casa), ...reacomodar(v, new Set(fuera)) }; anotar("retraso", (minutos ? `La ${f.nombre} avisó que va ${minutos} minutos tarde.` : `La ${f.nombre} avisó que ya va a tiempo.`) + (c.salieron.length ? ` Ya no alcanza el horario de ${enlistar(c.salieron)}.` : "")); return recordar(c);
}
function suspender(id) {
  const v = elViaje(id), f = pipaDe(v), ps = paradasDe(v), ab = ps.find((p) => enCurso(p) && p.estado !== "descargado"); if (ab) falla(409, `Primero termina en la casa ${ab.casa}.`); const faltan = ps.filter((p) => p.estado === "asignado"); if (!faltan.length) falla(409, "Ese viaje ya terminó.");
  f.activa = false; aLaEspera(faltan.map((p) => p.id)); const hechas = ps.filter((p) => p.estado === "descargado").map(casaDe); if (hechas.length) guardarRuta(v, motorDe(f), hechas); else quitarViaje(v); rellenarViajes(); const nuevos = formarViajes(), esperan = enEspera().filter((p) => faltan.includes(p)).map((p) => p.casa), movidas = faltan.map((p) => p.casa).filter((c) => !esperan.includes(c));
  anotar("suspension", `La ${f.nombre} no puede seguir.` + (movidas.length ? ` Pasaron a otra pipa ${enlistar(movidas)}.` : "") + (esperan.length ? ` En lista de espera: ${enlistar(esperan)}.` : "")); return recordar({ tipo: "suspension", pipa: f.nombre, pipa_id: f.id, movidas, esperan, viajes_nuevos: nuevos });
}
function activar(id) { const p = D.pipas.find((x) => x.id === id) ?? falla(404, "Esa pipa no existe en tu sesión."); if (p.activa) falla(409, `La ${p.nombre} ya está disponible.`); p.activa = true; p.retraso = 0; anotar("pipa", `La ${p.nombre} volvió a estar disponible.`); rellenarViajes(); return recordar({ tipo: "pipa", pipa: p.nombre, nueva: false, viajes_nuevos: formarViajes() }); }
function ofrecer(d) { if (D.pipas.length >= MAX_PIPAS) falla(429, `En la demo caben hasta ${MAX_PIPAS} pipas.`); const nombre = `Pipa ${String.fromCharCode(65 + D.pipas.length)}`; ponerPipa(nombre, d.capacidad, d.precio * 100, d.angosta_ok, d.inicio); anotar("pipa", `Se ofreció la ${nombre}: ${n(d.capacidad)} litros por $${n(d.precio)}.`); return recordar({ tipo: "pipa", pipa: nombre, nueva: true, viajes_nuevos: formarViajes() }); }

// ---------- lo que ven las pantallas ----------
function porQueEspera(c, vs) {
  if (!vs.length) return "Todavía no hay ninguna pipa con viaje."; const lugar = vs.filter((v) => v.motor.capacidad - litrosDe(v.ruta) >= c.litros); if (!lugar.length) return `Ninguna pipa con viaje tiene ${n(c.litros)} litros libres.`; const entra = lugar.filter((v) => v.motor.angosta_ok || !c.angosta); if (!entra.length) return `Hay lugar en la ${lugar[0].nombre}, pero no entra a calles angostas.`;
  const paga = entra.filter((v) => leSirve(v.motor, c)); if (!paga.length) return `Hay lugar en la ${entra[0].nombre}, pero cobraría más que su precio máximo.`; if (!paga.some((v) => insertar(v.motor, v.ruta, c, v.fijas))) return `Hay lugar en la ${paga[0].nombre}, pero no pasa en su horario.`; return "Se está buscando lugar.";
}
const ver = (p, total = null, extra = {}) => ({ id: p.id, casa: p.casa, alias: p.alias, propio: p.propio, lat: p.lat, lng: p.lng, litros: p.litros, litros_pedidos: p.litros_pedidos, espacio_libre: p.espacio, desde: p.desde, hasta: p.hasta, angosta: p.angosta, indicaciones: p.indicaciones, estado: p.estado, total, precio_max: p.precio_max, cobro: null, cobro_celular: null, cobro_enlace: null, pago: null, duplicados: 0, recepcion: p.recepcion, estrellas: p.estrellas, mensajes: p.mensajes.map((m) => ({ id: m.id, de: m.de, texto: MENSAJES[m.de][m.codigo], cuando: m.cuando })), ...extra });
function estado() {
  sesion(); const motores = [], viajes = [...D.viajes].sort((a, b) => a.pipa_id - b.pipa_id).map((v) => {
    const f = pipaDe(v), ps = paradasDe(v), tot = totales(v, ps), m = motorDe(f), ruta = ps.map(casaDe), l = litrosDe(ruta), h = llegadas(m, ruta), base = v.fijo || l, pagadas = ps.filter((p) => ["pagado", "descargado"].includes(p.estado)), notas = ps.map((p) => p.estrellas).filter(Boolean), vuelta = ruta.length ? Math.floor(metros(ruta.at(-1), m) / M_MIN) : 0; motores.push({ nombre: f.nombre, motor: m, ruta, fijas: ps.filter(enCurso).length });
    return { id: v.id, pipa: f.nombre, pipa_id: f.id, activa: f.activa, capacidad: f.capacidad, precio: f.precio, angosta_ok: f.angosta_ok, salida: SALIDA, inicio: m.inicio, regreso: ruta.length ? h.at(-1) + DESCARGA + vuelta : m.inicio, retraso: f.retraso, litros: l, libres: f.capacidad - l, km: v.km, version: v.version, precio_fijo: !!v.fijo, precio_litro: base ? f.precio / 100 / base : null, precio_litro_max: f.precio / f.capacidad / CARGA, km_separados: km(suma(ruta, (c) => 2 * metros(m, c))), calificacion: notas.length ? { promedio: red(suma(notas, (x) => x) / notas.length, 1), cuantas: notas.length } : null, terminado: terminado(ps), entregados: suma(ps.filter((p) => p.estado === "descargado"), (p) => p.litros), cobrado: suma(pagadas, (p) => tot.get(p.id)), por_cobrar: suma(ps.filter((p) => !pagadas.includes(p)), (p) => tot.get(p.id)), paradas: ps.map((p, i) => ver(p, tot.get(p.id), { hora: h[i] })) };
  }), filas = enEspera(), con = new Set(viajes.map((v) => v.pipa_id)), t = reloj();
  return { vence: D.vence, ahora: Math.floor(t / 1000), ahora_ms: t, viajes, espera: filas.map((p) => ver(p, null, { motivo: porQueEspera(casaDe(p), motores) })), pipas_libres: D.pipas.filter((p) => !con.has(p.id)).map((p) => ({ id: p.id, nombre: p.nombre, capacidad: p.capacidad, precio: p.precio, angosta_ok: p.angosta_ok, inicio: p.inicio, activa: p.activa, minimo: Math.floor((p.capacidad * CARGA) / 100), precio_litro_max: p.precio / p.capacidad / CARGA, juntos: mejorCarga(motorDe(p), filas.map(casaDe)) })), en_espera_litros: litrosDe(filas), ultimo_cambio: D.cambio, bitacora: D.bitacora.slice(-40).reverse(), hechos: [...new Set(D.bitacora.map((b) => b.tipo))].sort(), pantallas: 1, enlace: null };
}

// ---------- archivos ----------
const NOMBRES = { asignado: "Asignado", en_puerta: "En la puerta", cobrando: "Cobrando", qr_vencido: "QR vencido", en_revision: "En revisión", pagado: "Pagado", descargado: "Descargado" }, hora = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const enCDMX = (s) => new Date(s * 1000 - 21_600_000), fecha = (s) => enCDMX(s).toISOString().slice(0, 19) + "-06:00";
const corte = () => "﻿" + [["Pipa", "Parada", "Casa", "Litros", "Estado", "Hora estimada", "Total del ejemplo", "Cobro real", "Folio", "Hora del pago", "Estrellas"], ...estado().viajes.flatMap((v) => v.paradas.map((p, i) => [v.pipa, i + 1, p.casa, p.litros, NOMBRES[p.estado], hora(p.hora), (p.total / 100).toFixed(2), "", "", "", p.estrellas ?? ""]))].map((f) => f.join(",") + "\r\n").join("");
function calendario(id) {
  const e = estado(), v = e.viajes.find((x) => x.paradas.some((p) => p.id === id)), p = v?.paradas.find((x) => x.id === id) ?? falla(404, "Esta casa todavía no tiene hora de llegada."), hoy = enCDMX(e.ahora); hoy.setUTCHours(0, 0, 0, 0); let t = hoy.getTime() / 1000 + 21_600 + p.hora * 60; if (t <= e.ahora) t += DIA; const utc = (s) => new Date(s * 1000).toISOString().replace(/[-:]|\.\d+/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PipaJunta//Demo//ES", "BEGIN:VEVENT", `UID:${D.creada}-${id}@pipajunta`, `DTSTAMP:${utc(e.ahora)}`, `DTSTART:${utc(t)}`, `DTEND:${utc(t + 1200)}`, `SUMMARY:Llega la ${v.pipa} (demo)`, `DESCRIPTION:${n(p.litros).replace(",", "\\,")} litros para la casa ${p.casa}. Datos ficticios de la demo de PipaJunta.`, "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:La pipa llega en 30 minutos", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}
function misDatos() {
  sesion(); const de = (v) => pipaDe(v).nombre; return { que_es: "Todo lo que PipaJunta guarda de esta demo. Las casas, las pipas y los precios son ficticios.", empezo: fecha(D.creada), se_borra: fecha(D.vence), pedidos: D.pedidos.map((p) => ({ casa: p.casa, litros_pedidos: p.litros_pedidos, litros: p.litros, espacio_libre_l: p.espacio, lat: p.lat, lng: p.lng, desde: p.desde, hasta: p.hasta, calle_angosta: p.angosta, indicaciones: p.indicaciones.join(","), estado: p.estado, recepcion: p.recepcion, estrellas: p.estrellas })), pipas: D.pipas.map((p) => ({ nombre: p.nombre, capacidad_l: p.capacidad, precio_centavos: p.precio, calle_angosta_ok: p.angosta_ok, inicio: p.inicio, retraso_min: p.retraso, activa: p.activa })), paradas: D.viajes.flatMap((v) => paradasDe(v).map((p, i) => ({ pipa: de(v), orden: i + 1, casa: p.casa }))), cobros: [], pagos: [], mensajes: D.pedidos.flatMap((p) => p.mensajes.map((m) => ({ casa: p.casa, de: m.de, codigo: m.codigo, cuando: fecha(m.cuando) }))), movimientos: D.bitacora.map((b) => ({ cuando: fecha(b.cuando), texto: b.texto })) };
}

// ---------- lo que entra ----------
const ent = (a, b, paso = 1) => (x) => Number.isInteger(x) && x >= a && x <= b && x % paso === 0, num = (a, b) => (x) => typeof x === "number" && x >= a && x <= b, uno = (...l) => (x) => l.includes(x), bol = (x) => typeof x === "boolean";
function leer(c, forma, opcional = {}) {
  if (c === null || typeof c !== "object" || Array.isArray(c)) invalido(); if (Object.keys(c).some((k) => !(k in forma))) falla(422, "Mandaste un dato que no se acepta. El monto y el estado los decide el servidor.");
  const r = {}; for (const [k, ok] of Object.entries(forma)) { if (!(k in c)) { if (!(k in opcional)) invalido(); r[k] = opcional[k]; } else { if (!ok(c[k])) invalido(); r[k] = c[k]; } } return r;
}
function datosPedido(c) { const d = leer(c, { litros: ent(1, 1e5), espacio_libre: ent(1, 1e5), horario: uno("manana", "tarde", "todo"), lat: num(-90, 90), lng: num(-180, 180), angosta: bol, indicaciones: (x) => Array.isArray(x) && x.every((i) => Object.hasOwn(INDICACIONES, i)) }, { angosta: false, indicaciones: [] }); d.indicaciones = Object.keys(INDICACIONES).filter((i) => d.indicaciones.includes(i)); return d; }
function colonia(c) {
  const d = leer(c, { casas: ent(0, 20), semilla: ent(0, 999_999), grandes: ent(0, 3), chicas: ent(0, 3), angostas: bol, horarios: bol, propias: (x) => Array.isArray(x) && x.length <= 20 }, { propias: [] }); d.propias = d.propias.map((p) => leer(p, { lat: num(ZONA.sur, ZONA.norte), lng: num(ZONA.oeste, ZONA.este), litros: ent(500, 5000) }));
  if (!(d.grandes + d.chicas)) falla(422, "Pon al menos una pipa."); const t = d.casas + d.propias.length; if (t < 1 || t > 20) falla(422, "Pon entre 1 y 20 casas."); return laboratorio(d, ZONA, SALIDA);
}
const texto = (t, tipo, archivo) => ({ texto: t, tipo, archivo });
const RUTAS = [
  ["GET", "/api/info", () => ({ cobro_listo: false, enlace_listo: false, cobro_real_centavos: 1, video_url: null, precio_max_litro: 23.75, zona: ZONA, salida: SALIDA, horarios: HORARIOS, indicaciones: INDICACIONES, mensajes: MENSAJES, problemas: PROBLEMAS })],
  ["GET", "/api/estado", () => ({ llave: false, secreto: false, ultimo_aviso: null, pagos: 0, mediana_ms: null, avisos_medidos: 0, firmas_invalidas: 0, ultima_invalida: null, error_api: null, error_api_en: null, cobro_listo: false, webhook: "/webhooks/pey", ahora: ahora() })],
  ["GET", "/api/verificar", () => ({ autentico: false })], ["POST", "/webhooks/pey", () => { throw Object.assign(new Problema(503, SIN_COBRO), { datos: { resultado: "sin_configurar" } }); }],
  ["POST", "/api/laboratorio", (_, c) => colonia(c)], ["POST", "/api/demo", () => { crearDemo(); return estado(); }, 201], ["DELETE", "/api/demo", () => { sesion(); D = null; }],
  ["GET", "/api/viajes", () => estado()], ["GET", "/api/mis-datos", () => texto(JSON.stringify(misDatos(), null, 2), "application/json", "mis-datos-pipajunta.json")], ["GET", "/api/corte.csv", () => texto(corte(), "text/csv", "corte-pipajunta.csv")],
  ["POST", "/api/pedidos", (_, c) => pedir(datosPedido(c)), 201], ["PUT", "/api/pedidos/:", (i, c) => cambiar(i, datosPedido(c))], ["POST", "/api/pedidos/:/cancelar", cancelar], ["POST", "/api/pedidos/:/regresar", regresar, 201],
  ["POST", "/api/pedidos/:/llegada", llegada], ["POST", "/api/pedidos/:/cobro", (i, c) => { leer(c, { litros: ent(1, 1e5) }); cobrar(i); }], ["POST", "/api/pedidos/:/cobro-celular", (i, c) => { leer(c, { telefono: (x) => /^[0-9]{10}$/.test(x) }); elPedido(i); falla(409, "Primero el pipero tiene que confirmar los litros."); }], ["POST", "/api/pedidos/:/cobro-enlace", (i) => { elPedido(i); falla(409, "Primero el pipero tiene que confirmar los litros."); }],
  ["POST", "/api/pedidos/:/revisar", (i) => { elPedido(i); falla(409, "Este pedido no tiene ningún cobro por revisar."); }], ["POST", "/api/pedidos/:/descarga", (i) => { elPedido(i); falla(409, "Todavía no se puede descargar: falta la confirmación del pago."); }],
  ["POST", "/api/pedidos/:/recepcion", (i, c) => recibirAgua(i, leer(c, { problema: uno(null, ...Object.keys(PROBLEMAS)) }, { problema: null }).problema)], ["POST", "/api/pedidos/:/calificacion", (i, c) => calificar(i, leer(c, { estrellas: ent(1, 5) }).estrellas)], ["POST", "/api/pedidos/:/mensaje", (i, c) => mensaje(i, leer(c, { de: uno("pipero", "vecino"), codigo: (x) => typeof x === "string" && x.length <= 20 }))],
  ["GET", "/api/pedidos/:/calendario.ics", (i) => texto(calendario(i), "text/calendar", `pipa-casa-${pedido(i).casa}.ics`)], ["POST", "/api/viajes/:/retraso", (i, c) => retrasar(i, leer(c, { minutos: ent(0, 180, 5) }).minutos)], ["POST", "/api/viajes/:/suspender", suspender],
  ["POST", "/api/pipas", (_, c) => ofrecer(leer(c, { capacidad: ent(3000, 20_000, 500), precio: ent(300, 8000), angosta_ok: bol, inicio: ent(360, 1020, 30) })), 201], ["POST", "/api/pipas/:/activar", activar],
].map(([m, r, f, c]) => [m, new RegExp(`^${r.replaceAll(".", "\\.").replace(":", "(\\d+)")}$`), f, c, r]);
const LIBRES = ["/api/info", "/api/estado", "/api/verificar", "/webhooks/pey", "/api/laboratorio", "/api/demo"];

/** Atiende una petición. Todo o nada: si algo falla, los datos quedan como estaban. */
export function atender(metodo, ruta, cuerpo) {
  const camino = ruta.split("?")[0]; cargar(); const antes = D && JSON.stringify(D);
  try {
    const iguales = RUTAS.filter((r) => r[1].test(camino)), r = iguales.find((x) => x[0] === metodo); if (!r) falla(iguales.length ? 405 : 404, iguales.length ? "No se pudo hacer." : "Eso no existe.");
    if (!LIBRES.includes(r[4])) sesion(); const id = Number(r[1].exec(camino)[1]), datos = r[2](id, cuerpo), despues = D && JSON.stringify(D); if (despues !== antes) { almacen.poner(despues); avisados(); }
    return datos?.texto !== undefined ? { codigo: 200, ...datos } : datos === undefined ? { codigo: 204 } : { codigo: r[3] ?? 200, datos };
  } catch (e) { D = antes ? JSON.parse(antes) : null; if (!(e instanceof Problema)) { console.error(e); return { codigo: 500, datos: { error: "Algo falló. Intenta otra vez." } }; } return { codigo: e.codigo, datos: e.datos ?? { error: e.message } }; }
}
