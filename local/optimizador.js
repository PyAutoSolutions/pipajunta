// app/optimizador.py y app/laboratorio.py, en JavaScript, para la versión que corre completa en el navegador.
// Solo lleva el método propio: OR-Tools no existe para el navegador.
const FACTOR = 1.35, M_MIN = 333, DESCARGA = 15, ESPERA = 45, CARGA = 80, rad = (x) => (x * Math.PI) / 180, suma = (l, f) => l.reduce((a, x) => a + f(x), 0), piso = Math.floor;
export { CARGA, DESCARGA, M_MIN };
// El redondeo de Python: los empates van al par.
export const red = (x, n = 0) => { if (n) { const y = x * 10 ** n; return Number.isInteger(x * 4096) && Math.abs(y % 1) === 0.5 ? red(y) / 10 ** n : Number(x.toFixed(n)); } const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 ? r - 1 : r; };
export const casa = (id, lat, lng, litros, desde = 480, hasta = 1080, angosta = false, precio_max = 0) => ({ id, lat, lng, litros, desde, hasta, angosta, precio_max });
export const pipa = (id, capacidad, lat, lng, inicio = 480, angosta_ok = true, precio = 0) => ({ id, capacidad, lat, lng, inicio, angosta_ok, precio });
const ya = new Map();
export function metros(a, b) {
  const k = `${a.lat},${a.lng},${b.lat},${b.lng}`; let m = ya.get(k); if (m !== undefined) return m;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  m = red(2 * 6_371_000 * Math.asin(Math.sqrt(h)) * FACTOR); if (ya.size > 20_000) ya.clear(); ya.set(k, m); return m;
}
export function metrosRuta(p, r) { if (!r.length) return 0; let t = metros(p, r[0]); for (let i = 1; i < r.length; i++) t += metros(r[i - 1], r[i]); return t + metros(r.at(-1), p); }
export const litrosDe = (r) => suma(r, (c) => c.litros);
export const leSirve = (p, c) => !(c.angosta && !p.angosta_ok) && (!(p.precio && c.precio_max) || c.precio_max * p.capacidad * CARGA >= p.precio * c.litros * 100);
export function mejorCarga(p, casas) { const s = new Set([0]); for (const c of casas) if (leSirve(p, c)) for (const x of [...s]) if (x + c.litros <= p.capacidad) s.add(x + c.litros); return Math.max(...s); }
export function llegadas(p, ruta) { let r = p.inicio, a = p; return ruta.map((c) => { r = Math.max(r + piso(metros(a, c) / M_MIN), c.desde); const h = r; r += DESCARGA; a = c; return h; }); }
export function cumple(p, ruta, fijas = 0) { let r = p.inicio, a = p; for (let i = 0; i < ruta.length; i++) { const c = ruta[i], l = r + piso(metros(a, c) / M_MIN); if (i >= fijas && !(c.desde - ESPERA <= l && l <= c.hasta)) return false; r = Math.max(l, c.desde) + DESCARGA; a = c; } return true; }
const valida = (p, r, f = 0) => litrosDe(r) <= p.capacidad && r.slice(f).every((c) => leSirve(p, c)) && cumple(p, r, f);
export function insertar(p, ruta, c, fijas = 0) {
  if (litrosDe(ruta) + c.litros > p.capacidad || !leSirve(p, c)) return null; let mejor = null;
  for (let i = fijas; i <= ruta.length; i++) { const n = [...ruta.slice(0, i), c, ...ruta.slice(i)], m = metrosRuta(p, n); if ((!mejor || m < mejor[0]) && cumple(p, n, fijas)) mejor = [m, n]; } return mejor;
}
function armar(p, casas, fijas = []) { let r = [...fijas]; if (litrosDe(r) + litrosDe(casas) > p.capacidad) return null; for (const c of casas) { const o = insertar(p, r, c, fijas.length); if (!o) return null; r = o[1]; } return dosOpt(p, r, fijas.length); }
function dosOpt(p, ruta, fijas = 0) {
  let mejor = metrosRuta(p, ruta), hubo = true; while (hubo) { hubo = false; for (let i = fijas; i < ruta.length - 1; i++) for (let j = i + 1; j < ruta.length; j++) { const n = [...ruta.slice(0, i), ...ruta.slice(i, j + 1).reverse(), ...ruta.slice(j + 1)], m = metrosRuta(p, n); if (m < mejor && cumple(p, n, fijas)) { ruta = n; mejor = m; hubo = true; } } } return ruta;
}
function exacto(p, fijas, sueltas, tope) {
  let mejor = tope, gana = null; const seguir = (ruta, faltan, rec, reloj) => { const a = ruta.at(-1) ?? p; if (!faltan.length) { const t = rec + metros(a, p); if (t < mejor) { mejor = t; gana = ruta; } return; } for (const c of faltan) { const t = metros(a, c), l = reloj + piso(t / M_MIN); if (rec + t < mejor && c.desde - ESPERA <= l && l <= c.hasta) seguir([...ruta, c], faltan.filter((x) => x.id !== c.id), rec + t, Math.max(l, c.desde) + DESCARGA); } };
  let reloj = p.inicio, a = p, rec = 0; for (const c of fijas) { const t = metros(a, c); reloj = Math.max(reloj + piso(t / M_MIN), c.desde) + DESCARGA; rec += t; a = c; } seguir([...fijas], sueltas, rec, reloj); return gana;
}
export function ordenar(p, ruta, fijas = 0) {
  const ok = cumple(p, ruta, fijas), sueltas = ruta.slice(fijas); if (sueltas.length < 2) return ok ? ruta : null; if (ok) ruta = dosOpt(p, ruta, fijas);
  if (sueltas.length > 8) return ok ? ruta : armar(p, sueltas, ruta.slice(0, fijas)); return exacto(p, ruta.slice(0, fijas), [...sueltas].sort((a, b) => a.id - b.id), ok ? metrosRuta(p, ruta) : Infinity) ?? (ok ? ruta : null);
}
const antes = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
function propio(casas, pipas) {
  const r = new Map(pipas.map((p) => [p.id, []])); for (const c of [...casas].sort((a, b) => b.litros - a.litros || a.id - b.id)) { let m = null; for (const p of pipas) { const o = insertar(p, r.get(p.id), c); if (o) { const q = [o[0] - metrosRuta(p, r.get(p.id)), p.id]; if (!m || antes(q, m[0])) m = [q, o[1]]; } } if (m) r.set(m[0][1], m[1]); } return r;
}
const grupitos = (g) => { const l = [[], ...g.map((x) => [x])]; for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) l.push([g[i], g[j]]); return l; };
function intercambiar(plan, casas, pipas, rondas = 40) {
  const g = pipas.map((p) => [...plan.get(p.id)]), usadas = new Set(g.flat().map((c) => c.id)); g.push(casas.filter((c) => !usadas.has(c.id)));
  for (let k = 0; k < rondas; k++) {
    let mejor = null; for (let a = 0; a < pipas.length; a++) for (let b = a + 1; b < g.length; b++) {
      const p = pipas[a], o = pipas[b], base = metrosRuta(p, g[a]) + (o ? metrosRuta(o, g[b]) : 0), ca = litrosDe(g[a]), cb = litrosDe(g[b]), eb = grupitos(g[b]);
      for (const salen of grupitos(g[a])) for (const entran of eb) {
        if (!salen.length && !entran.length) continue; const dif = litrosDe(entran) - litrosDe(salen); if (ca + dif > p.capacidad || (o && cb - dif > o.capacidad)) continue; const gana = o ? 0 : dif; if (gana < 0 || (mejor && -gana > mejor[0])) continue;
        const na = armar(p, [...g[a].filter((c) => !salen.includes(c)), ...entran]); if (!na) continue; let nb = [...g[b].filter((c) => !entran.includes(c)), ...salen]; if (o && !(nb = armar(o, nb))) continue;
        const extra = metrosRuta(p, na) + (o ? metrosRuta(o, nb) : 0) - base; if (antes([-gana, extra], mejor ? [mejor[0], mejor[1]] : [0, 0])) mejor = [-gana || 0, extra, a, b, na, nb];
      }
    } if (!mejor) break; g[mejor[2]] = mejor[4]; g[mejor[3]] = mejor[5];
  } return new Map(pipas.map((p, i) => [p.id, g[i]]));
}
const ahora = () => globalThis.performance?.now() ?? Date.now();
const reparar = (p, ruta) => { if (valida(p, ruta)) return ruta; let b = []; for (const c of ruta) { const o = insertar(p, b, c); if (o) b = o[1]; } return b; };
export function planearConDetalle(casas, pipas) {
  const t0 = ahora(); casas = [...casas].sort((a, b) => a.id - b.id); if (!casas.length || !pipas.length) return { plan: new Map(pipas.map((p) => [p.id, []])), metodo: "propio", ms: 0, propuestas: [] };
  let plan = propio(casas, pipas); plan = new Map(pipas.map((p) => [p.id, reparar(p, plan.get(p.id))])); plan = intercambiar(plan, casas, pipas); plan = new Map(pipas.map((p) => [p.id, ordenar(p, plan.get(p.id))]));
  const ms = red(ahora() - t0, 1); return { plan, metodo: "propio", ms, propuestas: [{ metodo: "propio", litros: suma(pipas, (p) => litrosDe(plan.get(p.id))), metros: suma(pipas, (p) => metrosRuta(p, plan.get(p.id))), ms }] };
}
export const planear = (c, p) => planearConDetalle(c, p).plan;
export function rellenar(p, ruta, espera, fijas = 0) {
  const entraron = []; espera = [...espera]; for (;;) { let m = null; for (const c of espera) { const o = insertar(p, ruta, c, fijas); if (o) { const k = [-c.litros, o[0], c.id]; if (!m || antes(k, m[0])) m = [k, c, o[1]]; } } if (!m) return [ordenar(p, ruta, fijas) ?? ruta, entraron]; ruta = m[2]; entraron.push(m[1]); espera.splice(espera.indexOf(m[1]), 1); }
}

