// La pipa en 3D: tanque de cristal con el agua de cada casa. El agua se mueve con la inercia del camión.
import { Escena, Gotas, letrero, materialAgua, T, traerPipa } from "./base.js";
import { numero, quieto } from "../util.js";
import { cielo, cuadra, detallar } from "./materia.js";

const X0 = -4.3, X1 = 1.45, RZ = 1.1, RY = 0.97, CY = 2.22, LARGO = X1 - X0, LLENO = 0.62;
const COLOR = { pagado: "#16915A", descargado: "#0A86BC", en_revision: "#C2362B", qr_vencido: "#C2362B" };
export const VISTAS = {
  frente: [6.9, 3.2, 9.6, -0.25, 1.75, 0], lado: [-0.6, 2.6, 12.6, -1.2, 1.9, 0], atras: [-10.5, 3.4, 7.2, -1.4, 1.7, 0], arriba: [1.5, 11, 7.5, -0.9, 1.5, 0],
  tanque: [-1.4, 3.1, 6.6, -1.4, 2.2, 0], valvula: [1.6, 1.5, 4.4, -0.3, 1.15, 0.7], cabina: [6.6, 2.5, 4.6, 2.6, 1.9, 0],
};

export function cuerpoDePipa(modelo, sombra = true) {
  const g = modelo.clone(true);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = sombra; o.receiveShadow = sombra; } });
  return g;
}

