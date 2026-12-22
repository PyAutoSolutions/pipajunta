// La colonia en 3D: cerros, casas, calles y las pipas avanzando por su ruta.
import { Escena, letrero, T, traerPipa } from "./base.js";
import { cuerpoDePipa } from "./camion.js";
import { colorDe } from "../mapa.js";
import { quieto } from "../util.js";
import { arboles, casas, cielo, detallar, textura } from "./materia.js";

const azar = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const alto = (x, z) => 0.9 * Math.sin(x * 0.33 + 1) * Math.cos(z * 0.27) + 0.45 * Math.sin(x * 0.7 - z * 0.52) + Math.max(0, -z - 4) * 0.24 + 0.3;

// Una esfera con luz y sombra: los números de las casas van sobre ella.
export function esfera(c, x, y, r, color) {
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = color; c.fill(); let g = c.createRadialGradient(x - r * 0.2, y - r * 0.3, r * 0.3, x, y, r); g.addColorStop(0, "rgb(0 0 0 / 0)"); g.addColorStop(0.72, "rgb(0 15 25 / .06)"); g.addColorStop(1, "rgb(0 15 25 / .5)"); c.fillStyle = g; c.fill();
  g = c.createRadialGradient(x - r * 0.36, y - r * 0.5, 0, x - r * 0.36, y - r * 0.5, r * 0.6); g.addColorStop(0, "rgb(255 255 255 / .8)"); g.addColorStop(1, "rgb(255 255 255 / 0)"); c.fillStyle = g; c.fill();
}

export class Colonia3D {
  constructor(el, { etiqueta = "Mapa de la colonia en 3D", zona = null } = {}) {
    this.zona = zona;
    this.e = new Escena(el, { etiqueta, campo: 34, efectos: true });
    const { s, c, noche } = this.e;
    cielo(this.e, { radio: 120, gira: 2.3, baja: -3 }); s.fog = new T.Fog(noche ? "#14243f" : "#bcd8ee", 30, 78);
    this.e.sol.position.set(9, 13, 5); if (noche) this.e.sol.intensity = 2.2;
    this.e.sombra({ left: -14, right: 14, top: 14, bottom: -14, far: 50 }, 1536);
    const lejos = el.clientWidth < 560 ? 1.4 : 1;
    c.position.set(0, 10.5 * lejos, 11.5 * lejos);
    this.o = new T.OrbitControls(c, this.e.lienzo);
    Object.assign(this.o, { enableDamping: true, minDistance: 5, maxDistance: 34, maxPolarAngle: 1.32, autoRotate: !quieto(), autoRotateSpeed: 0.35, enableZoom: false });
    this.o.addEventListener("start", () => (this.o.autoRotate = false));
    this.e.lienzo.style.touchAction = "pan-y";
    this.rutas = new T.Group(); this.mundo = new T.Group(); s.add(this.mundo, this.rutas);
    this.camiones = new Map();
    this.e.alPaso.push((d, t) => {
      this.o.update();
      for (const k of this.camiones.values()) { if (k.a) { k.g.position.lerp(k.a, Math.min(d * (k.rapido ? 14 : 2.2), 1)); k.g.position.y = this.h(k.g.position.x, k.g.position.z) + 0.05; } }
      for (const p of this.pulsos ?? []) { const e = (t * 0.7) % 1; p.scale.setScalar(0.6 + e * 1.9); p.material.opacity = (1 - e) * 0.7; }
    });
    this.modelo = traerPipa().catch(() => null);
  }
  h(x, z) { return alto(x, z); }
  acercar(k) { const v = this.e.c.position.clone().sub(this.o.target); v.setLength(T.MathUtils.clamp(v.length() * k, 5, 34)); this.e.c.position.copy(this.o.target).add(v); this.o.autoRotate = false; this.e.andar(); }
  ver(x, y, z) { this.e.c.position.set(x, y, z).multiplyScalar(this.k ?? 1); this.o.target.copy(this.centro ?? new T.Vector3()); this.o.autoRotate = false; this.e.andar(); }
  punto(lat, lng) { const [a, b] = this.origen; return [(lng - b) * 105_000 * this.esc, -(lat - a) * 110_540 * this.esc]; }

