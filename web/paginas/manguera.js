// Conecta la manguera: una cuerda de 36 nudos con peso, piso y presión. Al conectarla, el agua pasa de la pipa al tinaco.
import { h, icono, litros, nivelar, numero, plural, puede3D } from "../util.js";
import { boton } from "../nucleo.js";
import { Ciclo, sonar } from "../sonido.js";

export function manguera() {
  const esc = h("div", { class: "escena-manguera" }), texto = h("p", { class: "resultado-estudio", "aria-live": "polite" }), detalle = h("p", { class: "entrada" }), cronometro = h("dd"), tirada = h("dd"), recibidos = h("dd"), flujo = h("input", { type: "range", id: "flujo-m", min: "60", max: "500", step: "10" }), cuanto = h("output", { for: "flujo-m" });
  let mundo; flujo.value = 220; const bomba = new Ciclo("bomba"), chorro = new Ciclo("chorro"), tinaco = new Ciclo("chorro", { grave: 900 }); const poner = () => { nivelar(flujo); cuanto.textContent = `${flujo.value} L/min`; if (mundo) mundo.flujo = Number(flujo.value); }; flujo.addEventListener("input", poner); poner();
  const llave = boton("Abrir la válvula", () => { if (!mundo) return; mundo.abierta = !mundo.abierta; llave.lastChild.textContent = mundo.abierta ? "Cerrar la válvula" : "Abrir la válvula"; sonar("lata", { vol: 0.5, ritmo: 1.4 }); mundo.e.andar(); }, "principal", icono("gota"));
  // Cada tanto pasa algo que cambia la presión.
  const suceso = h("p", { class: "suceso", role: "status", hidden: true }), SUCESOS = [["Alguien pisó la manguera: casi no sale agua", "alerta", 0.15], ["Bajó la luz y la bomba perdió fuerza", "pausa", 0.5], ["La bomba agarró presión", "gota", 1.9], ["Se tapó el filtro de la bomba", "ajustes", 0.3], ["El pipero le subió a la bomba", "pipa", 1.5]]; let reloj, fin, ultimo = -1;
  const pasa = () => { if (!mundo) return; let i; do i = Math.floor(Math.random() * SUCESOS.length); while (i === ultimo); ultimo = i; const [t, d, r] = SUCESOS[i]; mundo.racha = r; sonar(r < 1 ? "aviso" : "motor-quieto", { vol: 0.5 }); suceso.replaceChildren(icono(d), h("span", {}, t)); suceso.hidden = false; clearTimeout(fin); fin = setTimeout(() => { mundo.racha = 1; suceso.hidden = true; }, 5000); mundo.e.andar(); };
  const turno = () => { reloj = setTimeout(() => { if (mundo?.abierta && !document.hidden) pasa(); turno(); }, 9000 + Math.random() * 9000); };
  return {
    el: h("div", { class: "ancho pagina-manejo" }, h("div", { class: "cabeza-estudio" }, h("h1", {}, "Conecta la manguera"), h("p", { class: "entrada" }, "Jala la punta amarilla hasta la entrada del tinaco y abre la válvula. Si la abres suelta, la presión la avienta.")), h("div", { class: "con-suceso" }, esc, suceso),
      h("div", { class: "botones" }, llave, boton("Conectarla sola", () => mundo?.solo(), "", icono("enlace")), boton("Empezar otra vez", () => { mundo?.reiniciar(); llave.lastChild.textContent = "Abrir la válvula"; }, "", icono("deshacer")), boton("Que pase algo", pasa, "", icono("dado"))),
      h("div", { class: "dos-estudio" }, h("section", { class: "tarjeta" }, h("div", { class: "campo" }, h("label", { for: "flujo-m" }, "Presión de la bomba"), h("div", { class: "con-rango" }, flujo, cuanto)), h("p", { class: "nota" }, "El tiempo va 30 veces más rápido que en la vida real.")), h("section", { class: "tarjeta" }, texto, detalle, h("dl", { class: "cifras" }, h("div", {}, h("dt", {}, "Recibidos"), recibidos), h("div", {}, h("dt", {}, "Tirados"), tirada), h("div", {}, h("dt", {}, "Tiempo real"), cronometro))))),
    async montar() {
      if (!puede3D()) { texto.textContent = "Este aparato no puede mostrar el 3D."; return; }
      try { const { Conexion } = await import("../tres/conexion.js"); if (!esc.isConnected) return; turno(); mundo = new Conexion(esc, (d) => { if (texto.textContent !== d.t) texto.textContent = d.t; if (detalle.textContent !== d.d) detalle.textContent = d.d; recibidos.textContent = litros(d.llegaron); tirada.textContent = litros(d.tirados); cronometro.textContent = plural(Math.round(d.min), "minuto", "minutos"); const corre = mundo?.abierta && /Llenando|tirando/.test(d.t), f = (mundo?.flujo ?? 220) * (mundo?.racha ?? 1); bomba.vol(mundo?.abierta ? 0.55 : 0).ritmo(0.7 + Math.min(f, 600) / 900); chorro.vol(corre && /tirando/.test(d.t) ? 0.5 + Math.min(f, 500) / 1000 : 0).ritmo(0.85 + Math.min(f, 500) / 1500); tinaco.vol(corre && /Llenando/.test(d.t) ? 0.7 : 0); if (d.t === "¡Tinaco lleno!" && !mundo.lleno) { mundo.lleno = true; sonar("exito"); } }); poner(); if (location.hash === "#probar") globalThis.__man = mundo; } catch (e) { console.error(e); texto.textContent = "No se pudo cargar el 3D."; }
    },
    quitar: () => { clearTimeout(reloj); clearTimeout(fin); for (const x of [bomba, chorro, tinaco]) x.parar(); mundo?.quitar(); },
  };
}
