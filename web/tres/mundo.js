// Manejar la pipa: cuerpos rígidos, suspensión por llanta y un oleaje que de verdad empuja al camión.
import { modeloDe } from "../aparato.js";
import { Ruido } from "./ruido.js";
import { Escena, Gotas, letrero, materialAgua, T, traerPipa } from "./base.js";
import * as F from "../vendor/cannon.js";
import { entregada, Vida } from "./vida.js";
import { casas, cielo, detallar, piso as suelo, TINTES, vestir, viento } from "./materia.js";

const CELDA = 44, N = 5, CALLE = 11, X0 = -4.3, X1 = 1.45, RY = 0.97, RZ = 1.1, CY = 2.22, LARGO = X1 - X0, G = 9.82, VACIA = 8500, CAP = 10_000;
const azar = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
let barrio;
const traerBarrio = () => (barrio ??= modeloDe(new URL("../fotos/barrio.glb", import.meta.url).href).then((u) => new T.GLTFLoader().loadAsync(u)).then((g) => { g.scene.updateMatrixWorld(true); vestir(g.scene); return Object.fromEntries(g.scene.children.map((o) => [o.name, o])); }).catch((e) => { barrio = null; throw e; }));

// Muchas copias de una pieza: una malla por material.
class Copias {
  constructor(s, pieza, n, sombra = true) {
    this.partes = []; this.o = new T.Object3D(); this.n = n;
    pieza.traverse((m) => { if (!m.isMesh) return; const mat = m.material, i = new T.InstancedMesh(m.geometry, mat, n); i.castShadow = sombra; i.receiveShadow = true; i.frustumCulled = false; i.instanceMatrix.setUsage(T.DynamicDrawUsage); i.base = new T.Matrix4().compose(m.position, m.quaternion, m.scale); if (m !== pieza) i.base.premultiply(new T.Matrix4().compose(pieza.position, pieza.quaternion, pieza.scale)); i.muro = /^(muro|pinturaC)/.test(m.material.name); this.partes.push(i); s.add(i); });
    this.m = new T.Matrix4(); for (let k = 0; k < n; k++) this.poner(k, 0, -50, 0, null, 0);
  }
  poner(k, x, y, z, q, e = 1, color) { this.o.position.set(x, y, z); q ? this.o.quaternion.copy(q) : this.o.quaternion.identity(); this.o.scale.setScalar(e); this.o.updateMatrix(); for (const p of this.partes) { p.setMatrixAt(k, this.m.multiplyMatrices(this.o.matrix, p.base)); if (color && p.muro) { p.setColorAt(k, color); p.instanceColor.needsUpdate = true; } } }
  // Solo se dibujan las copias que se usan.
  usa(n) { for (const p of this.partes) p.count = n; }
  listo() { for (const p of this.partes) p.instanceMatrix.needsUpdate = true; }
}

