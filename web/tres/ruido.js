// Todo lo que se oye en la colonia: la pipa, el agua del tanque, la calle, los animales y lo que va pasando.
// Cada sonido sale de donde está la cosa, y lo de lejos se oye más bajito.
import { alguno, Ciclo, oyente, pausar, suena, suenaYa } from "../sonido.js";

const lejos = (a, x, z) => Math.hypot(a.x - x, a.z - z);
export class Ruido {
  constructor(m) {
    this.m = m; const c = (n, o) => new Ciclo(n, o);
    this.motor = c("motor", { en: [0, 1, 0], ref: 9 }); this.quieto = c("motor-quieto", { en: [0, 1, 0], ref: 9 }); this.llantas = c("llantas", { en: [0, 0.4, 0], ref: 7 }); this.tanque = c("olas", { en: [0, 2, 0], ref: 5, grave: 1600 }); this.chorro = c("chorro", { en: [0, 1, 0], ref: 6 }); this.reversa = c("reversa", { en: [0, 1.5, 0], ref: 8, desde0: true });
    this.lluvia = c("lluvia"); this.viento = c("viento"); this.aves = c("aves"); this.grillos = c("grillos"); this.gallinas = c("gallinas", { ref: 5 }); this.coches = [c("coche", { ref: 7 }), c("coche", { ref: 7 })]; this.fiesta = c("cumbia", { ref: 10 }); this.fuga = c("chorro", { ref: 5 }); this.escoba = c("escoba", { ref: 3 });
    this.todos = [this.motor, this.quieto, this.llantas, this.tanque, this.chorro, this.reversa, this.lluvia, this.viento, this.aves, this.grillos, this.gallinas, ...this.coches, this.fiesta, this.fuga, this.escoba];
    this.topes = new Set(); this.reloj = {}; this.vel0 = 0; this.ultimo = performance.now(); this.vigila = setInterval(() => { if (performance.now() - this.ultimo > 350) pausar(true); }, 250);
  }
  // Un golpe suelto en un lugar.
  aqui(n, x, y, z, o = {}) { suena(n, { en: [x, y, z], ...o }); }
  cada(k, s) { const t = performance.now() / 1000; if (t - (this.reloj[k] ?? -99) < s) return false; this.reloj[k] = t; return true; }
  golpe(cuerpo, f) {
    const p = cuerpo?.position ?? this.m.b.position, n = { cono: "cono", tambo: "tambo", garrafon: "garrafon" }[cuerpo?.tipo] ?? "choque";
    this.aqui(n, p.x, p.y, p.z, { vol: Math.min(0.35 + f * 0.12, 1.2), ritmo: 0.9 + Math.random() * 0.2, cada: 0.03 });
  }
  claxon(x, y, z, pipa) { this.aqui(pipa ? "claxon-pipa" : alguno("claxon1", "claxon2", "claxon3"), x, y, z, { vol: pipa ? 1.1 : 0.7, ref: 14, cada: 0.3 }); }
  paso(d, t) {
    this.ultimo = performance.now(); pausar(false); if (!suenaYa()) return; const { m } = this, b = m.b, p = b.position, v = m.vida, cam = m.e.c; cam.updateMatrixWorld(); oyente(cam);
    const vel = b.vectorToLocalFrame(b.velocity), kmh = Math.abs(vel.x) * 3.6, gas = m.control.gas, fin = m.fin;
    // El motor sube de tono con la velocidad y ruge más al acelerar.
    const rpm = 0.78 + Math.min(kmh, 60) / 60 * 0.55 + gas * 0.1; for (const x of [this.motor, this.quieto, this.llantas, this.tanque, this.chorro, this.reversa]) x.en(p.x, p.y + 0.6, p.z);
    this.quieto.vol(fin ? 0.15 : Math.max(0.55 - kmh / 25, 0.1)).ritmo(0.95 + gas * 0.12); this.motor.vol(fin ? 0 : Math.min(kmh / 18, 1) * (0.45 + gas * 0.4)).ritmo(rpm);
    this.llantas.vol(Math.min(kmh / 35, 1) * (m.llueve || m.mision?.lluvia ? 0.9 : 0.55)).ritmo(0.8 + Math.min(kmh, 60) / 90);
    // El agua del tanque golpea las paredes cuando se mueve.
    this.tanque.vol(m.carga > 0.03 ? Math.min((m.oleaje ?? 0) * 1.2, 1) * (0.3 + m.carga * 0.7) : 0).ritmo(0.85 + (1 - m.carga) * 0.3);
    this.chorro.vol(m.para > 0 && (m.mision?.puntos?.[m.n]?.l || m.puntoLibre) ? 0.9 : 0); this.reversa.vol(vel.x < -0.4 && !fin ? 0.5 : 0);
    if (this.vel0 > 12 && kmh < 2 && !fin) this.aqui("frenos", p.x, p.y + 0.5, p.z, { vol: 0.7, cada: 3 }); if (m.control.freno && kmh > 18 && this.cada("freno", 4)) this.aqui("frenos", p.x, p.y, p.z, { vol: 0.35, ritmo: 1.15 }); this.vel0 = kmh;
    // Topes y el puente: la suspensión truena al pasar.
    for (const l of m.lomas) { const dentro = Math.abs(p.x - l.x) < l.r + 0.5 && Math.abs(p.z - l.z) < 5; if (dentro && !this.topes.has(l)) { this.topes.add(l); if (kmh > 3) this.aqui("tope", p.x, p.y, p.z, { vol: Math.min(0.4 + kmh / 25, 1.3) }); } else if (!dentro) this.topes.delete(l); }
    // El ambiente: de día pájaros, de noche grillos; con lluvia, la lluvia.
    const noche = m.esNoche, llueve = m.llueve || m.mision?.lluvia; this.lluvia.vol(llueve ? 0.85 : 0); this.aves.vol(!noche && !llueve ? 0.45 : 0); this.grillos.vol(noche && !llueve ? 0.5 : 0); this.viento.vol(0.12 + (v.ventea ?? 0) * 0.8 + Math.min(kmh / 80, 0.25));
    if (llueve && this.cada("trueno", 9 + Math.random() * 14)) suena(alguno("trueno1", "trueno2"), { vol: 0.6 + Math.random() * 0.5, ritmo: 0.85 + Math.random() * 0.3 });
    if (!noche && !llueve && this.cada("gallo", 50)) { const g = v.animales.find((a) => a.tipo === "gallina" && !a.mama); if (g && lejos(g, p.x, p.z) < 70) this.aqui("gallo", g.x, 0.6, g.z, { ref: 14 }); }
    const f = v.fiestaEn, g = v.fugaEn; this.fiesta.vol(f ? 0.8 : 0); if (f) this.fiesta.en(f[0], 2, f[1]); this.fuga.vol(g ? 0.9 : 0); if (g) this.fuga.en(g[0], 0.2, g[1]);
    this.animales(p, kmh); this.gente(p, t); this.autos(p);
  }
  animales(p, kmh) {
    const { vida: v } = this.m, ga = v.animales.find((a) => a.tipo === "gallina" && !a.mama); if (ga) this.gallinas.en(ga.x, 0.4, ga.z).vol(lejos(ga, p.x, p.z) < 40 ? 0.5 : 0);
    for (const a of v.animales) {
      const l = lejos(a, p.x, p.z); if (l > 45 || a.mama) continue; const asustado = a.corre && !a.antesCorre; a.antesCorre = a.corre;
      if (a.tipo === "perro" && (asustado || (a.sigue && Math.random() < 0.04) || (l < 18 && Math.random() < 0.0015))) this.aqui(alguno("perro1", "perro2", "perro3", "perro4"), a.x, 0.5, a.z, { vol: a.sigue ? 1 : 0.8, ritmo: 0.85 + a.k * 0.25, cada: 0.25, ref: 9 });
      else if (a.tipo === "gato" && (asustado || Math.random() < 0.0006)) this.aqui(alguno("gato1", "gato2"), a.x, a.sube ? 2.4 : 0.3, a.z, { vol: 0.6, cada: 2 });
      else if (a.tipo === "gallina" && asustado) this.aqui("gallinas", a.x, 0.3, a.z, { vol: 0.7, cada: 3 });
      else if (a.tipo === "burro") { if (Math.random() < 0.0005 || (asustado && kmh > 5)) this.aqui("burro", a.x, 1.3, a.z, { cada: 20, ref: 10 }); if (a.vel > 0.3 && l < 16 && (a.pisa = (a.pisa ?? 0) - 1 / 60) < 0) { a.pisa = 0.42 / a.vel; this.aqui("casco", a.x, 0, a.z, { vol: 0.35, ritmo: 0.9 + Math.random() * 0.2, cada: 0.01, ref: 3 }); } }
    }
    const pv = v.parvada; if (pv && pv.vuela > 13.9 && !pv.oyo) { pv.oyo = true; this.aqui("aleteo", pv.sitio[0], 1, pv.sitio[1], { vol: 1.1, ref: 9 }); } else if (pv && !pv.vuela) pv.oyo = false;
  }
  // Pasos, risas, toses y la escoba de quien barre.
  gente(p, t) {
    let barre = null, lb = 9e9; const c = this.m.e.c.position;
    for (const q of this.m.vida.personas) {
      if (q.conduce) continue; const l = Math.hypot(q.x - c.x, q.z - c.z); if (l > 16) { q.pisa = 0; continue; }
      if (q.vel > 0.35) { q.pisa = (q.pisa ?? Math.random() * 0.4) - 1 / 60; if (q.pisa < 0) { q.pisa = (q.nino ? 0.36 : 0.52) * Math.min(1.25 / q.vel, 1.4); this.aqui(alguno("paso1", "paso2", "paso3", "paso4", "paso5", "paso6"), q.x, 0, q.z, { vol: (q.vel > 2 ? 0.55 : 0.32) * (q.nino ? 0.7 : 1), ritmo: (q.mujer ? 1.12 : 0.95) + Math.random() * 0.1, cada: 0, ref: 2.5 }); } }
      if (q.act === "barre" && l < lb) { lb = l; barre = q; }
      if (q.ges === "rie" && !q.rio) { q.rio = true; this.aqui(q.nino ? "risa-n" : q.mujer ? "risa-m" : "risa-h", q.x, 1.5, q.z, { vol: 0.5, ref: 4, cada: 1.5 }); } else if (q.ges !== "rie") q.rio = false;
      if (!q.dicho && l < 12 && Math.random() < 0.00012) this.aqui(alguno("tos", "estornudo"), q.x, 1.5, q.z, { vol: 0.45, ref: 3, ritmo: q.mujer || q.nino ? 1.15 : 0.92, cada: 15 });
    }
    this.escoba.vol(barre ? 0.5 : 0); if (barre) this.escoba.en(barre.x, 0.2, barre.z);
  }
  autos(p) {
    const l = this.m.vida.coches.filter((k) => !k.bici && k.vel > 0.4).sort((a, b) => lejos(a, p.x, p.z) - lejos(b, p.x, p.z)).slice(0, 2);
    this.coches.forEach((x, i) => { const k = l[i]; if (!k) { x.vol(0); return; } x.en(k.x, 0.6, k.z).vol(Math.min(k.vel / 6, 1) * 0.7).ritmo(0.8 + k.vel / 20); });
  }
  parar() { clearInterval(this.vigila); for (const x of this.todos) x.parar(); pausar(false); }
}
