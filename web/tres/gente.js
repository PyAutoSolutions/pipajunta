// Los vecinos: cuerpos con esqueleto, movimientos capturados de personas reales y decisiones propias.
import { modeloDe } from "../aparato.js";
import { T } from "./base.js";
import { DIALOGOS, DIALOGOS_NINOS, frase } from "./platica.js";

export const CELDA = 44, N = 5, MED = 22, ACERA = 15.35;
export const az = (a = 1, b = 0) => b + Math.random() * (a - b), de = (l) => l[Math.floor(Math.random() * l.length)], mod = (a, n) => ((a % n) + n) % n, fija = T.MathUtils.clamp;
export const ROPA = ["#B0245F", "#1F78A8", "#E9E6DC", "#C98518", "#2C7A4B", "#A8322A", "#5A4590", "#37474F", "#CF6F4A", "#7FB3CC", "#22303A", "#8B2F3A"];
const PANT = ["#2A4468", "#3B4552", "#5C4936", "#1E2A38", "#6E7480", "#43344A"], TONO = [1.18, 1.32, 1.45, 1.6, 1.28];
const NOMBRES = { ana: ["Lupita", "Daniela", "Karla", "Mariana"], luis: ["Beto", "Iván", "Toño", "Memo"], don: ["don Chema", "don Chuy", "don Rafa"], dona: ["doña Lety", "doña Mago", "doña Queta"], nino: ["Santi", "Leo", "Emi"], nina: ["Sofi", "Vale", "Ximena"] };

let vecinos;
export const traerVecinos = () => (vecinos ??= modeloDe(new URL("../fotos/vecinos.glb", import.meta.url).href).then((u) => new T.GLTFLoader().loadAsync(u)).then(async (g) => { await Promise.all(QUIENES.flatMap((n) => [foto(g, n, "c"), foto(g, n, "n")])); return preparar(g); }).catch((e) => { vecinos = null; throw e; }));
const QUIENES = ["ana", "luis", "don", "dona", "nino", "nina", "perro", "gato", "burro", "gallina", "paloma"];
// El color y el relieve de cada cuerpo vienen en fotos aparte. En celulares con poca memoria se achican.
const CHICO = matchMedia("(pointer: coarse)").matches && (navigator.deviceMemory ?? 4) < 8;
async function foto(g, n, k) { const i = new Image(); i.src = new URL(`../fotos/v-${n}-${k}.webp`, import.meta.url).href; await i.decode(); let im = i; if (CHICO && i.width > 1024) try { im = await createImageBitmap(i, { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: "high", premultiplyAlpha: "none" }); } catch { /* se queda la grande */ } const t = new T.Texture(im); t.flipY = false; t.colorSpace = k === "c" ? T.SRGBColorSpace : ""; t.anisotropy = 4; t.needsUpdate = true; g.scene.traverse((m) => { if (m.isMesh && m.name.startsWith(`${n}_`) && (n in NOMBRES ? k === "c" || !/_ojo/.test(m.name) : !/_ojo/.test(m.name))) { m.material[k === "c" ? "map" : "normalMap"] = t; m.material.needsUpdate = true; } }); }

// Cada cuerpo recibe los mismos movimientos, ajustados a la altura de su cadera.
function preparar(g) {
  const o = {}, H = g.scene.userData.cadera; g.scene.updateMatrixWorld(true);
  for (const r of [...g.scene.children]) {
    if (/_lejos$/.test(r.name)) continue; const m = { raiz: r, lejos: {}, clips: {} }, c = r.getObjectByName(`${r.name}_Hips`);
    r.traverse((x) => { if (!x.isSkinnedMesh) return; m.lejos[x.name] = g.scene.getObjectByName(`${x.name}_lejos`)?.geometry ?? x.geometry; materialDe(x); });
    if (c) { m.cadera = c.position.clone(); const k = c.position.y / H[1]; for (const a of g.animations) { const b = a.tracks[0].name.split("_")[0], pistas = a.tracks.map((q) => { const n = q.clone(); n.name = q.name.replace(`${b}_`, `${r.name}_`); if (/position$/.test(n.name)) for (let i = 0; i < n.values.length; i += 3) for (let e = 0; e < 3; e++) n.values[i + e] = c.position.getComponent(e) + (n.values[i + e] - H[e]) * k; return n; }); m.clips[a.name] = new T.AnimationClip(a.name, a.duration, pistas); m.clips[a.name].paso = (g.scene.userData.vel[a.name] ?? 0) * k; } }
    o[r.name] = m;
  }
  return o;
}
const ESTAMPADO = `
  float d1 = 0.; vec3 e = vTela;
  if (estampa == 1.) d1 = step(.5, fract(e.y * 14.));
  else if (estampa == 2.) d1 = .5 * step(.62, fract(e.y * 11.)) + .5 * step(.62, fract((e.x + e.z * .35) * 11.));
  else if (estampa == 3.) { vec2 q = vec2(e.x + e.z * .4, e.y) * 17.; q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q) - .5; float a = atan(f.y, f.x); d1 = 1. - smoothstep(.2, .25, length(f) * (1.15 - .28 * cos(a * 5.))); }
  else if (estampa == 4.) d1 = smoothstep(.0, .01, e.y - franja) * smoothstep(.0, .01, franja + .09 - e.y);
  else if (estampa == 5.) { vec2 q = vec2(e.x + e.z, e.y) * 420.; d1 = .22 * (sin(q.x) * sin(q.y) * .5 + .5) + .35 * smoothstep(.1, .0, abs(abs(e.x) - .1)) ; }
  diffuseColor.rgb *= mix(vec3(1.), otro, d1);`;
