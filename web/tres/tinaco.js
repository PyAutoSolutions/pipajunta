// El tinaco o la cisterna en 3D, con el nivel de verdad. Al tocarlo, el agua salpica.
import { Escena, Gotas, materialAgua, T } from "./base.js";
import { detallar } from "./materia.js";

export class Tinaco3D {
  constructor(el, { etiqueta = "Nivel del agua en 3D" } = {}) {
    this.e = new Escena(el, { etiqueta, campo: 30 });
    this.e.c.position.set(1.6, 1.5, 5.3); this.e.c.lookAt(0, 0.02, 0);
    this.g = new T.Group(); this.e.s.add(this.g);
    const p = new T.Mesh(new T.CylinderGeometry(1.02, 1.08, 0.08, 64), detallar(new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7 }), "azulejo", { escala: 1.4 })); p.position.y = -1.1; p.receiveShadow = true; this.e.s.add(p);
    this.vidrio = new T.MeshPhysicalMaterial({ color: "#bfe3f0", roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.24, side: T.DoubleSide, depthWrite: false, envMapIntensity: 2 });
    this.gotas = new Gotas(this.e.s, 90, -1.04);
    this.n = this.nA = -1; this.v = 0; this.x = 0;
    this.tipo("tinaco");
    el.addEventListener("pointerdown", () => { this.v += 1.5; this.gotas.saltar(0, Math.max(this.n, -0.9) + 0.05, 0, 22, 3, 0.7); this.e.andar(); });
    this.e.alPaso.push((d, t) => {
      const u = this.m.u;
      this.n += (this.nA - this.n) * Math.min(d * 3, 1);
      this.v += (-this.x * 34 - this.v * 1.7) * d; this.x += this.v * d;
      u.nivel.value = this.n; u.vaiven.value = this.x * 0.5; u.lado.value = Math.sin(t * 1.3) * 0.015; u.tiempo.value = t; u.fuerza.value = 0.012 + Math.min(Math.abs(this.v) * 0.02, 0.05);
      this.agua.visible = this.n > -0.985;
      this.chorro.visible = this.nA - this.n > 0.03; this.chorro.scale.y = Math.max(1.5 - this.n, 0.1); this.chorro.position.y = this.n + this.chorro.scale.y / 2;
      if (this.chorro.visible && Math.random() < 0.4) this.gotas.saltar(0, this.n, 0, 2, 1.6, 0.4);
      this.gotas.paso(d); this.g.rotation.y = Math.sin(t * 0.25) * 0.22;
    });
    this.chorro = new T.Mesh(new T.CylinderGeometry(0.05, 0.075, 1, 16), new T.MeshPhysicalMaterial({ color: "#8fd8f3", transparent: true, opacity: 0.75, roughness: 0.02, envMapIntensity: 2 })); this.e.s.add(this.chorro);
  }
  tipo(cual) {
    if (cual === this.cual) return;
    this.cual = cual;
    for (const o of [...this.g.children]) { o.geometry.dispose(); this.g.remove(o); }
    this.m?.dispose(); this.m = materialAgua("#0A86BC", { liso: true });
    if (cual === "cisterna") {
      this.agua = new T.Mesh(new T.BoxGeometry(1.86, 2, 1.5), this.m);
      const caja = new T.Mesh(new T.BoxGeometry(1.94, 2.06, 1.58), this.vidrio), losa = new T.Mesh(new T.BoxGeometry(2.2, 0.1, 1.85), detallar(new T.MeshStandardMaterial({ color: "#d5d2c6", roughness: 0.9 }), "concreto", { escala: 0.9 })), tapa = new T.Mesh(new T.BoxGeometry(0.55, 0.07, 0.55), new T.MeshStandardMaterial({ color: "#8d989c", metalness: 0.9, roughness: 0.35 }));
      losa.position.y = 1.08; tapa.position.set(0.45, 1.16, 0.2); this.g.add(this.agua, caja, losa, tapa);
    } else {
      const perfil = []; for (let i = 0; i <= 64; i++) { const y = -1 + (i / 64) * 1.72; perfil.push(new T.Vector2(0.84 + 0.028 * Math.cos(y * 22), y)); }
      for (let i = 1; i <= 12; i++) { const a = (i / 12) * 1.25; perfil.push(new T.Vector2(0.34 + 0.52 * Math.cos(a), 0.72 + 0.3 * Math.sin(a))); }
      this.agua = new T.Mesh(new T.CylinderGeometry(0.8, 0.8, 2, 56, 1), this.m);
      const cuerpo = new T.Mesh(new T.LatheGeometry(perfil, 64), this.vidrio), tapa = new T.Mesh(new T.CylinderGeometry(0.4, 0.42, 0.12, 40), new T.MeshStandardMaterial({ color: "#14191c", roughness: 0.4 })), aro = new T.Mesh(new T.TorusGeometry(0.86, 0.02, 10, 64).rotateX(Math.PI / 2), tapa.material);
      tapa.position.y = 1.05; aro.position.y = -0.99; this.g.add(this.agua, cuerpo, tapa, aro);
    }
    this.agua.renderOrder = 1; this.g.children[1].renderOrder = 3;
    this.e.andar();
  }
  // De 0 a 100.
  nivel(p) { const antes = this.nA; this.nA = -1 + (p / 100) * (this.cual === "cisterna" ? 1.96 : 1.78); if (Math.abs(antes - this.nA) > 0.02) this.v += (this.nA - antes) * 1.6; this.e.andar(); }
  quitar() { this.e.quitar(); }
}
