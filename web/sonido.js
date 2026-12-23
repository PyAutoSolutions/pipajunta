// Todo lo que suena: un solo aparato de audio, con volumen aparte para la calle, las voces, los botones y el narrador.
// Los sonidos son grabaciones reales; vienen juntos en paquetes y cada uno se abre hasta que se necesita.
import { guardado } from "./util.js";

const AQUI = new URL("./sonidos/", import.meta.url).href, MAX = 26;
let c = null, comp, mudo = guardado.leer("ajustes", {}).sonido === false, indice, vivos = 0, hablan = 0, quieta = false;
const canal = {}, paquetes = new Map(), abiertos = new Map(), ultimo = new Map(), ciclos = new Set();
export const suenaYa = () => !mudo && c?.state === "running" && !document.hidden;
export const ahora = () => c?.currentTime ?? 0;
export const contexto = () => c;

// El navegador solo deja sonar después de que la persona tocó algo.
function despertar() {
  if (mudo || navigator.userActivation?.isActive === false) return;
  try {
    if (!c) {
      const A = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!A) return; if (navigator.audioSession) navigator.audioSession.type = "playback";
      c = new A(); comp = c.createDynamicsCompressor(); Object.assign(comp.threshold, { value: -16 }); comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(c.destination);
      for (const [n, v] of [["calle", 0.9], ["voces", 1.5], ["narra", 1.6], ["boton", 0.7]]) { canal[n] = c.createGain(); canal[n].gain.value = v; canal[n].base = v; canal[n].connect(comp); }
      // Las voces rebotan un poco en las fachadas, como en una calle de verdad.
      const eco = c.createConvolver(), w = c.createGain(), b = c.createBuffer(2, c.sampleRate * 0.42, c.sampleRate); for (let k = 0; k < 2; k++) { const x = b.getChannelData(k); let y = 0; for (let i = Math.floor(c.sampleRate * 0.018); i < x.length; i++) { y += (Math.random() * 2 - 1 - y) * 0.45; x[i] = y * Math.exp((-i / c.sampleRate) * 13); } } eco.buffer = b; w.gain.value = 0.16; canal.voces.connect(eco); eco.connect(w).connect(comp);
      trae("boton");
    }
    if (c.state !== "running") c.resume().catch(() => {});
  } catch { c = null; }
}
for (const e of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(e, despertar, { passive: true, capture: true });
document.addEventListener("visibilitychange", () => { if (!c) return; if (document.hidden) c.suspend().catch(() => {}); else if (!mudo) c.resume().catch(() => {}); });
export const mudoAhora = () => mudo;
export function callar(si) { mudo = si; if (si) c?.suspend().catch(() => {}); else despertar(); }

const subir = (p, v, s = 0.08) => p.setTargetAtTime(v, c.currentTime, s);
function mezcla() { if (c) subir(canal.calle.gain, quieta ? 0 : canal.calle.base * (hablan ? 0.42 : 1), hablan ? 0.06 : 0.25); }
// Cuando alguien habla, lo demás baja un poco para que se le entienda.
export function habla(n) { hablan = Math.max(hablan + n, 0); mezcla(); }
// Si la escena no se ve, la calle se calla.
export function pausar(si) { if (quieta === si) return; quieta = si; mezcla(); if (c) subir(canal.voces.gain, si ? 0 : canal.voces.base, 0.1); }

// ---------- archivos ----------
const bajar = (url) => { if (!paquetes.has(url)) paquetes.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }).catch((e) => { paquetes.delete(url); throw e; })); return paquetes.get(url); };
const lista = () => (indice ??= fetch(`${AQUI}indice.json`).then((r) => r.json()).catch((e) => { indice = null; throw e; }));
export const trae = (p) => bajar(`${AQUI}${p}.mp3`).catch(() => {});
// Un pedazo del paquete, ya listo para sonar. Se quedan guardados los últimos 90.
export async function pedazo(url, de, largo) {
  const k = `${url}#${de}`; let p = abiertos.get(k); if (p) { abiertos.delete(k); abiertos.set(k, p); return p; }
  p = bajar(url).then((b) => c.decodeAudioData(b.slice(de, de + largo))); abiertos.set(k, p); p.catch(() => abiertos.delete(k)); if (abiertos.size > 90) abiertos.delete(abiertos.keys().next().value); return p;
}
async function sonido(n) { const l = await lista(), [p, de, largo, ciclo] = l[n] ?? []; if (!p) throw new Error(`No hay sonido: ${n}`); return { b: await pedazo(`${AQUI}${p}.mp3`, de, largo), ciclo }; }