function materialDe(x) {
  const m = x.material, n = x.name.split("_")[1]; x.castShadow = x.receiveShadow = true; x.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.5); m.envMapIntensity = 0.55;
  if (n === "piel") { m.roughness = 0.52; m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", "float orilla = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.); outgoingLight += diffuseColor.rgb * vec3(.34, .11, .06) * orilla;\n#include <opaque_fragment>"); }; m.customProgramCacheKey = () => "piel"; }
  // El mandil siempre queda por encima de la falda, aunque se agache.
  else if (x.name === "dona_extra") { m.side = T.DoubleSide; m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nmvPosition.xyz *= 1. - .055 / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;"); }; m.customProgramCacheKey = () => "mandil"; }
  // El cabello no se deshace de lejos.
  else if (n === "pelo" && x.name.split("_")[0] in NOMBRES) { m.alphaTest = 0.42; m.side = T.DoubleSide; m.roughness = 0.5; m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <alphatest_fragment>", "{ vec2 q = vMapUv * vec2(textureSize(map, 0)); float l = .5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q)))); diffuseColor.a *= 1. + max(l, 0.) * .45; }\n#include <alphatest_fragment>"); }; m.customProgramCacheKey = () => "cabello"; }
}
function tela(base, color, estampa, otro, franja, encima = false) {
  const m = base.clone(); m.color.set(color); m.roughness = 0.92; m.envMapIntensity = 0.4; m.side = T.DoubleSide; m.propia = true; const u = { estampa: { value: estampa }, otro: { value: new T.Color(otro) }, franja: { value: franja } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); if (encima) s.vertexShader = s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nmvPosition.xyz *= 1. - .014 / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;"); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vTela;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTela = position;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTela; uniform float estampa, franja; uniform vec3 otro;").replace("#include <map_fragment>", `#include <map_fragment>\n${ESTAMPADO}`); }; m.customProgramCacheKey = () => (encima ? "tela-encima" : "tela"); return m;
}

// El recorrido de una banqueta: s va de 0 a 4 alrededor de la manzana.
export function lugar(i, j, s, r = ACERA) { const k = Math.floor(mod(s, 4)), f = (mod(s, 4) - k) * 2 - 1, x = i * CELDA + MED, z = j * CELDA + MED; return [[x + f * r, z - r], [x + r, z + f * r], [x - f * r, z + r], [x - r, z - f * r]][k]; }
export function sDe(i, j, x, z) { const a = x - i * CELDA - MED, b = z - j * CELDA - MED, r = Math.max(Math.abs(a), Math.abs(b), 1), [k, f] = Math.abs(b) >= Math.abs(a) ? (b < 0 ? [0, a / r] : [2, -a / r]) : a > 0 ? [1, b / r] : [3, -b / r]; return mod(k + (f + 1) / 2, 4); }
export const manzana = (x, z) => [fija(Math.floor(x / CELDA), 0, N - 1), fija(Math.floor(z / CELDA), 0, N - 1)];

