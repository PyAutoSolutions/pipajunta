// Los mapas: la colonia en 3D. Si el aparato no puede con el 3D, sale el plano de calles.
import { h, puede3D } from "./util.js";
import { MapaOrden, MapaPunto, MapaRutas } from "./mapa.js";

// Trae el 3D y, mientras llega, guarda lo último que se pidió pintar.
class Mapa {
  constructor(hueco, plano, crear) {
    this.espera = new Map();
    if (!puede3D()) { this.vivo = plano(hueco); return; }
    hueco.classList.add("en3d"); this.capa = h("div", { class: "mapa3d encima" }); const b = (t, k, s) => h("button", { type: "button", "aria-label": t, onclick: () => (this.vivo?.c ?? this.vivo)?.acercar?.(k) }, s);
    hueco.append(this.capa, h("div", { class: "zoom-3d" }, b("Acercar", 0.8, "+"), b("Alejar", 1.25, "−")));
    this.trae = crear(this.capa).then((v) => { if (this.fin) { v.quitar(); return; } this.vivo = v; for (const [n, a] of this.espera) v[n](...a); this.espera.clear(); hueco.classList.add("lista"); })
      .catch((e) => { console.error(e); if (this.fin) return; hueco.replaceChildren(); hueco.classList.remove("en3d"); this.vivo = plano(hueco); for (const [n, a] of this.espera) this.vivo[n](...a); });
  }
  pedir(n, ...a) { if (this.vivo) return this.vivo[n]?.(...a); this.espera.delete(n); this.espera.set(n, a); }
  quitar() { this.fin = true; this.vivo?.quitar(); }
}
export class Mapas extends Mapa {
  constructor(hueco) { super(hueco, (x) => new MapaRutas(x), async (x) => { const { Colonia3D } = await import("./tres/colonia.js"); return new Colonia3D(x); }); }
  pintar(...a) { this.pedir("pintar", ...a); }
  poner(...a) { this.vivo?.poner(...a); }
}
// El laboratorio de rutas: además se tocan lugares para poner casas.
export class MapaLab extends Mapa {
  constructor(hueco, { zona, salida, alTocar }) {
    super(hueco, (x) => { const m = new MapaRutas(x); m.m.setView(salida, 13); m.m.on("click", (e) => alTocar(e.latlng.lat, e.latlng.lng)); return m; }, async (x) => { const { ColoniaToca } = await import("./tres/toca.js"); return new ColoniaToca(x, zona, { etiqueta: "Colonia del laboratorio en 3D", alTocar: ([a, b]) => alTocar(a, b) }); });
  }
  pintar(viajes, sueltas, o) { this.pedir("pintar", viajes, sueltas, { ...o, camiones: false }); }
  centro() { const v = this.vivo; if (v?.centro3) return v.centro3(); const c = v?.m?.getCenter(); return c && [c.lat, c.lng]; }
}
export class MapaReto extends Mapa {
  constructor(hueco, salida, alTocar, zona) { super(hueco, (x) => new MapaOrden(x, salida, alTocar), async (x) => { const { Orden3D } = await import("./tres/toca.js"); return new Orden3D(x, salida, alTocar, zona); }); }
  colonia(p) { this.espera.delete("pintar"); this.pedir("colonia", p); }
  pintar(...a) { this.pedir("pintar", ...a); }
}
export class MapaCasa extends Mapa {
  constructor(hueco, zona, inicio, alMover) { super(hueco, (x) => new MapaPunto(x, zona, inicio, alMover), async (x) => { const { Punto3D } = await import("./tres/toca.js"); return new Punto3D(x, zona, inicio, alMover); }); }
}
