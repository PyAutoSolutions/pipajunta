// Lo común a las escenas en 3D: luz, cámara, calidad según el aparato y apagado cuando no se ven.
import { modeloDe } from "../aparato.js";
import * as T from "../vendor/three.js";
import { guardado, h, quieto } from "../util.js";
import { cieloReal, viento, vestir } from "./materia.js";
import { conEfectos, Efectos } from "./efectos.js";

// Un estudio de luz hecho con paneles: es lo que se refleja en el acero y en el agua.
function reflejos(renderer, noche) {
  const s = new T.Scene(), panel = (x, y, z, w, a, color, f) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, a), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(f), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  const g = new T.SphereGeometry(40, 24, 16), c = [], arriba = new T.Color(noche ? "#0d2233" : "#9fc6dc"), medio = new T.Color(noche ? "#23333b" : "#f4e9d8"), abajo = new T.Color(noche ? "#05090b" : "#4d555a");
  for (let i = 0; i < g.attributes.position.count; i++) {
    const y = g.attributes.position.getY(i) / 40, k = y > 0 ? medio.clone().lerp(arriba, Math.min(y * 1.6, 1)) : medio.clone().lerp(abajo, Math.min(-y * 5, 1));
    c.push(k.r, k.g, k.b);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  s.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
  panel(0, 18, 4, 22, 5, noche ? "#ffcf8a" : "#ffffff", noche ? 3 : 5); panel(-18, 8, 14, 5, 12, "#ffffff", noche ? 1 : 2.4); panel(20, 6, -8, 4, 12, "#cfe9ff", noche ? 1 : 2);
  const p = new T.PMREMGenerator(renderer), t = p.fromScene(s, 0.02).texture;
  p.dispose();
  return t;
}

export class Escena {
  constructor(el, { noche = document.documentElement.classList.contains("noche"), sombras = true, campo = 32, etiqueta = "", efectos = false } = {}) {
    this.el = el;
    this.noche = noche;
    this.lienzo = h("canvas", { class: "lienzo", role: "img", "aria-label": etiqueta });
    el.append(this.lienzo);
    this.r = new T.WebGLRenderer({ canvas: this.lienzo, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.r.toneMapping = T.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.05;
    this.calidad = Math.min(devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 1.5 : 2);
    this.r.setPixelRatio(this.calidad);
    this.r.shadowMap.enabled = sombras;
    this.r.shadowMap.type = T.PCFSoftShadowMap;
    this.s = new T.Scene();
    this.s.environment = reflejos(this.r, noche);
    this.s.environmentIntensity = noche ? 0.7 : 0.85;
    cieloReal(this.r, noche).then((t) => { if (this.fin || this.conCielo) { t.dispose(); return; } this.s.environment?.dispose(); this.s.environment = t; this.s.environmentIntensity = noche ? 0.9 : 0.75; this.dibujar(); }).catch(() => {});
    this.c = new T.PerspectiveCamera(campo, 1, 0.1, 400);
    this.sol = new T.DirectionalLight(noche ? "#9fc3ff" : "#fff1dc", noche ? 0.9 : 2.6);
    this.sol.position.set(7, 11, 8);
    this.sol.castShadow = sombras;
    { const n = matchMedia("(pointer: coarse)").matches ? 1024 : 2048; this.sol.shadow.mapSize.set(n, n); }
    this.sol.shadow.radius = 6;
    this.sol.shadow.bias = -0.0004;
    this.sol.shadow.normalBias = 0.035;
    this.s.add(this.sol);
    this.reloj = new T.Clock();
    this.alPaso = [];
    this.lentos = 0;
    this.medir = new ResizeObserver(() => this.tamano());
    this.medir.observe(el);
    this.ver = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.andar(); }, { rootMargin: "80px" });
    this.ver.observe(el);
    this.volver = () => this.visible && this.andar();
    addEventListener("regreso", this.volver);
    if (efectos && conEfectos(this.r, guardado.leer("ajustes", {}).realismo === false ? "ligera" : guardado.leer("graficos"))) try { this.fx = new Efectos(this); } catch { this.fx = null; }
    this.tamano();
  }
  // Qué tanto abarca la sombra y con cuántos puntos. El mapa viejo se tira, si no las sombras salen en otro lugar.
  sombra(caja, puntos) {
    const s = this.sol.shadow; Object.assign(s.camera, caja); s.camera.updateProjectionMatrix(); if (puntos) s.mapSize.set(puntos, puntos);
    s.map?.dispose(); s.map = null;
  }
  tamano() {
    const w = this.el.clientWidth, a = this.el.clientHeight;
    if (!w || !a) return;
    this.r.setSize(w, a, false);
    this.c.aspect = w / a;
    this.c.updateProjectionMatrix();
    this.alMedir?.(w, a);
    this.dibujar();
  }
  andar() {
    if (this.corre || this.fin) return;
    this.corre = true;
    this.reloj.getDelta();
    const paso = () => {
      if (!this.visible || this.fin || document.hidden) { this.corre = false; return; }
      const real = this.reloj.getDelta(), d = Math.min(real, 0.05);
      // Si el aparato no alcanza, se baja la resolución antes que la fluidez.
      this.lentos = real > 0.034 ? this.lentos + 1 : Math.max(this.lentos - 1, 0);
      if (this.lentos > 30 && this.fx && guardado.leer("graficos") !== "alta") { this.fx.quitar(); this.fx = null; this.lentos = 0; try { sessionStorage.setItem("sin-efectos", "1"); } catch { /* sin memoria */ } }
      else if (this.lentos > 12 && !this.fx && this.calidad > 0.75) { this.calidad *= 0.75; this.lentos = 0; this.r.setPixelRatio(this.calidad); this.r.shadowMap.enabled &&= this.calidad > 0.9; this.tamano(); }
      viento.value = this.reloj.elapsedTime;
      for (const f of this.alPaso) f(d, this.reloj.elapsedTime);
      this.dibujar();
      if (quieto()) { this.corre = false; return; }
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
  dibujar() { if (this.fin) return; if (this.fx) this.fx.dibujar(); else this.r.render(this.s, this.c); }
  quitar() {
    this.fin = true;
    this.medir.disconnect();
    this.ver.disconnect();
    removeEventListener("regreso", this.volver);
    this.fx?.quitar();
    this.s.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } });
    this.s.environment.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
    this.lienzo.remove();
  }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) dispatchEvent(new Event("regreso")); });