// Nada atraviesa las casas: lo que se meta a la manzana vuelve a la banqueta.
export function afuera(o, r = 14.5) { const i = Math.floor(o.x / CELDA), j = Math.floor(o.z / CELDA), a = o.x - i * CELDA - MED, b = o.z - j * CELDA - MED; if (i < 0 || j < 0 || i >= N || j >= N || Math.max(Math.abs(a), Math.abs(b)) >= r) return false; if (Math.abs(a) > Math.abs(b)) o.x += (Math.sign(a) || 1) * r - a; else o.z += (Math.sign(b) || 1) * r - b; return true; }
const enCalle = (p) => { const r = (a) => Math.abs(a - Math.floor(a / CELDA) * CELDA - MED); return Math.max(r(p.x), r(p.z)) > 16.5; };
// Cuánto tarda en contestar: lo que dura la frase de quien habla.
const t2 = (c) => 0.5 + (c.l[c.i - 1]?.length ?? 10) * 0.065;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), a1 = V(), a2 = V(), a3 = V(), a4 = V(), ARRIBA = V(0, 1, 0), LADO = V(1, 0, 0);
const giroDe = (b, raiz, q) => { const l = []; for (let o = b; o && o !== raiz; o = o.parent) l.push(o); q.identity(); while (l.length) q.multiply(l.pop().quaternion); return q; };
// Dobla brazo o pierna para que la punta llegue a un lugar. Todo en el espacio del cuerpo.
function alcanza(raiz, hombro, codo, mano, meta, polo) {
  raiz.updateWorldMatrix(true, true); const inv = new T.Matrix4().copy(raiz.matrixWorld).invert(), p = a1.setFromMatrixPosition(hombro.matrixWorld).applyMatrix4(inv).clone(), u = codo.position.length(), w = mano.position.length(), d = a2.copy(meta).sub(p), l = fija(d.length(), Math.abs(u - w) + 0.01, u + w - 0.004); d.normalize();
  const x = (u * u - w * w + l * l) / (2 * l), h = Math.sqrt(Math.max(u * u - x * x, 0)), n = a3.copy(polo).addScaledVector(d, -polo.dot(d)).normalize(), e = V().copy(p).addScaledVector(d, x).addScaledVector(n, h), fin = V().copy(p).addScaledVector(d, l);
  q1.setFromUnitVectors(a4.copy(codo.position).normalize(), V().copy(e).sub(p).normalize()); giroDe(hombro.parent, raiz, q2).invert(); hombro.quaternion.copy(q2).multiply(q1); q3.setFromUnitVectors(a4.copy(mano.position).normalize(), V().copy(fin).sub(e).normalize()); codo.quaternion.copy(q1).invert().multiply(q3); mano.quaternion.identity();
}
const barro = new T.MeshStandardMaterial({ color: "#d8b25a", roughness: 0.95 }), palo = new T.MeshStandardMaterial({ color: "#7a5230", roughness: 0.7 }), vaso = new T.MeshStandardMaterial({ color: "#2f86b5", roughness: 0.25 });