// El follaje del árbol: de cerca con hojas más tupidas; de lejos, una de cada cinco y más grande.
function menosHojas(arbol, salto = 5, escala = 2.1) {
  const g = arbol.clone(true); g.traverse((m) => { if (!m.isMesh || !/hojita/.test(m.material.name)) return; const a = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, n = a.attributes.position.count / 6, r = new T.BufferGeometry(), v = new T.Vector3(), c = new T.Vector3(); for (const k in a.attributes) { const b = a.attributes[k], s = b.itemSize, l = []; for (let i = 0; i < n; i += salto) { if (k === "position") { c.set(0, 0, 0); for (let q = 0; q < 6; q++) c.add(v.fromBufferAttribute(b, i * 6 + q)); c.multiplyScalar(1 / 6); } for (let q = 0; q < 6; q++) { if (k === "position") { v.fromBufferAttribute(b, i * 6 + q).sub(c).multiplyScalar(escala).add(c); l.push(v.x, v.y, v.z); } else for (let e = 0; e < s; e++) l.push(b.getComponent(i * 6 + q, e)); } } r.setAttribute(k, new T.Float32BufferAttribute(l, s)); } m.geometry = r; }); return g;
}
const MED = CELDA / 2, MANZANA = MED - CALLE / 2;
// Las calles: asfalto con grietas, banquetas de concreto levantadas, guarniciones amarillas, rayas y pasos de peatones.
function calles(s) {
  const lado = (N + 5) * CELDA, p = suelo("asfalto", lado, lado, [lado / 5, lado / 5]); p.position.set(2.5 * CELDA, 0, 2.5 * CELDA); s.add(p);
  const o = new T.Object3D(), muchas = (g, m, l, sombra) => { const i = new T.InstancedMesh(g, m, l.length), c = new T.Color(); l.forEach(([x, y, z, w, h, d, k], n) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.updateMatrix(); i.setMatrixAt(n, o.matrix); i.setColorAt(n, c.set(k)); }); i.receiveShadow = true; i.castShadow = Boolean(sombra); i.frustumCulled = false; s.add(i); return i; };
  const ban = [], pas = [], gua = [], ray = []; for (let i = -2; i <= N + 1; i++) for (let j = -2; j <= N + 1; j++) {
    const x = i * CELDA + MED, z = j * CELDA + MED, m = MANZANA; ban.push([x, 0.06, z, 2 * m, 0.12, 2 * m, "#e4e0d4"]); pas.push([x, 0.124, z, 2 * m - 8.4, 1, 2 * m - 8.4, "#ffffff"]);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = -5; k <= 5; k++) { const q = k * 3; gua.push([x + (dx ? dx * (m + 0.06) : q), 0.07, z + (dz ? dz * (m + 0.06) : q), dx ? 0.16 : 2.96, 0.145, dz ? 0.16 : 2.96, Math.abs(k) > 3 ? "#FFC21A" : k % 2 ? "#f3f1e8" : "#c9c6bb"]); }
    const u = i * CELDA, v = j * CELDA; for (let k = 0; k < 5; k++) { const q = 11 + k * 5.5; ray.push([u + q, 0.011, v, 2.8, 1, 0.14, "#FFC21A"], [u, 0.011, v + q, 0.14, 1, 2.8, "#FFC21A"]); }
    for (let k = 0; k < 7; k++) { const q = -4.5 + k * 1.5; for (const e of [7, CELDA - 7]) ray.push([u + e, 0.012, v + q, 2.4, 1, 0.7, "#f6f4ec"], [u + q, 0.012, v + e, 0.7, 1, 2.4, "#f6f4ec"]); } }
  const caja = new T.BoxGeometry(1, 1, 1), plano = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  muchas(caja, detallar(new T.MeshStandardMaterial({ roughness: 0.95 }), "concreto", { escala: 0.5 }), ban); muchas(plano, detallar(new T.MeshStandardMaterial({ roughness: 1 }), "pasto", { escala: 0.3 }), pas); muchas(caja, detallar(new T.MeshStandardMaterial({ roughness: 0.8 }), "pintura", { relieve: 0.6 }), gua); muchas(plano, detallar(new T.MeshStandardMaterial({ roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), "pintura", { relieve: 0.6 }), ray);
  return p.material;
}
// Señales de tránsito, dibujadas como las de la calle.
function cara(f) { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"); g.textAlign = "center"; g.textBaseline = "middle"; f(g); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
const letra = (g, t, y, n, c) => { g.fillStyle = c; g.font = `700 ${n}px 'Barlow Condensed', sans-serif`; g.fillText(t, 128, y); };
const CARAS = {
  alto: (g) => { for (const [r, c] of [[126, "#ffffff"], [114, "#C4161C"]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 8; i++) g.lineTo(128 + Math.cos((i + 0.5) * Math.PI / 4) * r, 128 + Math.sin((i + 0.5) * Math.PI / 4) * r); g.fill(); } letra(g, "ALTO", 134, 100, "#fff"); },
  vel: (g) => { for (const [r, c] of [[126, "#ffffff"], [118, "#C4161C"], [92, "#ffffff"]]) { g.fillStyle = c; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); } letra(g, "30", 118, 118, "#111"); letra(g, "km/h", 186, 36, "#111"); },
  escuela: (g) => { for (const [r, c] of [[126, "#111111"], [118, "#FFC21A"]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 4; i++) g.lineTo(128 + Math.cos(i * Math.PI / 2) * r, 128 + Math.sin(i * Math.PI / 2) * r); g.fill(); } g.fillStyle = "#111"; for (const x of [98, 158]) { g.beginPath(); g.arc(x, 88, 14, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - 13, 104, 26, 44, 9); g.fill(); g.beginPath(); g.moveTo(x - 12, 142); g.lineTo(x - 22, 186); g.lineTo(x - 10, 188); g.lineTo(x, 156); g.lineTo(x + 12, 188); g.lineTo(x + 24, 184); g.lineTo(x + 12, 142); g.fill(); } },
};
function senales(s, l) {
  const palo = new T.InstancedMesh(new T.CylinderGeometry(0.035, 0.035, 2.75, 10).translate(0, 1.37, 0), detallar(new T.MeshStandardMaterial({ color: "#aab4b8", metalness: 0.8, roughness: 0.4 }), "metal"), l.length), o = new T.Object3D(); palo.castShadow = true; palo.frustumCulled = false; s.add(palo);
  l.forEach(([x, z, g], i) => { o.position.set(x, 0.1, z); o.rotation.y = g; o.updateMatrix(); palo.setMatrixAt(i, o.matrix); });
  for (const tipo in CARAS) { const q = l.filter((x) => x[3] === tipo), mapa = cara(CARAS[tipo]); for (const atras of [false, true]) {
    const m = new T.MeshStandardMaterial({ map: mapa, alphaTest: 0.5, roughness: 0.35 }); if (atras) m.onBeforeCompile = (s2) => (s2.fragmentShader = s2.fragmentShader.replace("#include <alphatest_fragment>", "#include <alphatest_fragment>\ndiffuseColor.rgb = vec3(.42, .46, .48);")); else { m.emissive.set("#ffffff"); m.emissiveMap = mapa; m.emissiveIntensity = 0.14; } m.customProgramCacheKey = () => `senal${atras}`;
    const i = new T.InstancedMesh(new T.PlaneGeometry(0.86, 0.86).rotateY(atras ? Math.PI : 0).translate(0, 2.55, 0.045), m, q.length); q.forEach(([x, z, g], n) => { o.position.set(x, 0.1, z); o.rotation.y = g; o.updateMatrix(); i.setMatrixAt(n, o.matrix); }); i.castShadow = !atras; i.frustumCulled = false; s.add(i); } }
}
// Tiras de papel picado de lado a lado de la calle.
function papel(s, l) {
  const t = cara((g) => { g.fillStyle = "#fff"; g.fillRect(8, 0, 240, 196); for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(23 + i * 30, 196, 15, 0, 7); g.fill(); } g.globalCompositeOperation = "destination-out"; const a = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }; for (let k = 0; k < 8; k++) { const q = (k * Math.PI) / 4; g.beginPath(); g.ellipse(128 + Math.cos(q) * 40, 96 + Math.sin(q) * 40, 22, 9, q, 0, 7); g.fill(); } a(128, 96, 10); for (const x of [40, 216]) for (const y of [40, 96, 152]) { a(x, y, 11); a(x + (x < 99 ? 22 : -22), y + 26, 6); } for (let i = 0; i < 8; i++) a(23 + i * 30, 194, 6); });
  const C = ["#E5007E", "#FFC20E", "#00A0DF", "#6CB33F", "#F26A21", "#7B3FA0"], n = 15, g = new T.InstancedMesh(new T.PlaneGeometry(0.72, 0.62).translate(0, -0.31, 0), new T.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.8 }), l.length * n); g.material.onBeforeCompile = (q) => { q.uniforms.viento = viento; q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nuniform float viento;").replace("#include <begin_vertex>", "#include <begin_vertex>\n{ float k = -position.y; transformed.z += k * .55 * sin(viento * 2.1 + instanceMatrix[3].z * 1.3 + instanceMatrix[3].x); transformed.x += k * .08 * sin(viento * 3.3 + instanceMatrix[3].x); }"); }; const o = new T.Object3D(), c = new T.Color(), hilo = [];
  l.forEach(([x, z, g2], k) => { let ant; for (let i = 0; i <= n; i++) { const q = -5.9 + (i * 11.8) / n, y = 6.7 - 0.9 * (1 - (q / 5.9) ** 2), p = g2 ? [x + q, y, z] : [x, y, z + q]; if (ant) hilo.push(...ant, ...p); ant = p; if (i < n) { const u = q + 5.9 / n; o.position.set(g2 ? x + u : x, 6.7 - 0.9 * (1 - (u / 5.9) ** 2), g2 ? z : z + u); o.rotation.set(Math.sin(k * 5 + i * 1.7) * 0.2, g2 ? 0 : Math.PI / 2, 0); o.updateMatrix(); g.setMatrixAt(k * n + i, o.matrix); g.setColorAt(k * n + i, c.set(C[(i + k) % 6])); } } });
  g.castShadow = true; g.frustumCulled = false; s.add(g); const h = new T.BufferGeometry(); h.setAttribute("position", new T.Float32BufferAttribute(hilo, 3)); const li = new T.LineSegments(h, new T.LineBasicMaterial({ color: "#2b2b2b" })); li.frustumCulled = false; s.add(li);
}