export class Camion3D {
  constructor(el, { orbita = false, piso = true, vista = "frente", conTexto = false, etiqueta = "Pipa de agua en 3D" } = {}) {
    this.e = new Escena(el, { etiqueta, campo: 30, efectos: true });
    const s = this.e.s;
    this.grupo = new T.Group();
    s.add(this.grupo);
    if (piso) {
this.calle = cuadra(s, { z: -7.2 }); this.calle.avanzar(0); cielo(this.e, { gira: 2.6 }); s.fog = new T.Fog(this.e.noche ? "#14243f" : "#c4dcef", 26, 120);
      this.e.sombra({ left: -12, right: 12, top: 12, bottom: -8 }, 1536);
    }
    const tubo = new T.CylinderGeometry(1, 1, LARGO + 0.06, 64, 1, true).rotateZ(Math.PI / 2).scale(1, RY + 0.045, RZ + 0.045).translate((X0 + X1) / 2, CY, 0);
    this.cristal = new T.Mesh(tubo, new T.MeshPhysicalMaterial({ color: "#d9f2fb", roughness: 0.03, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.27, side: T.DoubleSide, depthWrite: false, envMapIntensity: 2.6 }));
    this.cristal.renderOrder = 5;
    this.grupo.add(this.cristal);
    for (const x of [X0 - 0.02, X1 + 0.02]) {
      const tapa = new T.Mesh(new T.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), detallar(new T.MeshStandardMaterial({ color: "#c3ced2", metalness: 1, roughness: 0.24 }), "metal"));
      tapa.scale.set(RZ + 0.05, 0.24, RY + 0.05); tapa.rotation.set(Math.PI / 2, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2); tapa.position.set(x, CY, 0); this.grupo.add(tapa);
      tapa.rotation.set(0, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2); tapa.scale.set(RY + 0.05, 0.24, RZ + 0.05);
    }
    // Cinchos y largueros de acero: aunque vaya casi vacío se ve que es un tanque.
    const acero = detallar(new T.MeshStandardMaterial({ color: "#b9c6cb", metalness: 1, roughness: 0.28 }), "metal"), cincho = new T.TorusGeometry(1, 0.026, 10, 72).rotateY(Math.PI / 2).scale(1, RY + 0.055, RZ + 0.055), larguero = new T.CylinderGeometry(0.022, 0.022, LARGO, 10).rotateZ(Math.PI / 2);
    for (let i = 0; i <= 4; i++) { const a = new T.Mesh(cincho, acero); a.position.set(X0 + (LARGO * i) / 4, CY, 0); a.castShadow = true; this.grupo.add(a); }
    for (const [y, z] of [[0, 1], [0, -1]]) { const a = new T.Mesh(larguero, acero); a.position.set((X0 + X1) / 2, CY + y, z * (RZ + 0.055)); this.grupo.add(a); }
    this.cortes = new Map();
    this.gotas = new Gotas(this.grupo, 160, 0.03);
    this.vel = 0; this.ace = 0; this.ladeo = 0; this.ladeoV = 0; this.rodado = 0; this.hacia = 0;
    this.ojo = new T.Vector3(); this.mira = new T.Vector3(); this.ojoA = new T.Vector3(); this.miraA = new T.Vector3();
    this.vista(vista, true);
    if (orbita) {
      this.o = new T.OrbitControls(this.e.c, this.e.lienzo);
      Object.assign(this.o, { enableDamping: true, enablePan: false, minDistance: 5, maxDistance: 22, maxPolarAngle: 1.52, enableZoom: orbita !== "sinzoom" });
      this.o.target.copy(this.mira);
      this.e.lienzo.style.touchAction = "pan-y";
      this.o.addEventListener("start", () => (this.libre = true));
    }
    this.e.alMedir = (w, a) => { this.lejos = Math.max(1, 1.5 / (w / a)); if (conTexto) { this.lejos = w < 768 ? this.lejos : 1.3; this.correr(w, a, w < 768 ? 0 : 0.16, w < 768 ? 0.15 : 0.07); } this.vista(this.cual ?? vista, !this.listo); };
    this.e.alMedir(el.clientWidth || 1, el.clientHeight || 1);
    this.e.alPaso.push((d, t) => this.paso(d, t));
    this.cargada = traerPipa().then((m) => {
      if (this.e.fin) return;
      const g = cuerpoDePipa(m);
      this.ruedas = []; g.traverse((o) => { if (/^rueda/.test(o.name)) this.ruedas.push(o); });
      this.grupo.add(g); this.listo = true; this.e.dibujar(); this.e.andar();
      el.classList.add("lista");
    });
  }
  // paradas: [{id, casa, litros, estado}]
  pintar(paradas, capacidad) {
    const vivas = new Set(paradas.map((p) => p.id));
    let x = X0;
    for (const p of [...paradas].sort((a, b) => a.casa - b.casa)) {
      const ancho = (p.litros / capacidad) * LARGO, vacio = p.estado === "descargado";
      let c = this.cortes.get(p.id);
      if (!c) {
        const m = materialAgua(), g = new T.CylinderGeometry(1, 1, 1, 56, 1).rotateZ(Math.PI / 2).scale(1, RY, RZ);
        m.u.nivel.value = -RY;
        c = { m, malla: new T.Mesh(g, m), placa: new T.Mesh(new T.CylinderGeometry(1, 1, 0.025, 48).rotateZ(Math.PI / 2).scale(1, RY, RZ), new T.MeshStandardMaterial({ color: "#8fa0a7", metalness: 0.9, roughness: 0.35 })), w: 0.001, x: x, texto: "" };
        c.malla.renderOrder = 2;
        c.letra = letrero(() => {}, 256, 256, 1.15); c.letra.renderOrder = 9; c.letra.material.depthTest = false;
        this.grupo.add(c.malla, c.placa, c.letra);
        this.cortes.set(p.id, c);
        if (this.listo && !quieto()) this.salpicar(x + ancho / 2, 10);
      }
      Object.assign(c, { wA: ancho, xA: x + ancho / 2, nA: vacio ? -RY : -RY + 2 * RY * (LLENO + 0.2), p });
      c.m.color.set(COLOR[p.estado] ?? "#0A86BC");
      const texto = `${p.casa}|${p.litros}|${p.estado}|${ancho > 0.7}`;
      if (texto !== c.texto) {
        c.texto = texto;
        c.letra.repintar((g, w, a) => {
          g.textAlign = "center"; g.fillStyle = "#fff"; g.shadowColor = "rgb(0 25 38 / .65)"; g.shadowBlur = 14;
          g.font = "700 138px 'Barlow Condensed', sans-serif"; g.fillText(String(p.casa), w / 2, 138);
          if (ancho > 0.7) { g.font = "600 50px 'Barlow Condensed', sans-serif"; g.fillText(vacio ? "Entregada" : `${numero(p.litros)} L`, w / 2, 200); }
        });
      }
      x += ancho;
    }
    for (const [id, c] of this.cortes) if (!vivas.has(id)) { c.wA = 0.001; c.muere = true; }
    if (quieto() || !this.e.corre) { this.paso(quieto() ? 9 : 0.016, 0); this.e.dibujar(); } else this.paso(0, 0);   // lo recién puesto ya aparece dentro del tanque
  }
  vista(cual, deGolpe = false) {
    this.cual = cual; this.libre = false;
    const [x, y, z, a, b, c] = VISTAS[cual], k = this.zoom(cual);
    this.miraA.set(a, b, c); this.ojoA.set(x, y, z).sub(this.miraA).multiplyScalar(k).add(this.miraA);
    if (deGolpe) { this.ojo.copy(this.ojoA); this.mira.copy(this.miraA); this.e.c.position.copy(this.ojo); this.e.c.lookAt(this.mira); }
    this.e.andar();
  }
  // En pantallas angostas hay que alejarse para que quepa; en los acercamientos, menos.
  zoom(v) { const l = this.lejos ?? 1; return v === "valvula" || v === "cabina" ? 1 + (l - 1) * 0.3 : v === "tanque" ? 1 + (l - 1) * 0.75 : l; }
  // Entre dos vistas, para moverse con la página. f va de 0 a 1.
  entre(a, b, f) {
    const e = f * f * (3 - 2 * f), k = this.zoom(a) + (this.zoom(b) - this.zoom(a)) * e, p = (i) => VISTAS[a][i] + (VISTAS[b][i] - VISTAS[a][i]) * e;
    this.cual = f < 0.5 ? a : b; this.libre = false;
    this.miraA.set(p(3), p(4), p(5)); this.ojoA.set(p(0), p(1), p(2)).sub(this.miraA).multiplyScalar(k).add(this.miraA);
    this.e.andar();
  }
  // Deja espacio para el texto: corre la imagen a la derecha o hacia abajo.
  correr(w, a, x, y) { this.e.c.setViewOffset(w, a, -w * x, -a * y, w, a); this.e.dibujar(); }
  empujar(v) { this.hacia = T.MathUtils.clamp(v, -9, 9); }
  salpicar(x = -1.4, n = 24) { this.gotas.saltar(x, CY + RY + 0.28, 0, n, 2.6, 0.9); this.e.andar(); }
  paso(d, t) {
    const antes = this.vel;
    this.vel += (this.hacia - this.vel) * Math.min(d * 2.4, 1); this.hacia *= Math.max(1 - d * 1.6, 0);
    this.ace = d ? (this.vel - antes) / Math.max(d, 0.008) : 0;
    this.ladeoV += (-this.ladeo * 26 - this.ladeoV * 1.5 + T.MathUtils.clamp(this.ace, -14, 14) * 0.32) * Math.min(d, 0.05);
    this.ladeo = T.MathUtils.clamp(this.ladeo + this.ladeoV * Math.min(d, 0.05), -0.42, 0.42);
    if (Math.abs(this.ladeoV) > 1.05 && Math.random() < 0.3) this.gotas.saltar([-3.1, -1.4, 0.3][Math.floor(Math.random() * 3)], CY + RY + 0.3, 0, 3, 2.2, 0.8);
    this.rodado += this.vel * d;
    this.grupo.rotation.z = this.ladeo * 0.03;
    this.grupo.position.y = Math.sin(t * 9) * Math.min(Math.abs(this.vel) * 0.0016, 0.008);
    this.ruedas?.forEach((r) => (r.rotation.z = -this.rodado / 0.52));
    this.calle?.avanzar(this.rodado);
    const k = Math.min(d * 3.2, 1), lado = this.e.c.position.z >= 0 ? 1 : -1;
    for (const [id, c] of this.cortes) {
      c.w += (c.wA - c.w) * k; c.x += (c.xA - c.x) * k;
      const u = c.m.u; u.nivel.value += (c.nA - u.nivel.value) * Math.min(d * 1.5, 1);
      u.vaiven.value = this.ladeo * c.w * 1.1; u.lado.value = Math.sin(t * 1.1) * 0.012; u.tiempo.value = t; u.fuerza.value = 0.014 + Math.min(Math.abs(this.ladeoV) * 0.03, 0.05);
      if (u.nivel.value < -RY + 0.02) c.malla.visible = false; else c.malla.visible = true;
      c.malla.position.set(c.x, CY, 0); c.malla.scale.x = Math.max(c.w - 0.04, 0.001);
      c.placa.position.set(c.x + c.w / 2, CY, 0); c.placa.visible = c.w > 0.05 && c.x + c.w / 2 < X1 - 0.06;
      c.letra.position.set(c.x, CY + 0.02, lado * (RZ + 0.12)); const e = Math.min(c.w / 0.9, 1); c.letra.scale.set(1.15 * e, 1.15 * e, 1);
      if (c.muere && c.w < 0.02) { this.grupo.remove(c.malla, c.placa, c.letra); c.malla.geometry.dispose(); c.m.dispose(); this.cortes.delete(id); }
    }
    this.gotas.paso(d);
    if (!this.libre) {
      const f = Math.min(d * 3, 1);
      this.ojo.copy(this.e.c.position).lerp(this.ojoA, f); this.mira.lerp(this.miraA, f);
      this.e.c.position.copy(this.ojo); this.e.c.lookAt(this.mira);
      this.o?.target.copy(this.mira);
    } else this.o.update();
  }
  quitar() { this.o?.dispose(); this.e.quitar(); }
}
