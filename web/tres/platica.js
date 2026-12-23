// Lo que dicen los vecinos. Cada quien habla según lo que pasa y lo que haces tú.
import { T } from "./base.js";
import { h } from "../util.js";
import { F } from "./frases.js";
export { DIALOGOS, DIALOGOS_NINOS } from "./frases.js";
import * as voces from "../voces.js";

const usadas = new Map();
export function frase(de, p) {
  const l = (F[de] ?? []).filter((x) => (typeof x === "string" ? !p.nino || de === "entreellos" || !F[de].some((y) => y.n) : (x.n && p.nino) || (x.m && p.mayor))).map((x) => (typeof x === "string" ? x : x.n ?? x.m)); if (!l.length) return null;
  const u = usadas.get(de) ?? [], q = l.filter((x) => !u.includes(x)), r = (q.length ? q : l)[Math.floor(Math.random() * (q.length || l.length))]; usadas.set(de, [...u, r].slice(-Math.max(l.length - 1, 1))); return r;
}

// Los globos de diálogo: uno a la vez, dos si la plática es entre dos personas.
export class Habla {
  constructor(vida, marco) { this.v = vida; this.capa = h("div", { class: "globos", "aria-live": "polite" }); marco.append(this.capa); this.l = []; this.calla = 0; this.p = new T.Vector3(); }
  di(p, t, seg, urge = false) {
    if (!t || this.v.m.fin) return false; const ya = this.l.find((x) => x.p === p); if (ya) this.saca(ya); if (!urge && (this.calla > 0 || this.l.length > 1)) return false; if (!this.donde(p)) { if (urge !== "platica" || (p.lejos ?? 99) > 30) return false; p.habla = 0.5 + t.length * 0.06; this.voz(p, t); return true; } while (this.l.length > 1) this.saca(this.l[0]);
    const el = h("p", { class: "dicho" }, t); this.capa.append(el); seg ??= 1.5 + t.length * 0.055; this.l.push({ p, el, t: seg, ancho: el.offsetWidth, alto: el.offsetHeight }); p.habla = Math.min(seg, 0.5 + t.length * 0.06); this.calla = seg * 0.6; this.mueve(0); this.voz(p, t); return true;
  }
  donde(p) { const { c } = this.v.m.e, a = p.g.getWorldPosition(this.p); a.y += (p.conduce ? 1.15 : p.m.cadera.y * 1.98) * p.k; const l = a.distanceTo(c.position); a.project(c); return a.z < 1 && Math.abs(a.x) < 1.02 && Math.abs(a.y) < 1.1 && l < 46 ? a : null; }
  mueve(d) {
    this.calla -= d; const w = this.capa.clientWidth, a = this.capa.clientHeight; for (const x of [...this.l]) { x.t -= d; const q = x.t > 0 && this.donde(x.p); if (!q) { this.saca(x); continue; } const m = x.ancho / 2 + 8, px = (q.x * 0.5 + 0.5) * w, cx = Math.max(m, Math.min(px, w - m)), y = Math.max((0.5 - q.y * 0.5) * a, x.alto + 64); x.el.style.transform = `translate(${cx - x.ancho / 2}px, ${y - x.alto - 10}px)`; x.el.style.setProperty("--pico", `${Math.max(14, Math.min(px - cx + x.ancho / 2, x.ancho - 14))}px`); }
  }
  saca(x) { x.el.remove(); this.l = this.l.filter((y) => y !== x); }
  // Alguien que se vea en la pantalla comenta lo que acaba de pasar.
  alguien(de, { cerca = 26, cada = 9, urge = false, quien, gesto } = {}) {
    const u = (this.ult ??= {}), t = performance.now() / 1000; if (u[de] && t - u[de] < cada) return false; const { x, z } = this.v.m.b.position, l = (quien ? [quien] : this.v.personas).filter((p) => (quien || !p.huye) && Math.hypot(p.x - x, p.z - z) < cerca && this.donde(p)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); for (const p of l.slice(0, 4)) { const q = frase(de, p); if (q && this.di(p, q, undefined, urge)) { u[de] = t; if (gesto && !p.con && !p.conduce) { p.gesto(gesto, 2.3); p.alto = 2.3; p.mirarA(x, z); } return true; } } return false;
  }
  ambiente(p) { const { m } = this.v, kmh = m.b.velocity.length() * 3.6; this.alguien(m.llueve ? "lluvia" : m.carga < 0.12 ? "vacia" : kmh > 4 && kmh < 14 && Math.random() < 0.4 ? "lento" : m.esNoche ? "noche" : "hola", { quien: p, cada: 14 }); }
  // Su propia voz grabada; sale de donde está parado y la boca sigue lo que dice.
  voz(p, t) {
    p.dicho?.parar(); const partes = t.match(/^(.+?,) (como a .+ metros\.)$/)?.slice(1) ?? [t], pos = () => { const a = p.g.getWorldPosition(this.p); return [a.x, a.y + 1.5 * p.k, a.z]; };
    voces.decir(p.vozId, partes, { en: pos(), vigente: () => !this.v.m.fin && p.g.parent }).then((h) => { if (!h) return; p.dicho = h; const sigue = () => { if (!h.sigue()) { if (p.dicho === h) p.dicho = null; return; } h.en(...pos()); requestAnimationFrame(sigue); }; sigue(); });
  }
  limpia() { for (const x of [...this.l]) this.saca(x); for (const p of this.v.personas ?? []) { p.dicho?.parar(); p.dicho = null; } }
  quitar() { this.limpia(); this.capa.remove(); }
}
// Lo que tú puedes preguntar, y qué te contestan.
export const PREGUNTAS = [
  { t: "¿Quieres agua?", va(v, p) { if (p.nino) return "Pregúntale a mi mamá."; if (v.pide) return "Primero lleva la que ya te pidieron."; if (!v.libre) return "Hoy no, gracias. Te esperan en otra casa."; if (Math.random() < 0.75 && v.suceso("vecina", p)) return `Sí, déjame ${v.pide.l} litros allá, donde está el círculo.`; return "Ahorita no, gracias. Mi tinaco está lleno."; } },
  { t: "¿Por dónde me voy?", va(v, p) { const o = v.m.mision.puntos?.[v.m.n] ?? v.pide; if (!o) return p.nino ? "¡A donde quieras!" : "Pasea tranquilo, hoy no hay pedidos."; const { x, z } = v.m.b.position, d = Math.hypot(o.x - x, o.z - z); let a = Math.atan2(-(o.z - z), o.x - x) - v.rumbo; a = Math.atan2(Math.sin(a), Math.cos(a)); p.senalaA = [o.x, o.z]; p.gesto("senala", 3); return `${Math.abs(a) < 0.5 ? "Derecho" : Math.abs(a) > 2.5 ? "Date la vuelta" : a > 0 ? "A tu izquierda" : "A tu derecha"}, como a ${Math.max(Math.round(d / 10) * 10, 10)} metros.`; } },
  { t: "¿Cómo están por aquí?", va(v, p) { if (p.nino) return "¡Muy bien! Estamos jugando."; if (v.m.llueve) return "Juntando agua de lluvia en cubetas."; if (v.m.derrame > 150) return "Bien, pero vienes tirando mucha agua."; if (v.atendidos) return "Contentos, hoy sí nos llegó el agua."; return Math.random() < 0.5 ? "Bien. Hace tres días que no cae agua." : "Bien, entre todos pedimos la pipa."; } },
];