// ---------- laboratorio ----------
// El mismo generador de números al azar que usa Python, para que la misma semilla dé la misma colonia.
function azar(semilla) {
  const N = 624, mt = new Uint32Array(N), mul = Math.imul; let i = N, gs = null; mt[0] = 19650218; for (let k = 1; k < N; k++) mt[k] = mul(1812433253, mt[k - 1] ^ (mt[k - 1] >>> 30)) + k; const llave = [semilla >>> 0]; let a = 1, b = 0;
  for (let k = N; k; k--) { mt[a] = (mt[a] ^ mul(mt[a - 1] ^ (mt[a - 1] >>> 30), 1664525)) + llave[b] + b; if (++a >= N) { mt[0] = mt[N - 1]; a = 1; } if (++b >= llave.length) b = 0; } for (let k = N - 1; k; k--) { mt[a] = (mt[a] ^ mul(mt[a - 1] ^ (mt[a - 1] >>> 30), 1566083941)) - a; if (++a >= N) { mt[0] = mt[N - 1]; a = 1; } } mt[0] = 0x80000000;
  const u32 = () => { if (i >= N) { for (let k = 0; k < N; k++) { const y = (mt[k] & 0x80000000) | (mt[(k + 1) % N] & 0x7fffffff); mt[k] = mt[(k + 397) % N] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0); } i = 0; } let y = mt[i++]; y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; return (y ^ (y >>> 18)) >>> 0; };
  const uno = () => ((u32() >>> 5) * 67108864 + (u32() >>> 6)) / 9007199254740992, hasta = (n) => { const bits = 32 - Math.clz32(n); let r; do r = u32() >>> (32 - bits); while (r >= n); return r; };
  return { uno, hasta, entre: (x, y) => x + (y - x) * uno(), de: (l) => l[hasta(l.length)], normal() { let z = gs; gs = null; if (z === null) { const t = uno() * 2 * Math.PI, g = Math.sqrt(-2 * Math.log(1 - uno())); z = Math.cos(t) * g; gs = Math.sin(t) * g; } return z; } };
}
const GRANDE = [10_000, 180_000, false], CHICA = [5_000, 95_000, true], SALIDAS = [480, 720, 540];
export function laboratorio({ casas, semilla, grandes, chicas, angostas, horarios, propias = [] }, Z, SALIDA) {
  const r = azar(semilla), alto = Z.norte - Z.sur, ancho = Z.este - Z.oeste, focos = [0, 1, 2].map(() => [Z.sur + alto * r.entre(0.2, 0.8), Z.oeste + ancho * r.entre(0.15, 0.85)]), lista = [];
  for (let i = 1; i <= casas; i++) { const f = focos[r.hasta(3)], a = r.normal(), b = r.normal(), litros = r.de([500, 1000, 1000, 1500, 1500, 2000, 2000, 2500, 3000]), h = r.uno(), calle = r.uno(), lat = Math.min(Math.max(f[0] + a * alto * 0.1, Z.sur + 0.001), Z.norte - 0.001), lng = Math.min(Math.max(f[1] + b * ancho * 0.09, Z.oeste + 0.001), Z.este - 0.001), q = !horarios || h > 0.5 ? [480, 1080] : h < 0.25 ? [480, 720] : [720, 1080]; lista.push(casa(i, red(lat, 5), red(lng, 5), litros, ...q, angostas && calle < 0.25)); }
  propias.forEach((p, i) => lista.push(casa(casas + i + 1, p.lat, p.lng, p.litros))); const tipos = [...Array(grandes).fill(GRANDE), ...Array(chicas).fill(CHICA)], pipas = tipos.map(([c, , ok], i) => pipa(i, c, ...SALIDA, SALIDAS[i % 3], ok)), d = planearConDetalle(lista, pipas); let sep = 0, jun = 0, com = 0;
  const rutas = pipas.map((p, i) => { const ruta = d.plan.get(p.id), litros = litrosDe(ruta), sale = litros * 100 >= p.capacidad * CARGA; if (sale) { sep += suma(ruta, (c) => 2 * metros(p, c)); jun += metrosRuta(p, ruta); com += metrosRuta(p, [...ruta].sort((a, b) => a.id - b.id)); } return { pipa: `Pipa ${String.fromCharCode(65 + p.id)}`, capacidad: p.capacidad, litros, sale, orden: ruta.map((c) => c.id), horas: llegadas(p, ruta), km: red(metrosRuta(p, ruta) / 1000, 2), precio_litro: litros ? tipos[i][1] / 100 / litros : null }; });
  const con = new Set(rutas.filter((x) => x.sale).flatMap((x) => x.orden)); return { casas: lista.map((c) => ({ n: c.id, lat: c.lat, lng: c.lng, litros: c.litros, desde: c.desde, hasta: c.hasta, angosta: c.angosta })), rutas, fuera: lista.filter((c) => !con.has(c.id)).map((c) => c.id), km_separados: red(sep / 1000, 1), km_juntos: red(jun / 1000, 1), km_como_piden: red(com / 1000, 1), litros_pedidos: litrosDe(lista), litros_entregados: litrosDe(lista.filter((c) => con.has(c.id))), metodo: d.metodo, ms: d.ms, salida: SALIDA, propuestas: d.propuestas.map((x) => ({ metodo: x.metodo, litros: x.litros, km: red(x.metros / 1000, 1), ms: x.ms })) };
}
