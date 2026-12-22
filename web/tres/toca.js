// La colonia en 3D cuando se puede tocar: elegir casas, poner casas o mover la tuya.
import { T } from "./base.js";
import { Colonia3D } from "./colonia.js";
import { quieto } from "../util.js";

export class ColoniaToca extends Colonia3D {
  // alTocar recibe latitud y longitud; alElegir, el número de la casa; alMover, el punto al que se arrastró la marca.
  constructor(el, zona, { etiqueta, alTocar, alElegir, alMover } = {}) {
    super(el, { etiqueta, zona }); this.o.autoRotate = false; const l = this.e.lienzo, lejos = el.clientWidth < 560 ? 1.15 : 0.92; this.e.c.position.set(0, 13.5 * lejos, 12 * lejos);
    const { sur, norte, oeste, este } = zona; this.origen = [(sur + norte) / 2, (oeste + este) / 2]; this.esc = 15 / Math.max((este - oeste) * 105_000, (norte - sur) * 110_540, 400); this.marco = [sur, norte, oeste, este].map((n) => n.toFixed(3)).join();
    let de = null, jala = false; this.marcas = [];
    l.addEventListener("pointerdown", (e) => { de = [e.clientX, e.clientY]; const i = this.cual(e); if (alMover && i === 0) { jala = true; this.o.enabled = false; l.setPointerCapture(e.pointerId); } }, true);
    l.addEventListener("pointermove", (e) => { l.style.cursor = this.cual(e) >= 0 ? "pointer" : "grab"; if (jala) { const p = this.suelo(e); if (p) alMover(p, false); } });
    const suelta = (e) => { if (!de) return; const quieta = Math.hypot(e.clientX - de[0], e.clientY - de[1]) < 7; de = null; if (jala) { jala = false; this.o.enabled = true; const p = this.suelo(e); if (p && !quieta) alMover(p, true); return; } if (!quieta || e.type === "pointercancel") return; const i = this.cual(e); if (i >= 0 && alElegir) { alElegir(i); return; } const p = this.suelo(e); if (p) (alTocar ?? alMover)?.(p, true); }; for (const n of ["pointerup", "pointercancel"]) l.addEventListener(n, suelta);
  }
  rayo(e) { const b = this.e.lienzo.getBoundingClientRect(), r = (this.ray ??= new T.Raycaster()); r.setFromCamera(new T.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.e.c); return r.ray; }
  // La marca más cercana al dedo, o -1.
  cual(e) { const b = this.e.lienzo.getBoundingClientRect(), v = new T.Vector3(); let m = -1, d = 30; this.marcas.forEach(([x, z], i) => { for (const y of [1.35, 0.3]) { v.set(x, this.h(x, z) + y, z).project(this.e.c); const k = Math.hypot(((v.x + 1) / 2) * b.width + b.left - e.clientX, ((1 - v.y) / 2) * b.height + b.top - e.clientY); if (k < d) { d = k; m = i; } } }); return m; }
  suelo(e) { const r = this.rayo(e), p = r.origin.clone(); for (let i = 0; i < 400; i++) { p.addScaledVector(r.direction, 0.1); if (p.y <= this.h(p.x, p.z)) return this.grados(p.x, p.z); } return null; }
  grados(x, z) { const { zona: q, origen: [a, b], esc } = this; return [Math.min(Math.max(a - z / (110_540 * esc), q.sur), q.norte), Math.min(Math.max(b + x / (105_000 * esc), q.oeste), q.este)]; }
  // Acerca la cámara para que quepan todas las casas.
  encuadrar(p) {
    if (!p.length) return; const x = p.map((q) => q[0]), z = p.map((q) => q[1]), a = this.e.c.aspect || 1.4, cx = (Math.min(...x) + Math.max(...x)) / 2, cz = (Math.min(...z) + Math.max(...z)) / 2, w = Math.max(...x) - Math.min(...x) + 2.6, f = Math.max(...z) - Math.min(...z) + 3.4, r = Math.min(Math.max((w / a) * 1.95, f * 1.65, 8), 33); this.o.target.set(cx, 0.4, cz - 0.3); this.e.c.position.set(cx, 0.4 + r * 0.76, cz - 0.3 + r * 0.65); this.e.c.lookAt(this.o.target);
  }
  pintar(viajes, sueltas = [], o = {}) { super.pintar(viajes, sueltas, o); if (o.encuadrar === false) return; const p = [...viajes.flatMap((v) => [v.salida, ...v.paradas.map((q) => [q.lat, q.lng])]), ...sueltas.map((q) => [q.lat, q.lng])].map((q) => this.punto(...q)), k = JSON.stringify(p); if (k.length && this.marcoP !== k) { this.marcoP = k; this.encuadrar(p); } }
  centro3() { return this.grados(this.o.target.x, this.o.target.z); }
  // lineas: [{ puntos, color, ancho, corre, sube }]; marcas: [{ punto, texto, color, late, oscuro }]; cajas: [{ punto, color }]
  armar(lineas, marcas, { salida, cajas = [], hilos = false } = {}) {
    for (const o of [...this.rutas.children]) { o.traverse((q) => { q.geometry?.dispose(); q.material?.map?.dispose(); q.material?.dispose?.(); }); this.rutas.remove(o); } this.pulsos = []; const tramos = [], P = (p) => this.punto(...p);
    for (const l of lineas) for (let i = 1; i < l.puntos.length; i++) { const a = P(l.puntos[i - 1]), b = P(l.puntos[i]); if (!hilos) { tramos.push([a, b]); this.calle(a, b, l.color, l.corre ?? 0); } else this.rutas.add(this.cinta(this.linea(a, b, 0, 0.1, 12), 0.09, new T.MeshStandardMaterial({ color: l.color, emissive: l.color, emissiveIntensity: 0.3, roughness: 0.4, side: T.DoubleSide }))); }
    this.marcas = marcas.map((m) => P(m.punto)); marcas.forEach((m, i) => this.alfiler(this.marcas[i], m.texto, m.color, m.late, m.oscuro)); for (const c of cajas) this.casita(P(c.punto), c.color, c.lejos); if (salida) this.base(P(salida));
    const h = JSON.stringify([tramos, hilos ? cajas.map((c) => c.punto) : [], this.marcas].flat(3).map((n) => Math.round(n * 4))); const todas = [...this.marcas, ...cajas.map((c) => P(c.punto)), ...(salida ? [P(salida)] : [])], k = JSON.stringify(cajas.length ? todas.slice(this.marcas.length) : todas); if (todas.length > 1 && this.marcoP !== k) { this.marcoP = k; this.encuadrar(todas); } if (h !== this.armado) { this.armado = h; this.poblar(tramos, [...this.marcas, ...cajas.map((c) => P(c.punto)), ...(salida ? [P(salida)] : [])]); } this.e.dibujar(); this.e.andar();
  }
  casita([x, z], color, lejos) { const g = new T.Group(), m = new T.MeshStandardMaterial({ color, roughness: 0.55, transparent: lejos, opacity: lejos ? 0.55 : 1 }), a = new T.Mesh(new T.BoxGeometry(0.46, 0.4, 0.46), m), t = new T.Mesh(new T.ConeGeometry(0.42, 0.28, 4).rotateY(Math.PI / 4), new T.MeshStandardMaterial({ color: lejos ? "#C2362B" : "#E8622F", roughness: 0.6 })); a.position.y = 0.2; t.position.y = 0.53; for (const q of [a, t]) { q.castShadow = true; g.add(q); } g.position.set(x, this.h(x, z), z); this.rutas.add(g); }
}