// Un letrero con texto, dibujado en un lienzo.
export function letrero(pintar, ancho = 256, alto = 128, escala = 1) {
  const c = document.createElement("canvas"), tex = new T.CanvasTexture(c);
  c.width = ancho; c.height = alto;
  pintar(c.getContext("2d"), ancho, alto);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set((ancho / alto) * escala, escala, 1);
  s.repintar = (f) => { const x = c.getContext("2d"); x.clearRect(0, 0, ancho, alto); f(x, ancho, alto); tex.needsUpdate = true; };
  return s;
}

let modelo;
export const traerPipa = () => (modelo ??= modeloDe(new URL("../fotos/pipa.glb", import.meta.url).href).then((u) => new T.GLTFLoader().loadAsync(u)).then((g) => vestir(g.scene)).catch((e) => { modelo = null; throw e; }));

// El agua: se recorta con una ola que se mueve. Lo de atrás se pinta como la superficie.
export function materialAgua(color = "#0A86BC", { liso = false } = {}) {
  const u = { nivel: { value: 0 }, vaiven: { value: 0 }, lado: { value: 0 }, tiempo: { value: 0 }, fuerza: { value: 0.02 } };
  const m = new T.MeshPhysicalMaterial({ color, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.93, side: T.DoubleSide, envMapIntensity: 1.2 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLocal;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLocal = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vLocal; uniform float nivel, vaiven, lado, tiempo, fuerza;
      float ola(vec3 p) { return nivel + vaiven * p.x + lado * p.z + fuerza * (sin(p.x * 5.1 + tiempo * 3.1) * .6 + sin(p.z * 7.3 - tiempo * 2.3) * .5 + sin((p.x + p.z) * 11. + tiempo * 4.7) * .25); }`)
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nfloat alto = ola(vLocal); if (vLocal.y > alto) discard;")
      .replace("#include <color_fragment>", `#include <color_fragment>
      if (!gl_FrontFacing) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .87, .97), .62); diffuseColor.a = .97; }
      else { float borde = smoothstep(.07, .0, alto - vLocal.y); diffuseColor.rgb = mix(diffuseColor.rgb * (.62 + .5 * smoothstep(-1.1, .6, vLocal.y)), vec3(.8, .96, 1.), borde * .75);
        ${liso ? "" : "float luz = sin(vLocal.x * 9. + sin(vLocal.y * 7. + tiempo * 1.4) * 1.6 + tiempo) * sin(vLocal.y * 11. - tiempo * .8 + vLocal.x * 3.); diffuseColor.rgb += vec3(.04, .075, .085) * smoothstep(-.2, 1., luz);"} }`);
  };
  m.u = u;
  return m;
}

// Gotas con peso: saltan, caen y desaparecen.
export class Gotas {
  constructor(escena, cuantas = 140, piso = 0.02) {
    this.piso = piso;
    this.malla = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), new T.MeshPhysicalMaterial({ color: "#8fd6f5", roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.85, envMapIntensity: 1.8 }), cuantas);
    this.malla.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.malla.frustumCulled = false;
    this.p = Array.from({ length: cuantas }, () => ({ v: 0, p: new T.Vector3(), d: new T.Vector3(), r: 0 }));
    this.o = new T.Object3D();
    escena.add(this.malla);
    this.paso(0);
  }
  saltar(x, y, z, cuantas, fuerza = 2.4, abre = 1) {
    for (const g of this.p) {
      if (cuantas <= 0) break;
      if (g.v > 0) continue;
      const a = Math.random() * 6.283, k = Math.random() * abre;
      g.p.set(x + Math.cos(a) * 0.08, y, z + Math.sin(a) * 0.08);
      g.d.set(Math.cos(a) * k, fuerza * (0.55 + Math.random() * 0.6), Math.sin(a) * k);
      g.r = 0.012 + Math.random() ** 2 * 0.045;
      g.v = 2.5;
      cuantas--;
    }
  }
  paso(d) {
    this.p.forEach((g, i) => {
      if (g.v > 0) {
        g.v -= d; g.d.y -= 9.8 * d; g.p.addScaledVector(g.d, d);
        if (g.p.y < this.piso) { g.p.y = this.piso; if (g.d.y < -1.2) { g.d.set(g.d.x * 0.5, -g.d.y * 0.25, g.d.z * 0.5); g.r *= 0.6; } else g.v = 0; }
      }
      const r = g.v > 0 ? g.r : 0, estira = 1 + Math.min(Math.abs(g.d.y) * 0.12, 0.8);
      this.o.position.copy(g.p); this.o.scale.set(r, r * estira, r); this.o.updateMatrix();
      this.malla.setMatrixAt(i, this.o.matrix);
    });
    this.malla.instanceMatrix.needsUpdate = true;
  }
}
export { T };