export class Persona {
  constructor(v, o = {}) {
    this.v = v; const moldes = v.vecinos, tipo = (this.tipo = o.tipo ?? de(["ana", "ana", "luis", "luis", "don", "dona"])), m = (this.m = moldes[tipo]); this.nino = tipo === "nino" || tipo === "nina"; this.mayor = tipo === "don" || tipo === "dona"; this.mujer = tipo === "ana" || tipo === "dona" || tipo === "nina"; this.nombre = de(NOMBRES[tipo]); this.vozId = o.voz ?? tipo + (Math.random() < 0.5 ? 1 : 2);
    this.k = az(1.05, 0.95); this.g = T.clonar(m.raiz); this.g.scale.setScalar(this.k); this.mallas = []; this.b = {}; const tono = de(TONO), top = de(ROPA), est = { ana: [0, 3, 1], luis: [0, 4, 1], don: [2, 0, 5], dona: [3, 0], nino: [1, 4, 0], nina: [3, 1, 0] }[tipo], claro = new T.Color(top).getHSL({}).l > 0.55;
    this.g.traverse((x) => { if (x.isBone) this.b[x.name.slice(tipo.length + 1)] = x; if (!x.isSkinnedMesh) return; this.mallas.push(x); x.cerca = x.geometry; x.boundingSphere = new T.Sphere(V(0, 0.9, 0), 1.5); const n = x.name.split("_")[1]; if (n === "ropa") x.material = tela(x.material, top, de(est), claro ? "#7d93a8" : "#f3e7cf", 1.12 * (m.cadera.y / 0.92), true); else if (n === "pantalon") x.material = tela(x.material, tipo === "nina" ? de(ROPA) : de(PANT), tipo === "don" || tipo === "dona" ? 0 : 5, "#ffffff", 0); else if (n === "piel") { const c = x.material; x.material = c.clone(); x.material.onBeforeCompile = c.onBeforeCompile; x.material.customProgramCacheKey = c.customProgramCacheKey; x.material.color.setRGB(tono, tono * 0.985, tono * 0.96); x.material.propia = true; this.cara = x; } });
    this.mix = new T.AnimationMixer(this.g); this.acc = {}; this.rumbo = this.meta = az(6.28); this.vel = 0; this.r = az(16, 14.9); this.paso = this.nino ? az(1.3, 1) : this.mayor ? az(0.95, 0.65) : az(1.35, 1); this.hace = "camina"; this.t = az(9, 3); this.deuda = az(0.1); this.ojo = az(4); this.habla = 0; this.mira = 0; this.mx = this.my = 0; this.ganas = az(20, 4); this.x = this.z = this.i = this.j = this.s = 0; this.dir = 1; v.s.add(this.g); this.pon("espera", 1, 0);
  }
  // ---------- cuerpo ----------
  pon(n, ritmo = 1, mezcla = 0.3) {
    const a = (this.acc[n] ??= this.mix.clipAction(this.m.clips[n])); a.timeScale = ritmo; if (this.act === n) return; const b = this.acc[this.act]; a.reset(); a.timeScale = ritmo; if (!/camin|corr|paseo|lento/.test(n)) a.time = az(a.getClip().duration); else if (b && /camin|corr|paseo|lento/.test(this.act)) a.time = (b.time / b.getClip().duration) * a.getClip().duration; a.play(); if (b && mezcla) a.crossFadeFrom(b, mezcla, false); else b?.stop(); this.act = n;
  }
  gesto(n, seg = 2.2) { this.ges = n; this.tg = seg; }
  dice(t, seg, urge) { if (!t) return false; return this.v.habla.di(this, t, seg, urge); }
  poner(i, j, s) { this.i = i; this.j = j; this.s = mod(s, 4); this.dir = Math.random() < 0.5 ? 1 : -1; [this.x, this.z] = lugar(i, j, s, this.r); this.cruza = this.huye = this.plan = this.con = null; this.hace = "camina"; this.vel = 0; }
  mirarA(x, z) { this.meta = Math.atan2(-(z - this.z), x - this.x); }
  quieto(d, x, z) { if (x != null) this.mirarA(x, z); return 0; }
  // ---------- decisiones ----------
  decide() {
    const { v } = this; this.t = az(14, 7); this.hace = "camina"; this.plan = null; const q = Math.random(); if (this.nino && q > 0.3) { if (Math.random() < 0.35) this.paso = az(2.8, 1.1); return; }
    if (v.m.llueve && q < 0.75) { this.plan = { s: this.s + az(0.25, -0.25), r: 14.55, corre: true, luego: "techo" }; return; }
    const amigo = q < 0.3 && v.personas.find((p) => p !== this && p.libre && p.i === this.i && p.j === this.j && Math.hypot(p.x - this.x, p.z - this.z) < 16 && p.nino === this.nino && p.vozId !== this.vozId); if (this.nino && !amigo) return; if (amigo) { this.con = amigo; amigo.con = this; this.charla = amigo.charla = { l: de(this.nino ? DIALOGOS_NINOS : DIALOGOS), i: 0 }; for (const p of [this, amigo]) { p.hace = "platica"; p.t = az(22, 13); p.plan = null; } this.turno = true; return; }
    if (q < 0.5) { const c = v.coches.find((x) => x.aparcado && !x.conductor && !x.dueno && Math.hypot(x.x - this.x, x.z - this.z) < 38); if (c && !this.burro) { c.dueno = this; this.plan = { coche: c }; return; } }
    if (q < 0.6 && this.mayor && !this.burro) { this.plan = { s: this.s + az(0.2, -0.2), r: 14.8, luego: "barre" }; return; }
    if (q < 0.68) { this.hace = "bebe"; this.t = az(7, 5); return; }
    if (q < 0.75) { this.hace = "espera"; this.t = az(7, 3); return; }
    if (q < 0.82) this.dir *= -1;
  }
  get libre() { return !this.fijo && !this.cruza && !this.huye && !this.con && !this.conduce && !this.plan && this.hace === "camina"; }
  suelta() { this.charla = null; if (this.con) { const o = this.con; this.con = null; if (o.con === this) { o.con = null; o.hace = "camina"; o.t = az(9, 4); } } if (this.plan?.coche) this.plan.coche.dueno = null; this.plan = null; this.hace = "camina"; this.t = az(9, 4); }
  // Solo cruza si ni la pipa ni los coches llegan antes que él.
  haypaso(x, z) { const { m, coches } = this.v, w = 11 / (this.paso * 1.2) + 1, l = [[m.b.position.x, m.b.position.z, m.b.velocity.x, m.b.velocity.z, 4.5], ...coches.filter((c) => !c.aparcado).map((c) => [c.x, c.z, Math.cos(c.r) * c.vel, -Math.sin(c.r) * c.vel, 2])], cx = (this.x + x) / 2, cz = (this.z + z) / 2; return l.every(([a, b, u, w2, r]) => { const dx = cx - a, dz = cz - b, v2 = u * u + w2 * w2; if (Math.hypot(dx, dz) < r + 4) return false; if (v2 < 0.6) return true; const t = (dx * u + dz * w2) / v2; return t < -1 || t > w || Math.hypot(dx - u * t, dz - w2 * t) > 6; }); }
  cruzar() {
    const lx = this.x - this.i * CELDA - MED, lz = this.z - this.j * CELDA - MED, por = Math.random() < 0.5, a = this.i + (por ? Math.sign(lx) : 0), b = this.j + (por ? 0 : Math.sign(lz)); if (a < 0 || b < 0 || a >= N || b >= N) return false;
    const x = por ? a * CELDA + MED - lx : this.x, z = por ? this.z : b * CELDA + MED - lz; this.cruza = { x, z, i: a, j: b, espera: true, t: 0 }; return true;
  }
  // Se acerca a la ventana de la pipa a platicar contigo.
  contigo() { if (this.con) this.suelta(); this.plan = null; this.cruza = null; this.hace = "contigo"; this.t = 60; }
  // ---------- cada cuadro ----------
  andar(d, t) {
    const v = this.v, b = v.m.b, P = b.position, U = b.velocity, dx = P.x - this.x, dz = P.z - this.z, lejos = Math.hypot(dx, dz), rap = Math.hypot(U.x, U.z), kmh = rap * 3.6; let va = 0, tx = null, tz = null; this.t -= d; this.ganas -= d; this.lejos = lejos;
    // ¿La pipa viene hacia aquí? Se quita a tiempo.
    if (rap > 1.6 && !this.huye && lejos < 26) { const c = -(dx * U.x + dz * U.z) / (rap * rap), ex = -dx - U.x * c, ez = -dz - U.z * c, e = Math.hypot(ex, ez); if (c > 0 && c < 1.5 && e < 2.1) { const k = e > 0.15 ? 1 / e : 0, nx = k ? ex * k : -U.z / rap, nz = k ? ez * k : U.x / rap; this.huye = { x: nx, z: nz, t: 1 }; if (this.con) this.suelta(); v.susto(this, kmh); } }
    if (this.huye) { this.huye.t -= d; va = 4.8; tx = this.x + this.huye.x * 3; tz = this.z + this.huye.z * 3; if (this.huye.t < 0) { this.huye = null; if (!this.cruza) [this.i, this.j] = manzana(this.x, this.z), (this.s = sDe(this.i, this.j, this.x, this.z)); if (kmh > 3 || lejos < 12) { this.gesto("avisa", 2.4); this.mirarA(P.x, P.z); this.tg0 = true; } } }
    else if (this.cruza) {
      const c = this.cruza; if (c.espera) { c.t += d; this.mirarA(c.x, c.z); this.my = Math.sin(c.t * 2.4) * 0.9; if (c.t > 1.1 && this.haypaso(c.x, c.z)) c.espera = false; else if (c.t > 14) this.cruza = null; }
      else { va = rap > 2 && lejos < 5 + kmh * 0.42 ? 4.6 : this.paso * 1.25; tx = c.x; tz = c.z; if (Math.hypot(c.x - this.x, c.z - this.z) < 0.35) { this.cruza = null; this.i = c.i ?? this.i; this.j = c.j ?? this.j; this.s = c.s ?? sDe(this.i, this.j, this.x, this.z); } if (c.vel) va = c.vel; }
    } else if (this.hace === "contigo") {
      const w = v.ventana(this), l = Math.hypot(w[0] - this.x, w[1] - this.z); if (l > 0.5 && kmh < 6) { va = l > 4 ? 2.6 : 1.25; [tx, tz] = w; } else this.mirarA(P.x + Math.cos(v.rumbo) * 2.8, P.z - Math.sin(v.rumbo) * 2.8); if (this.t < 0) this.hace = "camina";
    } else if (this.hace === "platica" && this.con) {
      const o = this.con, l = Math.hypot(o.x - this.x, o.z - this.z); if (l > 1.25) { va = l > 5 ? this.paso * 1.3 : this.paso; tx = o.x; tz = o.z; } else { this.mirarA(o.x, o.z); if (this.turno && this.habla <= 0 && this.ganas < 0) { this.ganas = az(7, 4); this.turno = false; o.turno = true; o.ganas = az(3.4, 2.4); this.gesto(de(["platica", "platica2", "hombros", "rie"]), az(3.4, 2.4)); const c = this.charla ?? { l: [], i: 0 }; if (c.i >= c.l.length) { c.l = de(this.nino ? DIALOGOS_NINOS : DIALOGOS); c.i = 0; o.ganas = az(6, 4); this.ganas = az(9, 6); } else { const t = c.l[c.i++]; this.boca = 0.4 + t.length * 0.06; if (lejos < 30) this.dice(t, 1.4 + t.length * 0.06, "platica"); } this.ganas = Math.max(this.ganas, 0.9 + t2(c) ); o.ganas = Math.min(o.ganas, 0.4 + t2(c)); } } if (this.t < 0) this.suelta();
    } else if (this.plan) {
      const p = this.plan; if (p.coche) { const c = p.coche, a = Math.hypot(c.x - this.x, c.z - this.z), [qx, qz] = c.puerta(); va = this.paso * 1.2; tx = qx; tz = qz; if (Math.hypot(qx - this.x, qz - this.z) < 0.4) { this.plan = null; c.sube(this); return; } if (!c.aparcado || a > 45) this.suelta(); }
      else { const [x, z] = lugar(this.i, this.j, p.s, p.r); va = p.corre ? 3 : this.paso; tx = x; tz = z; if (Math.hypot(x - this.x, z - this.z) < 0.35) { this.hace = p.luego; this.t = p.luego === "barre" ? az(24, 12) : az(14, 8); this.plan = null; const [a, c] = lugar(this.i, this.j, p.s, 18); this.mirarA(a, c); } }
    } else if (this.hace === "camina") {
      va = this.paso; const q = Math.floor(this.s), s = this.s + this.dir * 0.055; [tx, tz] = lugar(this.i, this.j, s, this.r); this.s = sDe(this.i, this.j, this.x, this.z); if (Math.floor(this.s) !== q && Math.random() < 0.45) this.cruzar(); if (this.t < 0 && !this.fijo) this.decide();
    } else if (this.t < 0 && !this.fijo) { this.hace = "camina"; this.t = az(12, 5); }
    // Saluda o comenta si la pipa va despacio y cerca.
    if (lejos < 10 && kmh < 16 && this.ganas < 0 && !this.huye && !this.cruza && this.hace !== "contigo" && !this.fijo && !this.con) { this.ganas = az(40, 22); if (Math.random() < 0.6) { this.gesto(Math.random() < 0.7 ? "saluda" : "espera2", 2.4); this.mirarA(P.x, P.z); this.alto = 2.4; v.habla.ambiente(this); } } if ((this.alto = (this.alto ?? 0) - d) > 0 && !this.huye && !this.cruza) va = 0;
    if (this.tg0 && this.ges && !this.huye) va = 0; else this.tg0 = false;
    // Camina hacia su meta esquivando gente, postes y bancas.
    if (tx != null && va) {
      let ux = tx - this.x, uz = tz - this.z; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; let fx = 0, fz = 0; const esquiva = (x, z, r, f) => { const ax = this.x - x, az2 = this.z - z, e = Math.hypot(ax, az2); if (e > r || e < 0.01) return; const w = ((r - e) / r) * f, lado = Math.sign(ux * az2 - uz * ax) || 1; fx += (ax / e) * w - uz * lado * w * 0.8; fz += (az2 / e) * w + ux * lado * w * 0.8; };
      for (const p of v.personas) if (p !== this && p !== this.con && !p.conduce && Math.abs(p.x - this.x) < 1.3) esquiva(p.x, p.z, 1.15, 1.5); for (const [x, z, r] of v.estorbos(this)) esquiva(x, z, r, 1.9); ux += fx; uz += fz; const k = Math.hypot(ux, uz) || 1; this.meta = Math.atan2(-uz / k, ux / k); this.vel += (va - this.vel) * Math.min(d * 5, 1); const g = Math.min(this.vel * d, l); this.x += (ux / k) * g; this.z += (uz / k) * g;
    } else this.vel += (0 - this.vel) * Math.min(d * 9, 1);
    // Nadie queda debajo de la pipa.
    { const c = Math.cos(v.rumbo), s = -Math.sin(v.rumbo), a = -dx * c - dz * s, l = dx * s - dz * c; if (a > -4.7 && a < 4.5 && Math.abs(l) < 1.55 && Math.abs(P.y - 1) < 2.5) { const e = (1.55 - Math.abs(l)) * (Math.sign(l) || 1); this.x -= s * e; this.z += c * e; } }
    afuera(this); if (!this.cruza && !this.huye && !this.fijo && !this.plan?.coche && this.hace !== "contigo" && enCalle(this)) { [this.i, this.j] = manzana(this.x, this.z); const s = sDe(this.i, this.j, this.x, this.z), [x, z] = lugar(this.i, this.j, s, this.r); this.cruza = { x, z, s }; }
    let a = this.meta - this.rumbo; a = Math.atan2(Math.sin(a), Math.cos(a)); this.rumbo += a * Math.min(d * (this.huye ? 14 : 6), 1); this.cuerpo(d, t, lejos, P);
  }
  cuerpo(d, t, lejos, P) {
    if (this.ges && (this.tg -= d) < 0) this.ges = null; const w = this.vel;
    if (w > 2.1) this.pon("correr", fija(w / this.m.clips.correr.paso, 0.75, 1.5), 0.22); else if (w > 0.12) { const n = w > 1 ? "caminar" : w > 0.62 ? "paseo" : "lento"; this.pon(n, fija(w / this.m.clips[n].paso, 0.6, 1.5), 0.25); }
    else this.pon(this.ges ?? { barre: "barre", bebe: "bebe", fiesta: "baila", saluda: "saluda", techo: "espera2" }[this.hace] ?? "espera", 1, 0.35);
    this.g.position.set(this.x, this.v.m.altura(this.x, this.z), this.z); this.g.rotation.y = this.rumbo + Math.PI / 2;
    // De lejos se mueve con menos detalle; así el juego no se traba.
    const c = this.v.m.e.c, dc = a1.copy(this.g.position).sub(c.position), lc = dc.length(), atras = dc.dot(a2.set(0, 0, -1).applyQuaternion(c.quaternion)) < -2; this.deuda += d; const cada = atras ? 0.3 : lc > 45 ? 0.13 : lc > 26 ? 0.05 : 0; if (this.deuda < cada) return; const e = this.deuda; this.deuda = 0; const bajo = lc > (this.v.chico ? 11 : 17); if (bajo !== this.bajo) { this.bajo = bajo; for (const m of this.mallas) m.geometry = bajo ? this.m.lejos[m.name] : m.cerca; } const som = lc < 38; if (som !== this.som) { this.som = som; for (const m of this.mallas) m.castShadow = som && !/_ojo/.test(m.name); } this.mix.update(e); if (lc < 32 && !atras) this.cabeza(e, t, lejos, P); this.manos(t);
  }
  // Voltea a ver a quien le habla, parpadea y mueve la boca.
  cabeza(d, t, lejos, P) {
    let yaw = 0, pit = 0, quiere = 0; const o = this.con; if (this.cruza?.espera) { yaw = this.my; quiere = 1; } else { const c = this.v.m.b.quaternion, cam = this.hace === "contigo" && this.v.m.cine > 0.3 && this.v.charla === this ? this.v.m.oc : null, x = cam ? cam.x : o ? o.x : P.x + Math.cos(this.v.rumbo) * 2.7, z = cam ? cam.z : o ? o.z : P.z - Math.sin(this.v.rumbo) * 2.7, y = cam ? cam.y : o ? 1.5 * o.k * (o.nino ? 0.75 : 1) : 2.1; if (c && (o ? Math.hypot(o.x - this.x, o.z - this.z) < 4 : lejos < 15)) { let a = Math.atan2(-(z - this.z), x - this.x) - this.rumbo; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 1.9) { yaw = fija(a, -1.15, 1.15); pit = fija(Math.atan2(y - this.m.cadera.y * 1.72 * this.k, Math.hypot(x - this.x, z - this.z)), -0.5, 0.5); quiere = this.vel > 2 ? 0.2 : 1; } } }
    this.mira += (quiere - this.mira) * Math.min(d * 4, 1); this.mx += (yaw - this.mx) * Math.min(d * 6, 1); this.mp = (this.mp ?? 0) + (pit - (this.mp ?? 0)) * Math.min(d * 6, 1); const { Neck: n, Head: h } = this.b; if (this.mira > 0.02) for (const [b, k] of [[n, 0.4], [h, 0.5]]) { q1.setFromAxisAngle(ARRIBA, this.mx * k * this.mira).multiply(q2.setFromAxisAngle(LADO, -this.mp * k * this.mira)); b.quaternion.premultiply(q1); }
    const f = this.cara?.morphTargetInfluences, D = this.cara?.morphTargetDictionary; if (!f || !D || this.bajo) return; this.ojo -= d; if (this.ojo < -0.16) this.ojo = az(5, 1.6); f[D.parpadeo] = this.ojo < 0 ? Math.sin((-this.ojo / 0.16) * Math.PI) : 0; this.habla = Math.max(this.habla - d, 0); this.boca = Math.max((this.boca ?? 0) - d, 0); const ab = this.dicho?.sigue() ? Math.min(this.dicho.nivel() * 0.95, 0.9) : this.habla || this.boca ? Math.max(Math.sin(t * 17) * 0.4 + Math.sin(t * 26.3) * 0.3 + 0.22, 0) * 0.75 : 0; f[D.habla] += (ab - f[D.habla]) * Math.min(d * 30, 1); const s = this.hace === "fiesta" || this.ges === "rie" || this.ges === "saluda" ? 0.8 : this.hace === "contigo" ? 0.45 : 0.12; f[D.sonrisa] += (s - f[D.sonrisa]) * Math.min(d * 5, 1); f[D.cejas] += ((this.huye || this.ges === "avisa" ? 1 : 0) - f[D.cejas]) * Math.min(d * 9, 1);
  }
  // La escoba pasa por las dos manos y llega al piso.
  manos(t) {
    const barre = this.act === "barre", bebe = this.act === "bebe"; if (barre && !this.escoba) { const g = (this.escoba = new T.Group()); g.add(new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 1.15, 8).translate(0, -0.2, 0), palo), new T.Mesh(new T.CylinderGeometry(0.035, 0.13, 0.32, 14).translate(0, -0.9, 0), barro)); for (const m of g.children) m.castShadow = true; this.v.s.add(g); } if (this.escoba) { this.escoba.visible = barre; if (barre) { this.g.updateMatrixWorld(true); const a = a1.setFromMatrixPosition(this.b.RightHand.matrixWorld), b = a2.setFromMatrixPosition(this.b.LeftHand.matrixWorld), [x, y] = a.y > b.y ? [a, b] : [b, a], d = a3.copy(y).sub(x); d.y = Math.min(d.y, -0.22); d.normalize(); const l = Math.max((y.y - this.g.position.y) / Math.max(-d.y, 0.3), 0.2); this.escoba.position.copy(y).addScaledVector(d, l - 1.06); this.escoba.quaternion.setFromUnitVectors(a4.set(0, -1, 0), d); } }
    if (bebe && !this.vaso) { this.vaso = new T.Mesh(new T.CylinderGeometry(0.036, 0.03, 0.12, 14), vaso); this.vaso.position.set(-0.02, -0.02, 0.07); this.vaso.castShadow = true; this.b.RightHand.add(this.vaso); } if (this.vaso) this.vaso.visible = bebe;
  }
  // Sentado al volante o en la bici: cada mano y cada pie llega a su lugar.
  sienta({ cadera, manos, pies, espalda = 0 }) {
    this.mix.stopAllAction(); this.act = null; const b = this.b, k = 1 / this.k; for (const x of Object.values(b)) x.quaternion.identity(); b.Hips.position.copy(cadera).multiplyScalar(k); b.LowerBack.quaternion.setFromAxisAngle(LADO, espalda); b.Neck.quaternion.setFromAxisAngle(LADO, -espalda * 0.8); this.agarra(manos, pies);
  }
  agarra(manos, pies) { const b = this.b, k = 1 / this.k, i = new T.Matrix4(); this.g.updateWorldMatrix(true, true); const g = this.cuerpoBase ??= { raiz: this.g }; void i; for (const [l, s] of [["Left", 1], ["Right", -1]]) { if (manos) alcanza(g.raiz, b[`${l}Arm`], b[`${l}ForeArm`], b[`${l}Hand`], V(manos[0] * s, manos[1], manos[2]).multiplyScalar(k), V(s * 0.8, -1, -0.2)); if (pies) { const p = pies[s > 0 ? 0 : 1]; alcanza(g.raiz, b[`${l}UpLeg`], b[`${l}Leg`], b[`${l}Foot`], V(p[0] * s, p[1], p[2]).multiplyScalar(k), V(s * 0.15, 0.4, 1)); } } }
  quitar() { this.dicho?.parar(); this.g.removeFromParent(); if (this.escoba) { this.escoba.removeFromParent(); for (const m of this.escoba.children) m.geometry.dispose(); } this.vaso?.geometry.dispose(); this.mix.stopAllAction(); for (const m of this.mallas) { if (m.material.propia) m.material.dispose(); m.skeleton.dispose(); } }
}