  // La misma forma que usa el mapa plano.
  pintar(viajes, sueltas = [], { camiones = true } = {}) {
    const firma = JSON.stringify([viajes, sueltas]);
    if (firma === this.firma) return;
    this.firma = firma;
    this.ultimo = [viajes, sueltas];
    const todos = [...(this.zona ? [[this.zona.sur, this.zona.oeste], [this.zona.norte, this.zona.este]] : []), ...viajes.flatMap((v) => [v.salida, ...v.paradas.map((p) => [p.lat, p.lng])]), ...sueltas.map((p) => [p.lat, p.lng])];
    if (!todos.length) return;
    const lats = todos.map((p) => p[0]), lngs = todos.map((p) => p[1]), [a, b, x, y] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
    const marco = [a, b, x, y].map((n) => n.toFixed(3)).join();
    if (marco !== this.marco) {
      this.marco = marco; this.origen = [(a + b) / 2, (x + y) / 2];
      this.esc = 15 / Math.max((y - x) * 105_000, (b - a) * 110_540, 400);
      this.armado = null;
    }
    for (const o of [...this.rutas.children]) { o.traverse((q) => { q.geometry?.dispose(); q.material?.map?.dispose(); q.material?.dispose?.(); }); this.rutas.remove(o); }
    this.pulsos = [];
    const tramos = [];
    viajes.forEach((v, i) => {
      const r = [v.salida, ...v.paradas.map((p) => [p.lat, p.lng]), v.salida].map(([p, q]) => this.punto(p, q));
      if (v.paradas.length) for (let n = 1; n < r.length; n++) { tramos.push([r[n - 1], r[n]]); this.calle(r[n - 1], r[n], colorDe(i), (i - (viajes.length - 1) / 2) * 0.13); }
      v.paradas.forEach((p, n) => this.alfiler(this.punto(p.lat, p.lng), `${v.letra}${n + 1}`, p.clase === "actual" ? "#FFC21A" : p.clase === "hecha" ? "#ffffff" : colorDe(i), p.clase === "actual", Boolean(p.clase)));
      if (camiones) this.camion(v, (i - (viajes.length - 1) / 2) * 2.3);
    });
    for (const [k, c] of this.camiones) if (!viajes.some((v) => v.clave === k)) { this.e.s.remove(c.g); this.camiones.delete(k); }
    for (const p of sueltas) this.alfiler(this.punto(p.lat, p.lng), String(p.texto), "#E2ECEF", false, true);
    if (viajes[0]) this.base(this.punto(...viajes[0].salida));
    const pisadas = JSON.stringify(tramos.map((t) => t.flat().map((n) => Math.round(n * 4))));
    if (this.armado !== pisadas) { this.armado = pisadas; this.poblar(tramos, todos.slice(this.zona ? 2 : 0).map((p) => this.punto(...p))); }
    this.e.lienzo.dataset.hechas = viajes.flatMap((v) => v.paradas).filter((p) => p.clase === "hecha").length;
    if (this.e.corre !== true) this.e.dibujar();
    this.e.andar();
  }
  linea(a, b, corre, sube, n = 26) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, px = (-dz / l) * corre, pz = (dx / l) * corre;
    return Array.from({ length: n + 1 }, (_, i) => { const x = a[0] + (dx * i) / n + px, z = a[1] + (dz * i) / n + pz; return new T.Vector3(x, this.h(x, z) + sube, z); });
  }
  cinta(pts, ancho, material) {
    const pos = [], idx = [], uv = []; let largo = 0;
    pts.forEach((p, i) => {
      const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], d = new T.Vector3(q.x - o.x, 0, q.z - o.z).normalize(), n = new T.Vector3(-d.z, 0, d.x).multiplyScalar(ancho / 2);
      pos.push(p.x + n.x, p.y, p.z + n.z, p.x - n.x, p.y, p.z - n.z);
      if (i) largo += p.distanceTo(pts[i - 1]); uv.push(largo, 0, largo, ancho);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, material); m.receiveShadow = true; return m;
  }
  calle(a, b, color, corre) {
    // Banqueta, asfalto con grietas y una raya amarilla de cada lado.
    const capa = (n) => ({ roughness: 0.9, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n }), q = this.e.noche ? "#6d7a90" : "#ffffff";
    this.rutas.add(this.cinta(this.linea(a, b, 0, 0.032), 0.84, new T.MeshStandardMaterial({ color: this.e.noche ? "#5c6880" : "#e6e2d6", map: textura("t-concreto", { rep: [1.4, 1.4] }), ...capa(1) })));
    this.rutas.add(this.cinta(this.linea(a, b, 0, 0.05), 0.64, new T.MeshStandardMaterial({ color: q, map: textura("t-asfalto", { rep: [0.8, 0.8], tono: [70, 72, 76] }), ...capa(2) })));
    for (const k of [-0.27, 0.27]) this.rutas.add(this.cinta(this.linea(a, b, k, 0.06), 0.03, new T.MeshStandardMaterial({ color: "#FFC21A", ...capa(3) })));
    this.rutas.add(this.cinta(this.linea(a, b, corre, 0.075), 0.2, new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: this.e.noche ? 0.9 : 0.35, roughness: 0.4, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })));
  }
  alfiler([x, z], texto, color, late, oscuro) {
    const y = this.h(x, z), g = new T.Group();
    const palo = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.95, 8), new T.MeshStandardMaterial({ color: "#10262E" })); palo.position.y = 0.48;
    const casa = new T.Mesh(new T.BoxGeometry(0.42, 0.34, 0.42), detallar(new T.MeshStandardMaterial({ color, roughness: 0.6 }), "pintura", { escala: 1.5 })); casa.position.set(0, 0.17, 0); casa.castShadow = true;
    const tina = new T.Mesh(new T.CylinderGeometry(0.07, 0.075, 0.14, 14), new T.MeshStandardMaterial({ color: "#15181a", roughness: 0.4 })); tina.position.set(0.1, 0.41, -0.08); tina.castShadow = true;
    const l = letrero((c, w, a) => { esfera(c, w / 2, a / 2, 58, color); c.fillStyle = oscuro ? "#10262E" : "#fff"; c.font = "700 62px 'Barlow Condensed', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(texto, w / 2, a / 2 + 4); }, 128, 128, 1.15);
    l.position.y = 1.35; l.renderOrder = 8;
    g.add(palo, casa, tina, l); g.position.set(x, y, z); this.rutas.add(g);
    if (late) { const p = new T.Mesh(new T.CircleGeometry(0.5, 40), new T.MeshBasicMaterial({ color: "#FFC21A", transparent: true, depthWrite: false })); p.rotation.x = -Math.PI / 2; p.position.set(x, y + 0.12, z); this.pulsos.push(p); this.rutas.add(p); }
  }
  base([x, z]) {
    const g = new T.Group(), n = new T.Mesh(new T.BoxGeometry(1.1, 0.5, 0.8), detallar(new T.MeshStandardMaterial({ color: "#F0A13A", roughness: 0.6 }), "muro", { escala: 1.2 })), t = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.8, 24), new T.MeshStandardMaterial({ color: "#0077A8", roughness: 0.35, metalness: 0.2 }));
    n.position.y = 0.25; t.position.set(0.85, 0.4, 0.1); n.castShadow = t.castShadow = true;
    const l = letrero((c, w, a) => { c.fillStyle = "#10262E"; c.beginPath(); c.roundRect(6, 22, w - 12, a - 44, 14); c.fill(); c.fillStyle = "#fff"; c.font = "700 60px 'Barlow Condensed', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("Salida", w / 2, a / 2 + 4); }, 256, 128, 0.95);
    l.position.y = 1.15; g.add(n, t, l); g.position.set(x, this.h(x, z), z - 0.9); this.rutas.add(g);
  }
  camion(v, fila) {
    const p = v.paradas[v.camion], d = p ? this.punto(p.lat, p.lng) : this.punto(...v.salida);
    let c = this.camiones.get(v.clave);
    if (!c) {
      c = { g: new T.Group(), fila }; this.camiones.set(v.clave, c); this.e.s.add(c.g);
      const letra = letrero((x, w, a) => { x.fillStyle = "#FFC21A"; x.beginPath(); x.roundRect(8, 20, w - 16, a - 40, 18); x.fill(); x.fillStyle = "#10262E"; x.font = "700 70px 'Barlow Condensed', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(`Pipa ${v.letra}`, w / 2, a / 2 + 4); }, 256, 128, 0.85);
      letra.position.y = 1.45; letra.renderOrder = 9; c.g.add(letra);
      this.modelo.then((m) => { if (!m || this.e.fin) return; const q = cuerpoDePipa(m), k = 0.22; q.scale.setScalar(k);
        const tanque = new T.Mesh(new T.CylinderGeometry(1, 1, 5.7, 24).rotateZ(Math.PI / 2).scale(1, 1, 1.12), new T.MeshStandardMaterial({ color: "#c9d6dc", metalness: 0.95, roughness: 0.22 })); tanque.position.set(-1.42, 2.22, 0); tanque.castShadow = true; q.add(tanque); c.g.add(q); this.e.andar(); });
      c.g.position.set(d[0] + (p ? 0 : fila), 0, d[1] + (p ? 0.35 : 0.2));
    }
    this.mover(c, d[0] + (p ? 0 : fila), d[1] + (p ? 0.35 : 0.2));
  }
  mover(c, x, z, rapido = false) {
    const dx = x - (c.a?.x ?? c.g.position.x), dz = z - (c.a?.z ?? c.g.position.z);
    if (Math.hypot(dx, dz) > 0.004) c.g.rotation.y = Math.atan2(-dz, dx);
    c.a = new T.Vector3(x, 0, z); c.rapido = rapido; this.e.andar();
  }
  poner(clave, p, salida) { const c = this.camiones.get(clave); if (!c) return; const [x, z] = this.punto(...(p ?? salida)); this.mover(c, x + (p ? 0 : c.fila), z + (p ? 0 : 0.2), true); }

  // El cerro y sus casas. No se ponen casas encima de las calles ni de las paradas.
  poblar(tramos, puntos) {
    for (const o of [...this.mundo.children]) { o.geometry?.dispose(); o.material?.dispose(); this.mundo.remove(o); }
    const { noche } = this.e, r = azar(11), suelo = new T.PlaneGeometry(84, 84, 110, 110).rotateX(-Math.PI / 2), pos = suelo.attributes.position, col = [], verde = new T.Color(noche ? "#4a5f78" : "#ffffff"), tierra = new T.Color(noche ? "#55566a" : "#ffd9a0");
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); pos.setY(i, this.h(x, z)); const k = verde.clone().lerp(tierra, 0.35 + 0.35 * Math.sin(x * 0.9) * Math.cos(z * 0.7)); col.push(k.r, k.g, k.b); }
    suelo.setAttribute("color", new T.Float32BufferAttribute(col, 3)); suelo.computeVertexNormals();
    const piso = new T.Mesh(suelo, new T.MeshStandardMaterial({ map: textura("t-pasto", { rep: [44, 44], tono: [96, 134, 66] }), normalMap: textura("t-pasto-n", { rep: [44, 44], normal: true }), vertexColors: true, roughness: 1 })); piso.receiveShadow = true; this.mundo.add(piso);
    const lejos = (x, z) => {
      for (const [a, b] of tramos) { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.min(Math.max(((x - a[0]) * dx + (z - a[1]) * dz) / l, 0), 1); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 0.55) return false; }
      return puntos.every((p) => Math.hypot(x - p[0], z - p[1]) > 0.8);
    };
    const lista = [], pinos = [];
    for (let i = -25; i < 25; i++) for (let j = -25; j < 25; j++) {
      const [r1, r2, f, r3, r4, r5, r6] = Array.from({ length: 7 }, r), x = i * 0.86 + (r1 - 0.5) * 0.34, z = j * 0.86 + (r2 - 0.5) * 0.34;
      if (Math.hypot(x, z) > 21 || !lejos(x, z)) continue;
      if (f < 0.14) pinos.push([x, z, 0.5 + r3 * 0.6]); else if (f < 0.9) lista.push([x, z, 0.5 + r3 * 0.24, 0.3 + Math.floor(r4 * 3) * 0.2 + r5 * 0.06, r6]);
    }
    casas(this.mundo, lista.map(([x, z, w, a, q]) => { const n = Math.floor(q * 997) % 8; return { x, y: this.h(x, z) - 0.04, z, w: w * 1.08, d: w, h: w * (n % 2 ? 1.36 : 0.74) + 0.04, g: (q - 0.5) * 0.4, n }; }), { lados: 8 });
    arboles(this.mundo, pinos.map(([x, z, k]) => [x, this.h(x, z) - 0.03, z, 0.62 + k * 0.55]), { arriba: true });
  }
  quitar() { this.o.dispose(); this.e.quitar(); }
}
