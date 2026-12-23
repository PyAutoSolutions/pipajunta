// La escena de la manguera. La cuerda se calcula con integración de Verlet y distancias fijas entre nudos.
import { Escena, Gotas, materialAgua, T, traerPipa } from "./base.js";
import { cuerpoDePipa } from "./camion.js";
import { cielo, cuadra, detallar } from "./materia.js";

const N = 36, TRAMO = 0.235, G = 9.81, R = 0.055, CAP = 1100;
const SALE = new T.Vector3(-1.15, 1.12, 1.35), ENTRA = new T.Vector3(3.62, 1.62, 1.0);

export class Conexion {
  constructor(el, avisar) {
    this.avisar = avisar; this.e = new Escena(el, { etiqueta: "Manguera, pipa y tinaco en 3D", campo: 36, efectos: true }); const { s, c, noche } = this.e; this.flujo = 220;
    const lejos = () => { const a = this.e.c.aspect, k = Math.max(1, 1.8 / a); const x = a < 1 ? 2 : 1.5; c.position.set(x, 2.1 + k, 4.2 + 5.2 * k); c.lookAt(x, 1.15, 0); }; this.e.alMedir = lejos; lejos();
    cuadra(s, { z: -5.2, rayas: false }).avanzar(6); cielo(this.e, { gira: 2.2 }); s.fog = new T.Fog(noche ? "#14243f" : "#c4dcef", 22, 110);
    this.e.sombra({ left: -8, right: 8, top: 8, bottom: -4 });
    this.pipa = new T.Group(); this.pipa.position.set(-0.55, 0, -0.1); s.add(this.pipa);
    const vidrio = new T.MeshPhysicalMaterial({ color: "#d3eef8", roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false, envMapIntensity: 2 });
    const tubo = new T.Mesh(new T.CylinderGeometry(1, 1, 5.78, 56, 1, true).rotateZ(Math.PI / 2).scale(1, 1.01, 1.14).translate(-1.42, 2.22, 0), vidrio); tubo.renderOrder = 5; this.mPipa = materialAgua(); this.aguaPipa = new T.Mesh(new T.CylinderGeometry(1, 1, 5.7, 56).rotateZ(Math.PI / 2).scale(1, 0.97, 1.1), this.mPipa); this.aguaPipa.position.set(-1.42, 2.22, 0); this.pipa.add(tubo, this.aguaPipa);
    traerPipa().then((m) => { if (this.e.fin) return; this.pipa.add(cuerpoDePipa(m)); el.classList.add("lista"); this.e.andar(); });
    // Tinaco de cristal sobre su base, con la entrada de agua.
    const con = detallar(new T.MeshStandardMaterial({ color: "#d8d5ca", roughness: 0.95 }), "concreto"), ac = new T.MeshStandardMaterial({ color: "#aeb8bc", metalness: 1, roughness: 0.25 }), neg = new T.MeshStandardMaterial({ color: "#14191c", roughness: 0.4 }); const base = new T.Mesh(new T.BoxGeometry(2.3, 0.5, 2.3), con); base.position.set(4.9, 0.25, 0.1); base.castShadow = base.receiveShadow = true; s.add(base);
    this.tin = new T.Group(); this.tin.position.set(4.9, 1.55, 0.1); s.add(this.tin); const perfil = []; for (let i = 0; i <= 64; i++) { const y = -1.04 + (i / 64) * 1.85; perfil.push(new T.Vector2(0.98 + 0.03 * Math.cos(y * 20), y)); } for (let i = 1; i <= 12; i++) { const a = (i / 12) * 1.25; perfil.push(new T.Vector2(0.4 + 0.6 * Math.cos(a), 0.81 + 0.3 * Math.sin(a))); }
    const cu = new T.Mesh(new T.LatheGeometry(perfil, 64), vidrio); cu.renderOrder = 5; this.mTin = materialAgua(); this.aguaTin = new T.Mesh(new T.CylinderGeometry(0.94, 0.94, 2, 56), this.mTin); const tapa = new T.Mesh(new T.CylinderGeometry(0.46, 0.48, 0.12, 40), neg); tapa.position.y = 1.14; tapa.castShadow = true; this.tin.add(this.aguaTin, cu, tapa);
    const boca = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.42, 24).rotateZ(Math.PI / 2), ac); boca.position.set(ENTRA.x + 0.25, ENTRA.y, ENTRA.z - 0.4); const codo = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.5, 24).rotateX(Math.PI / 2), ac); codo.position.set(ENTRA.x + 0.06, ENTRA.y, ENTRA.z - 0.22); const bajada = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.9, 20).rotateZ(Math.PI / 2), ac); bajada.position.set(ENTRA.x + 0.5, ENTRA.y, ENTRA.z - 0.45); this.aro = new T.Mesh(new T.TorusGeometry(0.16, 0.03, 12, 40), new T.MeshStandardMaterial({ color: "#FFC21A", emissive: "#FFC21A", emissiveIntensity: 0.6 })); this.aro.position.copy(ENTRA); s.add(codo, bajada, this.aro);
    const v = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.3, 20).rotateX(Math.PI / 2), ac); v.position.copy(SALE).add(new T.Vector3(0, 0, -0.1)); s.add(v); this.volante = new T.Group(); this.volante.position.copy(SALE).add(new T.Vector3(0, 0.26, -0.1)); const rojo = new T.MeshStandardMaterial({ color: "#C2362B", roughness: 0.35 }); this.volante.add(new T.Mesh(new T.TorusGeometry(0.14, 0.02, 10, 32).rotateX(Math.PI / 2), rojo), new T.Mesh(new T.BoxGeometry(0.28, 0.02, 0.03), rojo), new T.Mesh(new T.BoxGeometry(0.03, 0.02, 0.28), rojo)); s.add(this.volante);
    this.mat = detallar(new T.MeshPhysicalMaterial({ color: "#0a86c0", roughness: 0.35, clearcoat: 0.8 }), "hule", { pinta: 1.5 }); this.punta = new T.Mesh(new T.CylinderGeometry(0.085, 0.1, 0.34, 24), new T.MeshStandardMaterial({ color: "#FFC21A", roughness: 0.3, metalness: 0.3 })); this.punta.castShadow = true; s.add(this.punta); this.gotas = new Gotas(s, 260, 0.02);
    this.p = Array.from({ length: N }, () => new T.Vector3()); this.a = this.p.map((q) => q.clone()); this.reiniciar(); this.mover(el); this.e.alPaso.push((d, t) => this.paso(d, t));
  }
  reiniciar() { this.p.forEach((q, i) => { const f = i / (N - 1); q.set(SALE.x + Math.sin(f * 15) * 0.5 + f * 1.9, Math.max(SALE.y - f * 6, 0.08), SALE.z + 0.25 + f * 1.1 + Math.cos(f * 15) * 0.35); this.a[i].copy(q); }); this.p[0].copy(SALE); this.abierta = this.puesta = false; this.auto = 0; this.enPipa = 6000; this.enTin = 120; this.llegaron = this.tirados = this.min = 0; this.agarra = null; this.e.andar(); }
  solo() { this.puesta = false; this.auto = 0.001; this.desde = this.p[N - 1].clone(); this.e.andar(); }
  mover(el) {
    const l = this.e.lienzo, r = new T.Raycaster(), m = new T.Vector2(), plano = new T.Plane(new T.Vector3(0, 0, 1), -1), q = new T.Vector3(); l.style.touchAction = "none"; l.style.cursor = "grab"; l.tabIndex = 0;
    const rayo = (e) => { const b = l.getBoundingClientRect(); m.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); r.setFromCamera(m, this.e.c); };
    l.addEventListener("pointerdown", (e) => { rayo(e); let k = -1, d = 0.5; this.p.forEach((x, i) => { const z = r.ray.distanceToPoint(x) - (i > N - 4 ? 0.3 : 0); if (z < d) { d = z; k = i; } }); if (k < 2) return; if (k > N - 4) k = N - 1; l.setPointerCapture(e.pointerId); this.agarra = k; this.auto = 0; if (k === N - 1) this.puesta = false; plano.constant = -Math.max(this.p[k].z, 0.9); r.ray.intersectPlane(plano, q); this.mano = q.clone(); this.e.andar(); });
    l.addEventListener("pointermove", (e) => { if (this.agarra == null) return; rayo(e); plano.constant = -(ENTRA.z + (this.mano.z - ENTRA.z) * 0.9); if (r.ray.intersectPlane(plano, q)) { q.y = Math.max(q.y, 0.1); this.mano.copy(q); } });
    for (const n of ["pointerup", "pointercancel"]) l.addEventListener(n, () => { if (this.agarra === N - 1) this.encajar(); this.agarra = null; });
    l.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); this.puesta = false; this.p[N - 1].x += d[0] * 0.15; this.p[N - 1].y += d[1] * 0.15; this.encajar(); this.e.andar(); });
  }
  encajar() { if (this.p[N - 1].distanceTo(ENTRA) < 0.6) { this.puesta = true; navigator.vibrate?.(40); } }
  paso(d, t) {
    const h = 1 / 120, n = Math.max(Math.round(d / h), 1), { p, a } = this, v = new T.Vector3(), corre = this.abierta && this.enPipa > 1 && !(this.puesta && this.enTin >= CAP), f = (this.flujo * (this.racha ?? 1)) / 60;
    if (this.auto) { this.auto = Math.min(this.auto + d * 0.6, 1); if (this.auto >= 1) { this.auto = 0; this.puesta = true; } }
    for (let s = 0; s < n; s++) {
      for (let i = 1; i < N; i++) { v.copy(p[i]).sub(a[i]).multiplyScalar(p[i].y < 0.09 ? 0.9 : 0.994); a[i].copy(p[i]); p[i].add(v); p[i].y -= G * h * h; }
      // Con la punta suelta, el chorro empuja para atrás y la manguera da latigazos.
      if (corre && !this.puesta && this.agarra !== N - 1) { v.copy(p[N - 1]).sub(p[N - 3]).normalize(); const k = this.flujo * 0.00085; p[N - 1].addScaledVector(v, -k * h * 8); p[N - 1].y += k * h * 9 * Math.abs(Math.sin(t * 3.1)); p[N - 1].x += Math.sin(t * 7.3) * k * h * 6; p[N - 1].z += Math.cos(t * 5.7) * k * h * 6; }
      for (let q = 0; q < 14; q++) {
        p[0].copy(SALE); if (this.puesta) p[N - 1].copy(ENTRA); else if (this.auto) { const e = this.auto * this.auto * (3 - 2 * this.auto); p[N - 1].lerpVectors(this.desde, ENTRA, e); p[N - 1].y += Math.sin(e * Math.PI) * 0.9; } else if (this.agarra != null) { v.copy(this.mano); const l = v.distanceTo(SALE), m = TRAMO * this.agarra * 0.98; if (l > m) v.sub(SALE).multiplyScalar(m / l).add(SALE); p[this.agarra].lerp(v, 0.4); }
        for (let i = 1; i < N; i++) { v.copy(p[i]).sub(p[i - 1]); const l = v.length() || 1e-4, k = (l - TRAMO) / l / (i === 1 ? 1 : 2); if (i > 1) p[i - 1].addScaledVector(v, k); p[i].addScaledVector(v, -k); }
        const dura = corre ? 0.16 : 0.035; for (let i = 2; i < N; i++) { v.copy(p[i]).sub(p[i - 2]); const l = v.length() || 1e-4; if (l < TRAMO * 1.86) { const k = ((TRAMO * 1.86 - l) / l) * dura; p[i].addScaledVector(v, k); if (i > 2) p[i - 2].addScaledVector(v, -k); } }
        for (let i = 1; i < N; i++) { if (p[i].y < R + 0.012) p[i].y = R + 0.012; if (p[i].x > 3.72 && p[i].y < 0.56 && p[i].z < 1.28 && p[i].z > -1) { if (p[i].x - 3.72 < 0.56 - p[i].y) p[i].x = 3.72; else p[i].y = 0.56; } }
      }
    }
    if (corre) { const l = f * d * 30; this.enPipa -= l; this.min += d * 0.5; if (this.puesta) { this.enTin = Math.min(this.enTin + l, CAP); this.llegaron += l; } else { this.tirados += l; v.copy(p[N - 1]).sub(p[N - 2]).normalize(); for (const g of this.gotas.p.filter((g) => g.v <= 0).slice(0, Math.ceil(this.flujo / 60))) { g.p.copy(p[N - 1]); g.d.copy(v).multiplyScalar(2 + this.flujo / 90).add(new T.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9)); g.r = 0.02 + Math.random() * 0.045; g.v = 2; } } }
    this.volante.rotation.y += ((this.abierta ? 6.3 : 0) - this.volante.rotation.y) * Math.min(d * 3, 1);
    const pulso = corre ? 1 + Math.sin(t * 26) * 0.03 : 1; this.cuerda?.geometry.dispose(); const g = new T.TubeGeometry(new T.CatmullRomCurve3(p), 110, R * (corre ? 1.12 : 1) * pulso, 10); if (this.cuerda) this.cuerda.geometry = g; else { this.cuerda = new T.Mesh(g, this.mat); this.cuerda.castShadow = this.cuerda.receiveShadow = true; this.cuerda.frustumCulled = false; this.e.s.add(this.cuerda); }
    v.copy(p[N - 1]).sub(p[N - 2]).normalize(); this.punta.position.copy(p[N - 1]).addScaledVector(v, 0.06); this.punta.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v); this.aro.visible = !this.puesta; this.aro.scale.setScalar(1 + Math.sin(t * 5) * 0.12);
    const A = this.mPipa.u, B = this.mTin.u, me = (u, x, k) => (u.value += (x - u.value) * Math.min(d * k, 1)); me(A.nivel, -0.97 + 1.94 * (this.enPipa / 7000), 3); me(B.nivel, -1.02 + 1.82 * (this.enTin / CAP), 3); A.tiempo.value = B.tiempo.value = t; A.fuerza.value = corre ? 0.02 : 0.008; B.fuerza.value = corre && this.puesta ? 0.05 : 0.012;
    this.gotas.paso(d); const lleno = this.enTin >= CAP;
    this.avisar({ llegaron: this.llegaron, tirados: this.tirados, min: this.min, t: lleno ? "¡Tinaco lleno!" : this.puesta ? (corre ? "Llenando" : "Conectada") : corre ? "¡Se está tirando!" : "Conecta la punta", d: lleno ? "Ya puedes cerrar la válvula." : this.puesta ? (corre ? `Lleva ${Math.round((this.enTin / CAP) * 100)}%.` : "Ahora abre la válvula.") : corre ? "La presión avienta la manguera. Conéctala o cierra la válvula." : "Arrástrala hasta el aro amarillo." });
  }
  quitar() { this.e.quitar(); }
}