// ---------- en el espacio ----------
export function punto([x, y, z], ref = 8) { const p = c.createPanner(); p.panningModel = "equalpower"; p.distanceModel = "inverse"; p.refDistance = ref; p.rolloffFactor = 1.15; mover(p, x, y, z); return p; }
export function mover(p, x, y, z) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }
export function oyente(cam) {
  if (!c) return; const l = c.listener, e = cam.matrixWorld.elements; if (l.positionX) { l.positionX.value = e[12]; l.positionY.value = e[13]; l.positionZ.value = e[14]; l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10]; l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6]; } else { l.setPosition(e[12], e[13], e[14]); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
}
// Arma la salida de un sonido: filtro, volumen y lugar.
export function salida(a, { vol = 1, en, bus = "calle", ref, grave } = {}) { const g = c.createGain(); g.gain.value = vol; let o = a; if (grave) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = grave; o.connect(f); o = f; } o.connect(g); let p = null; if (en) { p = punto(en, ref); g.connect(p); p.connect(canal[bus]); } else g.connect(canal[bus]); return { g, p }; }

// ---------- un sonido suelto ----------
export function suena(n, { ritmo = 1, tras = 0, cada = 0.05, ...o } = {}) {
  if (!suenaYa() || (quieta && (o.bus ?? "calle") === "calle") || vivos >= MAX) return; const pide = c.currentTime; if (pide - (ultimo.get(n) ?? -9) < cada) return; ultimo.set(n, pide);
  sonido(n).then(({ b }) => { if (!suenaYa() || c.currentTime - pide > 1.2 + tras) return; const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = ritmo; salida(s, o); vivos++; s.onended = () => vivos--; s.start(Math.max(pide + tras, c.currentTime)); }).catch(() => {});
}
export const alguno = (...l) => l[Math.floor(Math.random() * l.length)];

// ---------- un sonido que sigue y sigue ----------
// Solo gasta cuando se oye: si el volumen llega a cero, se apaga.
export class Ciclo {
  constructor(n, o = {}) { this.n = n; this.o = o; this.r = o.ritmo ?? 1; this.v = 0; ciclos.add(this); }
  vol(v, s = 0.12) {
    this.v = v; if (this.fin || !c) return this; if (v > 0.004) { this.baja = 0; if (!this.s && !this.pide && suenaYa()) this.prende(); } else if (this.s) { this.baja ||= c.currentTime; if (c.currentTime - this.baja > 1.2) this.apaga(); } if (this.g && Math.abs(v - (this.va ?? -1)) > 0.003) { this.va = v; subir(this.g.gain, v, s); } return this;
  }
  ritmo(r, s = 0.07) { if (this.s && Math.abs(r - this.r) > 0.002) subir(this.s.playbackRate, r, s); this.r = r; return this; }
  en(x, y, z) { this.o.en = [x, y, z]; if (this.p) mover(this.p, x, y, z); return this; }
  async prende() {
    this.pide = true; try { const { b, ciclo, inicio } = await sonido(this.n); if (this.fin || this.v <= 0.004) return; const s = (this.s = c.createBufferSource()); s.buffer = b; if (ciclo) { s.loop = true; s.loopStart = inicio; s.loopEnd = inicio + ciclo; } s.playbackRate.value = this.r; Object.assign(this, salida(s, { ...this.o, vol: 0 })); this.va = this.v; subir(this.g.gain, this.v, 0.12); s.start(0, ciclo ? inicio + (this.o.desde0 ? 0 : Math.random() * ciclo) : 0); } catch { /* sin este sonido la app sigue igual */ } finally { this.pide = false; }
  }
  apaga() { const { s, g } = this; this.s = this.g = this.p = null; this.va = undefined; if (!s) return; try { subir(g.gain, 0, 0.05); s.stop(c.currentTime + 0.3); } catch { /* ya estaba apagado */ } }
  parar() { this.fin = true; this.apaga(); ciclos.delete(this); }
}

// ---------- botones, avisos y controles ----------
const boton = (n, o) => suena(n, { bus: "boton", ...o });
// Nombres viejos que usan algunas páginas.
const ANTES = { ola: "chapuzon", claxon: "claxon-pipa", ladrido: "perro1", cohete: "cohete1", gota: "gota" };
export const sonar = (n, o) => boton(ANTES[n] ?? n, o);
document.addEventListener("click", (e) => { const b = e.target.closest?.("button, a, summary, [role=switch], select, input[type=checkbox], input[type=radio]"); if (b && !b.closest(".pedal, .sin-toque")) boton("toque", { vol: 0.55, ritmo: 0.96 + Math.random() * 0.08 }); });
document.addEventListener("input", (e) => { const i = e.target; if (i.type === "range") boton("toque", { vol: 0.28, cada: 0.07, ritmo: 0.8 + 0.7 * ((i.value - i.min) / (i.max - i.min || 1)) }); });
addEventListener("aviso", ({ detail }) => boton(detail === "mal" ? "error" : "aviso", { vol: 0.8, cada: 0.4 }));