// ---------- gánale a la ruta ----------
export class Orden3D {
  constructor(el, salida, alTocar, zona) { this.salida = salida; this.c = new ColoniaToca(el, zona, { etiqueta: "Colonia en 3D. Las casas también están en los botones de abajo.", alElegir: alTocar }); }
  colonia(p) { this.puntos = p; this.pintar([], null); }
  pintar(orden, otra) {
    if (!this.puntos) return; const r = (ids) => [this.salida, ...ids.map((i) => this.puntos[i]), ...(ids.length === this.puntos.length ? [this.salida] : [])], l = []; if (otra) l.push({ puntos: r(otra), color: "#FFC21A", corre: -0.13 }); if (orden.length) l.push({ puntos: r(orden), color: "#0077A8", corre: otra ? 0.13 : 0 });
    this.c.armar(l, this.puntos.map((p, i) => ({ punto: p, texto: String(i + 1), color: orden.includes(i) ? "#0077A8" : "#ffffff", oscuro: !orden.includes(i), late: !orden.length })), { salida: this.salida });
  }
  quitar() { this.c.quitar(); }
}
// ---------- tu casa ----------
export class Punto3D {
  constructor(el, zona, inicio, alMover) {
    this.p = inicio; const poner = (p) => { this.p = p.map((n) => Number(n.toFixed(6))); alMover(this.p); this.pintar(); };
    this.c = new ColoniaToca(el, zona, { etiqueta: "Tu casa en la colonia en 3D. Tócala para moverla o usa las flechas del teclado.", alMover: poner }); const l = this.c.e.lienzo; l.tabIndex = 0; this.c.ver(0, 9.5, 8.5);
    l.addEventListener("keydown", (e) => { const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const k = Math.max((zona.norte - zona.sur) / 60, 0.0004); poner([Math.min(Math.max(this.p[0] + d[0] * k, zona.sur), zona.norte), Math.min(Math.max(this.p[1] + d[1] * k, zona.oeste), zona.este)]); }); this.pintar();
  }
  pintar() { this.c.armar([], [{ punto: this.p, texto: "Tú", color: "#FFC21A", oscuro: true, late: !quieto() }]); }
  quitar() { this.c.quitar(); }
}