export class Mundo {
  constructor(el, avisos) {
    this.avisos = avisos; this.control = { gas: 0, freno: 0, giro: 0, mano: false }; this.camara = 0; this.carga = 1; this.mamparas = true;
    this.e = new Escena(el, { etiqueta: "Pipa en 3D que se maneja por la colonia", campo: 46, efectos: true });
    const { s, c, sol } = this.e; c.far = 520; c.updateProjectionMatrix();
    sol.position.set(9, 14, 8); this.cielo = cielo(this.e, { radio: 400, gira: 1.2, baja: -4, luz: 0.8 }); s.fog = new T.Fog("#cfdde2", 60, 260); s.add(this.hemi = new T.HemisphereLight("#cfe6f2", "#6d6558", 0.5));
    this.e.sombra({ left: -24, right: 24, top: 24, bottom: -24, far: 90 }, 2048); s.add(sol.target);
    this.mPiso = calles(s);
    this.fisica(); this.pipa(); this.gotas = new Gotas(this.camion, 200, -0.8);
    this.faros = [-0.8, 0.8].map((z) => { const m = new T.Mesh(new T.CylinderGeometry(0.1, 3.6, 15, 24, 1, true).rotateZ(Math.PI / 2).translate(7.5, 0, 0), new T.MeshBasicMaterial({ color: "#ffe7b0", transparent: true, opacity: 0.07, depthWrite: false, side: T.DoubleSide })); m.position.set(4, 1.05, z); m.visible = false; this.camion.add(m); return m; });
    this.zonas = new T.Group(); s.add(this.zonas); this.obst = []; this.fijos = new T.Group(); s.add(this.fijos);
    this.vida = new Vida(this); this.lluvia = new T.InstancedMesh(new T.BoxGeometry(0.012, 0.55, 0.012), new T.MeshBasicMaterial({ color: "#bcd9e6", transparent: true, opacity: 0.5 }), 420); this.lluvia.frustumCulled = false; this.lluvia.visible = false; s.add(this.lluvia); const r = azar(3); this.lp = Array.from({ length: 420 }, () => [r() * 44 - 22, r() * 16, r() * 44 - 22]);
    this.e.alPaso.push((d, t) => this.paso(d, t)); this.ojo = new T.Vector3(); this.o = new T.Object3D(); this.q = new T.Quaternion(); this.v = new T.Vector3();
    this.cargado = Promise.all([traerBarrio(), traerPipa()]).then(([b, p]) => { if (this.e.fin) return; this.poblar(b); const g = p.clone(true); g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); this.llantas = []; g.traverse((m) => { if (/^rueda/.test(m.name)) this.llantas.push(m); }); this.camion.add(g); this.listo = true; el.classList.add("lista"); });
  }
  fisica() {
    const w = (this.w = new F.World({ gravity: new F.Vec3(0, -G, 0) })); w.broadphase = new F.SAPBroadphase(w); w.allowSleep = true; w.defaultContactMaterial.friction = 0.35;
    this.mp = new F.Material("piso"); const p = new F.Body({ type: F.Body.STATIC, shape: new F.Box(new F.Vec3(400, 2, 400)), material: this.mp, position: new F.Vec3(100, -2, 100) }); w.addBody(p);
    const b = (this.b = new F.Body({ mass: VACIA, angularDamping: 0.25, linearDamping: 0.02 })); b.addShape(new F.Box(new F.Vec3(4.25, 0.5, 1.1)), new F.Vec3(-0.3, 0.1, 0)); b.addShape(new F.Box(new F.Vec3(1.05, 1.0, 1.1)), new F.Vec3(2.85, 1.1, 0)); b.addShape(new F.Box(new F.Vec3(2.9, 0.9, 1.0)), new F.Vec3(-1.4, 1.35, 0)); b.allowSleep = false;
    this.v3 = new F.RaycastVehicle({ chassisBody: b, indexRightAxis: 2, indexForwardAxis: 0, indexUpAxis: 1 });
    const o = { radius: 0.52, directionLocal: new F.Vec3(0, -1, 0), axleLocal: new F.Vec3(0, 0, 1), suspensionStiffness: 42, suspensionRestLength: 0.42, maxSuspensionTravel: 0.3, dampingRelaxation: 3.4, dampingCompression: 4.6, frictionSlip: 2.1, rollInfluence: 0.55, maxSuspensionForce: 4e5, useCustomSlidingRotationalSpeed: true, customSlidingRotationalSpeed: -30 };
    for (const [x, z] of [[2.75, -1], [2.75, 1], [-2.3, -0.98], [-2.3, 0.98], [-3.5, -0.98], [-3.5, 0.98]]) this.v3.addWheel({ ...o, chassisConnectionPointLocal: new F.Vec3(x, -0.1, z) });
    // Cada llanta toca la altura exacta del terreno: calle, topes y puente.
    this.lomas = [];
    w.rayTest = (de, a, r) => {
      const u = a.vsub(de), l = u.length(), x = de.x, z = de.z, y = this.altura(x, z), q = (de.y - y) / Math.max(-u.y / l, 0.2);
      if (q > l + 0.3) return; const e = 0.05, nx = T.MathUtils.clamp((this.altura(x - e, z) - this.altura(x + e, z)) / (2 * e), -0.35, 0.35), m = Math.hypot(nx, 1);
      r.body = p; r.hasHit = true; r.distance = q; r.hitPointWorld.set(x + (u.x / l) * q, y, z + (u.z / l) * q); r.hitNormalWorld.set(nx / m, 1 / m, 0);
    };
    this.v3.addToWorld(w);
    b.addEventListener("collide", (e) => { const f = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (e.body.esObstaculo && f > 0.4) this.ruido?.golpe(e.body, f); if (e.body.esObstaculo && !e.body.tocado && f > 0.4) { e.body.tocado = true; this.golpes++; this.avisos.golpe?.(f); } else if (e.body.esMuro && f > 1.5) { this.ruido?.golpe(null, f); this.avisos.golpe?.(f); } });
    this.sx = this.sz = this.vx = this.vz = 0; this.ant = new F.Vec3(); this.golpes = 0; this.derrame = 0;
  }
  pipa() {
    this.camion = new T.Group(); this.e.s.add(this.camion);
    const t = new T.CylinderGeometry(1, 1, LARGO + 0.06, 48, 1, true).rotateZ(Math.PI / 2).scale(1, RY + 0.045, RZ + 0.045), v = new T.Mesh(t, new T.MeshPhysicalMaterial({ color: "#d9f2fb", roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false, envMapIntensity: 2 })); v.position.set((X0 + X1) / 2, CY, 0); v.renderOrder = 5; this.camion.add(v);
    for (const [x, a] of [[X0, 1], [X1, -1]]) { const m = new T.Mesh(new T.SphereGeometry(1, 32, 14, 0, 6.2832, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: "#b9c4c8", metalness: 1, roughness: 0.26 })); m.rotation.z = (a * Math.PI) / 2; m.scale.set(RY + 0.05, 0.24, RZ + 0.05); m.position.set(x, CY, 0); m.castShadow = true; this.camion.add(m); }
    this.agua = new T.Group(); this.camion.add(this.agua); this.llenar(1, true);
  }
  // Cambia la carga. Con mamparas, el agua queda en cinco partes cortas y se mueve mucho menos.
  llenar(carga, mamparas = this.mamparas) {
    if (mamparas !== this.mamparas || !this.agua.children.length) { for (const m of [...this.agua.children]) { m.geometry.dispose(); m.material.dispose(); this.agua.remove(m); } const n = mamparas ? 5 : 1, l = LARGO / n; for (let i = 0; i < n; i++) { const mat = materialAgua(), m = new T.Mesh(new T.CylinderGeometry(1, 1, l - 0.03, 44).rotateZ(Math.PI / 2).scale(1, RY, RZ), mat); m.position.set(X0 + l * (i + 0.5), CY, 0); this.agua.add(m); if (i) { const p = new T.Mesh(new T.CylinderGeometry(1, 1, 0.025, 40).rotateZ(Math.PI / 2).scale(1, RY, RZ), new T.MeshStandardMaterial({ color: "#8fa0a7", metalness: 0.9, roughness: 0.35 })); p.position.set(X0 + l * i, CY, 0); this.agua.add(p); } } }
    this.mamparas = mamparas; this.carga = Math.max(carga, 0);
    this.b.mass = VACIA + this.carga * CAP; this.b.updateMassProperties(); this.b.inertia.scale(1.5, this.b.inertia); this.b.invInertia.set(1 / this.b.inertia.x, 1 / this.b.inertia.y, 1 / this.b.inertia.z);
    // Primer modo del oleaje en un depósito: w² = g·(π/L)·tanh(π·h/L).
    const h = Math.max(2 * RY * this.carga, 0.02), modo = (L) => Math.sqrt(G * (Math.PI / L) * Math.tanh((Math.PI * h) / L)), parte = (L) => Math.min((8 * Math.tanh((Math.PI * h) / L) * L) / (Math.PI ** 3 * h), 0.8);
    const L = mamparas ? LARGO / 5 : LARGO, lleno = Math.min((1 - this.carga) * 5, 1); this.wx = modo(L); this.wz = modo(2 * RZ); this.mx = this.carga * CAP * parte(L) * lleno; this.mz = this.carga * CAP * parte(2 * RZ) * lleno; this.Lx = L;
  }
  poblar(b) {
    const { s } = this.e, r = azar(21), q = new T.Quaternion(), eje = new T.Vector3(0, 1, 0); this.piezas = b;
    this.casas = []; const arboles = [], postes = [], bancas = [], med = CELDA / 2;
    for (let i = -1; i <= N; i++) for (let j = -1; j <= N; j++) {
      const fx = i < 0 ? 1 : i === N ? -1 : 0, fz = j < 0 ? 1 : j === N ? -1 : 0; if (fx && fz) continue;
      const cx = i * CELDA + med, cz = j * CELDA + med, borde = med - CALLE / 2 - 4.35;
      for (const [dx, dz, g] of [[0, -1, Math.PI], [0, 1, 0], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) for (let k = -2; k <= 2; k++) {
        if ((dx && Math.abs(k) === 2) || ((fx || fz) && (dx !== fx || dz !== fz))) continue; if (r() < 0.1) { arboles.push([cx + (dx ? dx * borde : k * 5.4), cz + (dz ? dz * borde : k * 5.4), 0.8 + r() * 0.5]); continue; }
        const x = cx + (dx ? dx * borde : k * 5.4), z = cz + (dz ? dz * borde : k * 5.4); this.casas.push({ x, z, g, b: r() < 0.4, n: 0 }); const h = this.casas.at(-1); h.n = Math.floor(r() * 4) * 2 + (h.b ? 1 : 0); h.c = new T.Color(TINTES[h.n]).multiplyScalar(1.12);
      }
      if (fx || fz) continue;
      const f = med - CALLE / 2 - 1; postes.push([cx - f, cz - f + 6, 0], [cx + f, cz + f - 6, Math.PI]); if (r() < 0.5) arboles.push([cx + f, cz - f + 9, 0.55]); if (r() < 0.6) bancas.push([cx - 4, cz + f - 0.2]);
      const m = new F.Body({ type: F.Body.STATIC, shape: new F.Box(new F.Vec3(borde + 2.2, 3, borde + 2.2)), position: new F.Vec3(cx, 3, cz) }); m.esMuro = true; this.w.addBody(m);
    }
    this.estorbos = [...postes.map(([x, z]) => [x, z, 0.95]), ...bancas.flatMap(([x, z]) => [[x - 0.6, z, 1.1], [x + 0.6, z, 1.1]]), ...arboles.map(([x, z]) => [x, z, 1.1])];
    for (const [x, z] of postes) { const p = new F.Body({ type: F.Body.STATIC, shape: new F.Box(new F.Vec3(0.14, 3, 0.14)), position: new F.Vec3(x, 3, z) }); p.esMuro = true; this.w.addBody(p); }
    for (const [x, z, a, c] of [[-9, 110, 0.5, 200], [229, 110, 0.5, 200], [110, -9, 200, 0.5], [110, 229, 200, 0.5]]) this.w.addBody(new F.Body({ type: F.Body.STATIC, shape: new F.Box(new F.Vec3(a, 4, c)), position: new F.Vec3(x, 4, z) }));
    this.arboles = arboles; this.arbolCerca = new Copias(s, menosHojas(b.arbol, 1, 1.7), 9); const va = (this.arbolLejos = new Copias(s, menosHojas(b.arbol), arboles.length, false)), vp = new Copias(s, b.poste, postes.length), vb = new Copias(s, b.banca, bancas.length);
     postes.forEach(([x, z, g], i) => vp.poner(i, x, 0, z, q.setFromAxisAngle(eje, g + Math.PI / 2))); bancas.forEach(([x, z], i) => vb.poner(i, x, 0.1, z, null)); vp.listo(); vb.listo();
    this.cerca = { a: new Copias(s, b.casaA, 9), b: new Copias(s, b.casaB, 6) };
    // De lejos, una casa con su fachada; de cerca, la modelada por completo.
    this.lejos = casas(s, this.casas.map((h) => this.deLejos(h)), { lados: 8, noche: false });
    // Bardas entre casa y casa.
    { const l = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) l.push([i * CELDA + MED + dx * 13.4, j * CELDA + MED + dz * 13.4, dx]); const bm = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), detallar(new T.MeshStandardMaterial({ roughness: 0.9 }), "ladrillo"), l.length), bo = new T.Object3D(), bc = new T.Color(); l.forEach(([x, z, dx], i) => { bo.position.set(x, 1.1, z); bo.scale.set(dx ? 0.2 : 26.6, 2.2, dx ? 26.6 : 0.2); bo.updateMatrix(); bm.setMatrixAt(i, bo.matrix); bm.setColorAt(i, bc.set(["#ffffff", "#ffe2b8", "#ffd0c0"][i % 3])); }); bm.castShadow = bm.receiveShadow = true; bm.frustumCulled = false; s.add(bm); } this.acomodar(true);
    // Coches y taxis subidos en la banqueta, señales, cables y papel picado.
    this.coches = []; const ale = azar(77), PINTURAS = ["#C2362B", "#2F6FB5", "#F2F2EE", "#3E8E4E", "#4A4F55", "#E8B21C", "#7A2E57", "#9FB4C0"];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (ale() < 0.42) continue; const q = -9 + ale() * 18, l = MANZANA + 0.1; this.coches.push({ x: i * CELDA + MED + (dx ? dx * l : q), z: j * CELDA + MED + (dz ? dz * l : q), g: (dx ? Math.PI / 2 : 0) + (ale() < 0.5 ? Math.PI : 0), taxi: ale() < 0.3, c: new T.Color(PINTURAS[Math.floor(ale() * 8)]) }); }
    this.nCoches = new Copias(s, b.coche, 10); this.nTaxis = new Copias(s, b.taxi, 5); this.cuerposCoche = [];
    const se = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = i * CELDA + MED, z = j * CELDA + MED, e = MANZANA - 0.5; se.push([x + e, z + e - 1.6, -Math.PI / 2, "alto"], [x - e, z - e + 1.6, Math.PI / 2, "alto"], [x - 3, z - e, Math.PI / 2, (i + j) % 2 ? "escuela" : "vel"], [x + 3, z + e, -Math.PI / 2, (i + j) % 3 ? "vel" : "escuela"]); } senales(s, se);
    papel(s, [[15, 0], [22, 0], [29, 0], [60, 44], [72, 44], [104, 0], [112, 88], [66, 132], [148, 88], [44, 18, 1], [44, 27, 1], [88, 62, 1], [132, 106, 1], [88, 150, 1]]);
    const ca = []; for (const [x, z] of postes) for (const [dy, dz] of [[5.75, 0], [5.45, 0.14], [5.6, -0.14]]) for (let i = 0; i < 10; i++) { const y = (q) => dy - 3.2 * (q / 10) * (1 - q / 10) * 0.45; ca.push(x + dz, y(i), z + i * 4.4, x + dz, y(i + 1), z + (i + 1) * 4.4); } const cg = new T.BufferGeometry(); cg.setAttribute("position", new T.Float32BufferAttribute(ca, 3)); const cl = new T.LineSegments(cg, new T.LineBasicMaterial({ color: "#1b1e20", transparent: true, opacity: 0.55 })); cl.frustumCulled = false; s.add(cl);
    this.nConos = new Copias(s, b.cono, 60); this.nTambos = new Copias(s, b.tambo, 40); this.nGarra = new Copias(s, b.garrafon, 40);
    if (this.pend) { const m = this.pend; this.pend = null; this.preparar(m); }
  }
  deLejos(h) { return { x: h.x, y: 0.12, z: h.z, w: 4.2, d: 4.2, h: h.b ? 5.7 : 2.85, g: h.g, n: h.n }; }
  // Los coches que estorben a la pista de la misión no se ponen.
  estacionar() {
    for (const b of this.cuerposCoche) this.w.removeBody(b); this.cuerposCoche = [];
    for (const c of this.coches) { const cerca = (x, z, r) => Math.hypot(c.x - x, c.z - z) < r; c.si = !this.lomas.some((l) => Math.abs(c.x - l.x) < l.r + 3 && Math.abs(c.z - l.z) < 8) && !this.obst.some((o) => cerca(o.position.x, o.position.z, 3.2)) && !(this.mision.puntos ?? []).some((p) => cerca(p.x, p.z, 5.5)) && !cerca(8, 2.6, 8); if (!c.si) continue; const b = new F.Body({ type: F.Body.STATIC, shape: new F.Box(new F.Vec3(2, 0.75, 0.8)), position: new F.Vec3(c.x, 0.85, c.z) }); b.quaternion.setFromEuler(0, c.g, 0); b.esMuro = true; this.w.addBody(b); this.cuerposCoche.push(b); }
  }
  acomodar(todo) {
    const { x, z } = this.b.position, o = this.o ??= new T.Object3D(), orden = this.casas.map((h, i) => [i, (h.x - x) ** 2 + (h.z - z) ** 2]).sort((a, b) => a[1] - b[1]), ya = new Set(); let a = 0, b = 0; const q = new T.Quaternion(), eje = new T.Vector3(0, 1, 0);
    for (const [i, d] of orden) { if (d > 1500) break; const h = this.casas[i], c = h.b ? this.cerca.b : this.cerca.a, k = h.b ? b : a; if (k >= c.n) continue; c.poner(k, h.x, 0.12, h.z, q.setFromAxisAngle(eje, h.g), 1, h.c); h.b ? b++ : a++; ya.add(i); }
    this.cerca.a.usa(a); this.cerca.b.usa(b); this.cerca.a.listo(); this.cerca.b.listo();
    if (this.coches?.length) { const eje2 = new T.Vector3(0, 1, 0); let n = 0, m = 0; for (const c2 of this.coches.filter((c) => c.si).sort((p, r) => (p.x - x) ** 2 + (p.z - z) ** 2 - (r.x - x) ** 2 - (r.z - z) ** 2)) { const t = c2.taxi ? this.nTaxis : this.nCoches, k = c2.taxi ? m : n; if (k >= t.n) continue; t.poner(k, c2.x, 0.07, c2.z, q.setFromAxisAngle(eje2, c2.g), 1, c2.taxi ? null : c2.c); c2.taxi ? m++ : n++; } this.nCoches.usa(n); this.nTaxis.usa(m); this.nCoches.listo(); this.nTaxis.listo(); }
    if (this.arboles) { let n = 0, k = 0; const l = this.arboles.map((p, i) => [p, i, (p[0] - x) ** 2 + (p[1] - z) ** 2]).sort((p, r) => p[2] - r[2]); for (const [p, i, d] of l) { const cerca = n < 9 && d < 1600; (cerca ? this.arbolCerca : this.arbolLejos).poner(cerca ? n++ : k++, p[0], 0, p[1], q.setFromAxisAngle(eje, i), p[2]); } this.arbolCerca.usa(n); this.arbolLejos.usa(k); this.arbolCerca.listo(); this.arbolLejos.listo(); }
    const firma = [...ya].sort().join(); if (firma === this.firma && !todo) return; this.firma = firma;
    this.casas.forEach((h, i) => this.lejos.poner(i, this.deLejos(h), ya.has(i) ? 0 : 1)); this.lejos.listo();
  }
  luz(noche, lluvia) {
    const { sol, s, r } = this.e; this.dirSol = new T.Vector3(0.45, 0.72, 0.5).normalize(); this.cielo.pon(noche, lluvia); this.esNoche = noche; this.e.noche2 = noche; this.e.gris = lluvia; this.mPiso.mojado.value = lluvia ? 1 : 0.32; if (this.lejos?.luz) this.lejos.luz.value = noche ? 1 : 0;
    s.fog.color.set(noche ? "#101f3c" : lluvia ? "#8d9aa3" : "#bcd8ee"); s.fog.near = noche ? 30 : lluvia ? 30 : 80; s.fog.far = noche ? 190 : lluvia ? 170 : 330;
    sol.intensity = noche ? 0.35 : lluvia ? 0.9 : 2.7; sol.color.set(noche ? "#8fb6ff" : "#fff0d8"); this.hemi.intensity = noche ? 0.35 : lluvia ? 0.9 : 0.6; this.brillo = r.toneMappingExposure = noche ? 1.75 : 0.98; this.lluvia.visible = lluvia; for (const f of this.faros) f.visible = noche;
    for (const w of this.v3.wheelInfos) w.frictionSlip = lluvia ? 1.05 : 2.1;
  }
  obstaculo(tipo, x, z, y = 0) {
    const f = { cono: [0.2, 0.34, 4], tambo: [0.29, 0.44, 30], garrafon: [0.14, 0.26, 19] }[tipo], b = new F.Body({ mass: f[2], position: new F.Vec3(x, y + f[1] + 0.01, z), sleepSpeedLimit: 0.3, angularDamping: 0.2 });
    b.addShape(tipo === "cono" ? new F.Cylinder(0.05, 0.22, 0.68, 10) : new F.Cylinder(f[0], f[0], f[1] * 2, 12)); b.tipo = tipo; b.alto = f[1]; b.esObstaculo = true; b.inicio = [x, y + f[1], z]; b.sleep(); this.w.addBody(b); this.obst.push(b);
  }
  fijo(forma, malla, x, y, z, rx = 0, rz = 0) { const b = new F.Body({ type: F.Body.STATIC, shape: forma, position: new F.Vec3(x, y, z) }); b.quaternion.setFromEuler(rx, 0, rz); this.w.addBody(b); malla.position.set(x, y, z); malla.quaternion.copy(b.quaternion); malla.castShadow = malla.receiveShadow = true; this.fijos.add(malla); this.cuerposFijos.push(b); }
  // La banqueta está 12 cm arriba de la calle.
  altura(x, z) { const u = Math.max(Math.abs((((x % CELDA) + CELDA) % CELDA) - MED), Math.abs((((z % CELDA) + CELDA) % CELDA) - MED)); let h = 0.12 * T.MathUtils.clamp((MANZANA + 0.15 - u) / 0.3, 0, 1); for (const l of this.lomas) if (Math.abs(x - l.x) < l.r && Math.abs(z - l.z) < CALLE / 2) h = Math.max(h, l.f(Math.abs(x - l.x))); return h; }
  loma(x, z, r, f, color, pasos) {
    this.lomas.push({ x, z, r, f });
    const pos = [], idx = []; for (let i = 0; i <= pasos; i++) { const q = x - r + (2 * r * i) / pasos, y = f(Math.abs(q - x)) + 0.012; for (const [zz, yy] of [[-CALLE / 2, 0], [-CALLE / 2, y], [CALLE / 2, y], [CALLE / 2, 0]]) pos.push(q, yy, z + zz); if (i) for (let k = 0; k < 3; k++) { const n = (i - 1) * 4 + k; idx.push(n, n + 1, n + 4, n + 1, n + 5, n + 4); } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const h = g.toNonIndexed(); h.computeVertexNormals(); const m = new T.Mesh(h, detallar(new T.MeshStandardMaterial({ color, roughness: 0.9, side: T.DoubleSide }), r > 5 ? "concreto" : "pintura", { relieve: 0.8 })); m.castShadow = m.receiveShadow = true; this.fijos.add(m);
  }
  tope(x, z) { this.loma(x, z, 1.5, (d) => 0.15 * Math.cos((Math.min(d / 1.5, 1) * Math.PI) / 2) ** 2, "#E8B21C", 24); }
  puente(x, z) {
    const f = (d) => { const q = T.MathUtils.clamp((d - 4) / 20, 0, 1); return 2.6 * (1 - q * q * (3 - 2 * q)); }; this.loma(x, z, 24, f, "#b9bcb6", 80);
    for (const s of [-1, 1]) { this.fijo(new F.Box(new F.Vec3(24, 4, 0.12)), new T.Group(), x, 4, z + s * (CALLE / 2 + 0.15)); for (let i = -8; i <= 8; i++) { const q = i * 2.8, m = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 1, 10), new T.MeshStandardMaterial({ color: "#E8B21C", roughness: 0.5 })); m.position.set(x + q, f(Math.abs(q)) + 0.5, z + s * (CALLE / 2 - 0.1)); m.castShadow = true; this.fijos.add(m); } const c = new T.CatmullRomCurve3(Array.from({ length: 33 }, (_, i) => { const q = -22.4 + i * 1.4; return new T.Vector3(x + q, f(Math.abs(q)) + 1, z + s * (CALLE / 2 - 0.1)); })), r = new T.Mesh(new T.TubeGeometry(c, 80, 0.055, 8), new T.MeshStandardMaterial({ color: "#E8B21C", roughness: 0.5 })); r.castShadow = true; this.fijos.add(r); }
  }

  preparar(m) {
    if (!this.piezas) { this.pend = m; return; }
    this.mision = m; for (const b of this.obst) this.w.removeBody(b); for (const b of this.cuerposFijos ?? []) this.w.removeBody(b); for (const x of [...this.fijos.children]) { x.geometry?.dispose(); this.fijos.remove(x); } this.lomas = []; this.obst = []; this.cuerposFijos = [];
    this.llenar(m.carga ?? 1, m.mamparas ?? true); this.llueve = false; this.puntoLibre = null; this.luz(Boolean(m.noche), Boolean(m.lluvia)); m.pista?.(this); this.estacionar();
    const b = this.b; b.position.set(8, 1.1, 2.6); b.quaternion.set(0, 0, 0, 1); b.velocity.setZero(); b.angularVelocity.setZero(); this.ant.setZero(); this.sx = this.sz = this.vx = this.vz = 0; this.golpes = this.derrame = this.tiempo = this.max = 0; this.n = 0; this.para = 0; this.fin = null; this.inicial = this.carga; this.arranco = false;
    this.vida.pide = null; this.zona(); this.acomodar(true); this.vida.empezar(m); this.ojo.set(-6, 5, 2.6); this.e.andar();
  }
  zona() {
    for (const x of [...this.zonas.children]) { x.geometry?.dispose(); x.material?.dispose(); this.zonas.remove(x); }
    const p = this.mision.puntos?.[this.n] ?? this.puntoLibre; if (!p) return;
    const aro = new T.Mesh(new T.CylinderGeometry(3.4, 3.4, 2.4, 48, 1, true), new T.MeshBasicMaterial({ color: p.alto ? "#FFC21A" : "#38C6F4", transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false })); aro.position.set(p.x, 1.2, p.z);
    const l = this.letra = letrero((g, w, a) => { g.fillStyle = "#10262E"; g.beginPath(); g.roundRect(4, 20, w - 8, a - 40, 18); g.fill(); g.fillStyle = "#fff"; g.font = "700 58px 'Barlow Condensed', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p.t ?? (p.alto ? "Detente aquí" : "Pasa por aquí"), w / 2, a / 2 + 3, w - 30); }, 384, 128, 1.5); l.position.set(p.x, 5.4, p.z); this.zonas.add(aro, l);
  }
  paso(d, t) {
    if (!this.listo || !this.mision) return;
    const b = this.b, v = this.v3, k = this.control, vel = b.vectorToLocalFrame(b.velocity), kmh = Math.abs(vel.x) * 3.6;
    const atras = k.freno && vel.x < 0.6 && !k.mano, gas = k.gas * (kmh < 62 ? 46000 : 0) - (atras ? 20000 * k.freno : 0), freno = k.freno && !atras ? k.freno * 900 : k.gas || atras ? 0 : 35; this.giro = (this.giro ?? 0) + (k.giro * (0.52 - Math.min(kmh, 50) * 0.0068) - (this.giro ?? 0)) * Math.min(d * 5, 1);
    if (k.gas || k.freno) this.arranco = true; const quieta = this.fin ? 1 : 0;
    for (let i = 2; i < 6; i++) v.applyEngineForce(quieta ? 0 : gas / 4, i); for (let i = 0; i < 6; i++) v.setBrake(quieta ? 900 : k.mano && i > 1 ? 1500 : freno, i); v.setSteeringValue(this.giro, 0); v.setSteeringValue(this.giro, 1);
    // El agua: dos resortes (a lo largo y a lo ancho) que reciben la aceleración del camión y le regresan la fuerza.
    if (d > 0) {
      const h = 1 / 120, pasos = Math.max(1, Math.round(d / h)); const dv = new F.Vec3((b.velocity.x - this.ant.x) / d, (b.velocity.y - this.ant.y) / d + G, (b.velocity.z - this.ant.z) / d), a = b.vectorToLocalFrame(dv); this.ant.copy(b.velocity); const ax = T.MathUtils.clamp(a.x, -12, 12), az = T.MathUtils.clamp(a.z, -12, 12), z1 = this.mamparas ? 0.09 : 0.035;
      for (let i = 0; i < pasos; i++) { this.vx += (-ax - this.wx ** 2 * this.sx - 2 * z1 * this.wx * this.vx) * h; this.sx += this.vx * h; this.vz += (-az - this.wz ** 2 * this.sz - 0.12 * this.wz * this.vz) * h; this.sz += this.vz * h; }
      const lx = this.Lx * 0.3, lz = RZ * 0.6; if (Math.abs(this.sx) > lx) { this.sx = Math.sign(this.sx) * lx; this.vx *= -0.25; } if (Math.abs(this.sz) > lz) { this.sz = Math.sign(this.sz) * lz; this.vz *= -0.25; }
      const f = new F.Vec3(this.mx * this.wx ** 2 * this.sx, 0, this.mz * this.wz ** 2 * this.sz), p = new F.Vec3(-1.4, 0.95, 0); b.applyLocalForce(f, p);
      const fuerte = Math.max(Math.abs(this.sx) / lx, Math.abs(this.sz) / lz); this.oleaje = fuerte; if (fuerte > 0.93 && this.carga > 0.3 && this.arranco && !this.fin) { const l = Math.min(26 * d * this.carga, this.carga * 10); this.derrame += l * 4; this.llenar(this.carga - (l * 4) / CAP); if (Math.random() < 0.5) this.gotas.saltar([-3.1, -1.4, 0.3][Math.floor(Math.random() * 3)], CY + RY + 0.3, 0, 5, 3, 1.2); }
    }
    this.w.step(1 / 60, d, 4);
    this.camion.position.copy(b.position); this.camion.quaternion.copy(b.quaternion); this.camion.translateY(-1);
    for (let i = 0; i < 6; i++) v.updateWheelTransform(i);
    if (this.llantas) for (const m of this.llantas) { const i = v.wheelInfos.reduce((a, w, n) => { const c = w.chassisConnectionPointLocal, e = v.wheelInfos[a].chassisConnectionPointLocal, q = m.o ??= m.position.clone(); return Math.hypot(c.x - q.x, c.z - q.z) < Math.hypot(e.x - q.x, e.z - q.z) ? n : a; }, 0), w = v.wheelInfos[i]; m.position.y = 1 + w.chassisConnectionPointLocal.y - w.suspensionLength + 0.02; m.rotation.set(0, i < 2 ? this.giro : 0, 0); m.rotateZ(-w.rotation * -1 * -1); }
    const nivel = -RY + 2 * RY * this.carga; for (const m of this.agua.children) if (m.material.u) { const u = m.material.u; u.nivel.value = Math.min(nivel, RY * 0.97); u.vaiven.value = T.MathUtils.clamp(this.sx * this.wx ** 2 / G, -0.6, 0.6); u.lado.value = T.MathUtils.clamp(this.sz * this.wz ** 2 / G, -0.6, 0.6); u.tiempo.value = t; u.fuerza.value = 0.012 + Math.min(Math.abs(this.vx) + Math.abs(this.vz), 2) * 0.03; m.visible = this.carga > 0.01; }
    if (this.nConos) { const n = { cono: 0, tambo: 0, garrafon: 0 }, c = { cono: this.nConos, tambo: this.nTambos, garrafon: this.nGarra }; for (const x of this.obst) { if (n[x.tipo] >= c[x.tipo].n) continue; this.q.copy(x.quaternion); this.v.set(0, -x.alto, 0).applyQuaternion(this.q); c[x.tipo].poner(n[x.tipo]++, x.position.x + this.v.x, x.position.y + this.v.y, x.position.z + this.v.z, this.q); } for (const k2 in c) { c[k2].usa(n[k2]); c[k2].listo(); } }
    if (this.lluvia.visible) { this.lp.forEach((p, i) => { p[1] -= d * 17; if (p[1] < 0) p[1] += 16; this.o.position.set(b.position.x + p[0], p[1], b.position.z + p[2]); this.o.rotation.set(0, 0, 0.06); this.o.scale.setScalar(1); this.o.updateMatrix(); this.lluvia.setMatrixAt(i, this.o.matrix); }); this.lluvia.instanceMatrix.needsUpdate = true; }
    this.vida.andar(d, t); this.gotas.paso(d); this.mirar(d); (this.ruido ??= new Ruido(this)).paso(d, t); if ((this.cuenta = (this.cuenta ?? 0) + d) > 0.35) { this.cuenta = 0; this.acomodar(); }
    this.sombras(b.position); this.cielo.position.set(b.position.x, -4, b.position.z);
    if (this.letra) this.letra.visible = this.letra.position.distanceTo(this.e.c.position) > 13;
    for (const z of this.zonas.children) if (z.isMesh) z.material.opacity = 0.2 + 0.12 * Math.sin(t * 4);
    this.juez(d, kmh, vel);
  }
  juez(d, kmh) {
    const m = this.mision, b = this.b; if (this.fin) return; if (this.arranco) this.tiempo += d; this.max = Math.max(this.max, kmh);
    const p = m.puntos?.[this.n] ?? this.puntoLibre; let aviso = "";
    if (p) { const cerca = Math.hypot(b.position.x - p.x, b.position.z - p.z) < (p.alto ? 4.2 : 5); if (cerca && !p.alto) { this.n++; this.zona(); } else if (cerca && p.alto) { if (kmh < 1.5) { this.para += d; aviso = `Descargando… ${Math.min(Math.round((this.para / 2.4) * 100), 100)}%`; if (p.l) this.llenar(this.carga - (p.l / CAP) * (d / 2.4)); if (this.para > 2.4 && p.extra) { this.para = 0; entregada(this.vida); if (this.carga < 0.15) this.llenar(1); this.avisos.entrega?.(); this.zona(); } else if (this.para > 2.4) { this.para = 0; this.n++; this.avisos.entrega?.(); if (p.l) this.vida.habla.alguien("entrega", { cada: 1, urge: true, cerca: 40, gesto: "saluda" }); this.zona(); } } else aviso = "Frena con suavidad"; } else this.para = 0; }
    const tirados = this.obst.filter((x) => Math.hypot(x.position.x - x.inicio[0], x.position.z - x.inicio[2]) > 0.5 || x.position.y < x.inicio[1] - 0.12).length; this.tirados = tirados;
    const falla = m.derrame != null && this.derrame > m.derrame ? `Se derramaron más de ${m.derrame} litros.` : m.golpes != null && Math.max(this.golpes, tirados) > m.golpes ? "Tocaste un obstáculo." : m.tiempo && this.tiempo > m.tiempo ? "Se acabó el tiempo." : b.position.y < -1 || (b.quaternion.vmult(new F.Vec3(0, 1, 0)).y < 0.35) ? "La pipa se volteó." : null;
    const gano = m.tirar ? tirados >= m.tirar : m.puntos && this.n >= m.puntos.length;
    if (falla || gano) { this.fin = { gano: !falla, texto: falla ?? "Misión cumplida", tiempo: this.tiempo, derrame: this.derrame, golpes: tirados, max: this.max }; this.avisos.fin?.(this.fin); }
    this.avisos.tablero?.({ kmh, litros: this.carga * CAP, derrame: this.derrame, oleaje: this.carga > 0.02 ? this.oleaje ?? 0 : 0, tiempo: this.tiempo, tirados, aviso, punto: p, pos: b.position, giro: Math.atan2(-2 * (b.quaternion.x * b.quaternion.z - b.quaternion.w * b.quaternion.y), 1 - 2 * (b.quaternion.y ** 2 + b.quaternion.z ** 2)) });
  }
  // La luz avanza en pasos de un punto de la sombra: así los bordes no tiemblan al manejar.
  sombras(p) {
    const { sol } = this.e, k = 48 / sol.shadow.mapSize.x, L = this.dirSol, A = (this.ejeA ??= new T.Vector3()).set(0, 1, 0).cross(L).normalize(), B = (this.ejeB ??= new T.Vector3()).copy(L).cross(A), t = sol.target.position, a = p.x * A.x + p.y * A.y + p.z * A.z, b = p.x * B.x + p.y * B.y + p.z * B.z, c = p.x * L.x + p.y * L.y + p.z * L.z;
    t.set(0, 0, 0).addScaledVector(A, Math.round(a / k) * k).addScaledVector(B, Math.round(b / k) * k).addScaledVector(L, c); sol.position.copy(L).multiplyScalar(45).add(t);
    // En celulares la sombra se calcula un cuadro sí y otro no.
    if (this.movil ??= matchMedia("(pointer: coarse)").matches) { sol.shadow.autoUpdate = false; if ((this.par = !this.par)) sol.shadow.needsUpdate = true; }
  }
  // La cámara nunca se mete en una casa: se acerca o sube por la calle.
  despeja(v, b) { const libre = (x, z) => { if (x < -5 || z < -5 || x > N * CELDA + 5 || z > N * CELDA + 5) return x > -8 && z > -8 && x < N * CELDA + 8 && z < N * CELDA + 8; const u = Math.max(Math.abs((((x % CELDA) + CELDA) % CELDA) - MED), Math.abs((((z % CELDA) + CELDA) % CELDA) - MED)); return u > 14.9; }; if (v.y > 9 || libre(v.x, v.z)) return; const x = v.x, z = v.z, y = v.y; let k = 1; while (k > 0.15 && !libre(b.x + (x - b.x) * k, b.z + (z - b.z) * k)) k -= 0.04; v.set(b.x + (x - b.x) * k, y + (1 - k) * 4.5, b.z + (z - b.z) * k); }
  mirar(d) {
    const { c } = this.e, b = this.b, ang = this.e.c.aspect < 0.9 ? 1.35 : 1, q = this.q.copy(b.quaternion), p = [[-14 * ang, 4.6 * ang, 0, 7, 2.2, 0], [3.2, 2.7, -0.1, 14, 1.5, 0], [-1, 2.5, -8.2 * ang, -0.6, 1.6, 0], [-9, 30, 0, 3, 0, 0]][this.camara]; this.v.set(p[0], p[1], p[2]); this.camara === 1 || this.camara === 2 ? this.v.applyQuaternion(q) : (this.giroY = new T.Vector3(1, 0, 0).applyQuaternion(q), this.giroY.y = 0, this.giroY.normalize(), this.v.set(this.giroY.x * p[0], p[1], this.giroY.z * p[0])); this.v.add(b.position); if (this.camara !== 1 && this.camara !== 3) this.despeja(this.v, b.position); this.camara === 1 ? this.ojo.copy(this.v) : this.ojo.lerp(this.v, Math.min(d * (this.camara === 2 ? 8 : 3.4), 1)); if (this.camara !== 1 && this.camara !== 3) this.despeja(this.ojo, b.position); c.position.copy(this.ojo); this.v.set(p[3], p[4], p[5]).applyQuaternion(q).add(b.position); const quien = this.vida.charla, cine = quien && quien.vel < 0.5 && quien.hace === "contigo" ? 1 : 0; this.cine = (this.cine ?? 0) + (cine - (this.cine ?? 0)) * (cine ? Math.min(d * 2.6, 1) : Math.min(d * 5, 1)); if (cine) { const f = quien.rumbo + 0.62 * (quien.ladoCam ??= this.vida.ladoLibre(quien)), h = quien.m.cadera.y * 1.78 * quien.k, l = c.aspect < 0.9 ? 1.75 : 1.45; (this.oc ??= new T.Vector3()).set(quien.x + Math.cos(f) * l, quien.g.position.y + h + 0.04, quien.z - Math.sin(f) * l); (this.vc ??= new T.Vector3()).set(quien.x, quien.g.position.y + h * (c.aspect < 0.9 ? 0.93 : 0.95), quien.z); } if (this.brillo) this.e.r.toneMappingExposure = this.brillo * (1 + this.cine * 0.28); if (this.cine > 0.01 && this.oc) { const k = this.cine * this.cine * (3 - 2 * this.cine); c.position.lerp(this.oc, k); this.v.lerp(this.vc, k); } c.lookAt(this.v); this.camion.visible = this.camara !== 1;
  }
  quitar() { this.ruido?.parar(); this.vida.quitar(); this.e.quitar(); }
}
