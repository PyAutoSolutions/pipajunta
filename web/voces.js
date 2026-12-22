// Las voces: cada persona tiene la suya, grabada. Aquí se busca la frase, se toca y se sabe qué tanto abrir la boca.
import { guardado } from "./util.js";
import { ahora, contexto, habla as bajarLoDemas, mover, pedazo, salida, suenaYa } from "./sonido.js";

const AQUI = new URL("./voces/", import.meta.url).href;
let quiere = guardado.leer("voces", true) !== false, indice;
export const conVoces = () => quiere;
export function ponerVoces(si) { quiere = si; guardado.poner("voces", si); if (!si) callarTodas(); }
// Cada grupo trae sus textos en el mismo orden que sus grabaciones.
const lista = () => (indice ??= fetch(`${AQUI}indice.json`).then((r) => r.json()).catch((e) => { indice = null; throw e; }));
// Baja de antemano el paquete de un grupo, para que la primera frase no tarde.
export const precargar = (voz, g = "calle") => lista().then((l) => l[voz]?.[g] && pedazo(`${AQUI}${voz}-${g}.mp3`, 0, l[voz][g].largos[0]).catch(() => {})).catch(() => {});
async function busca(voz, textos) {
  const v = (await lista())[voz]; if (!v) return null; const l = [];
  for (const t of textos) { let hay = null; for (const g in v) { const i = v[g].textos.indexOf(t); if (i >= 0) { hay = [`${AQUI}${voz}-${g}.mp3`, v[g].largos.slice(0, i).reduce((a, b) => a + b, 0), v[g].largos[i]]; break; } } if (!hay) return null; l.push(hay); }
  return Promise.all(l.map((x) => pedazo(...x)));
}
// Qué tan fuerte suena cada pedacito: con eso se mueve la boca.
const envolventes = new WeakMap();
function boca(b, t) {
  let e = envolventes.get(b); if (!e) { const x = b.getChannelData(0), n = Math.floor(b.sampleRate / 60), m = Math.ceil(x.length / n); e = new Float32Array(m); let max = 1e-4; for (let k = 0; k < m; k++) { let s = 0; for (let i = k * n; i < Math.min((k + 1) * n, x.length); i++) s += x[i] * x[i]; e[k] = Math.sqrt(s / n); max = Math.max(max, e[k]); } for (let k = 0; k < m; k++) e[k] = Math.min(e[k] / (max * 0.7), 1); envolventes.set(b, e); }
  return e[Math.min(Math.floor(t * 60), e.length - 1)] ?? 0;
}
const sonando = new Set();
export function callarTodas() { for (const h of [...sonando]) h.parar(); }

// Dice una o varias frases seguidas. Regresa un control, o nada si no se puede oír.
export async function decir(voz, textos, { tono = 1, espera = 1.6, pausa = 0.08, vigente, bus = "voces", ...o } = {}) {
  if (!quiere || !suenaYa() || !voz) return null; const pide = ahora(); let l; try { l = await busca(voz, [textos].flat()); } catch { return null; }
  if (!l || !suenaYa() || ahora() - pide > espera || (vigente && !vigente())) return null;
  const c = contexto(), ini = ahora() + 0.03, partes = []; let t = ini, quedan = l.length, fin; const acaba = new Promise((r) => (fin = r)); bajarLoDemas(1);
  const h = { acaba, dura: 0,
    nivel() { const a = ahora(), p = partes.find((x) => a >= x.t && a < x.t + x.d); return p ? boca(p.b, (a - p.t) * tono) : 0; }, sigue: () => Boolean(fin),
    en(x, y, z) { for (const p of partes) if (p.p) mover(p.p, x, y, z); }, parar() { for (const p of partes) try { p.s.stop(); } catch { /* ya acabó */ } cierra(); } };
  const cierra = () => { if (fin) { bajarLoDemas(-1); sonando.delete(h); fin(); fin = null; } };
  for (const b of l) { const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = tono; const q = salida(s, { bus, ref: 5, ...o }); s.onended = () => { if (!--quedan) cierra(); }; s.start(t); partes.push({ b, t, s, ...q, d: b.duration / tono }); t += b.duration / tono + pausa; }
  h.dura = t - pausa - ini; sonando.add(h); return h;
}
// El narrador: una sola voz a la vez.
let narrando = null;
export async function narrar(textos, o) { narrando?.parar(); const h = await decir("narra", textos, { bus: "narra", espera: 4, ...o }); narrando = h; return h; }
export const callarNarrador = () => { narrando?.parar(); narrando = null; };
