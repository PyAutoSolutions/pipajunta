// Ajustes de este aparato: modo noche, letra, contraste, movimiento, sonido, voz y avisos.
import { hayAvisos } from "./aparato.js";
import { avisar, dialogo, guardado, h, icono } from "./util.js";
import { callar, sonar } from "./sonido.js";
import { narrar } from "./voces.js";
import { AVISOS, CASAS } from "./narrador.js";

const OPCIONES = [
  ["noche", "Modo noche", "Fondo oscuro para no deslumbrarte. El QR sigue en blanco para que se pueda leer."],
  ["letra", "Letra más grande", "Agranda todo el texto y los botones."],
  ["contraste", "Más contraste", "Para leer mejor bajo el sol."],
  ["quieto", "Sin animaciones", "Los cambios aparecen de golpe."],
  ["sonido", "Sonido y vibración", "Voces, sonidos de la calle y de los botones, y la vibración de los avisos."],
  ["voz", "Avisos en voz alta", "Una voz te dice «Casa 3. Pagado» para no tener que mirar la pantalla."],
  ["avisos", "Avisos del navegador", "Te avisa aunque estés en otra pestaña, mientras esta siga abierta."],
  ["realismo", "Luces y sombras avanzadas", "Sombras de contacto, resplandor y rayos de sol en el 3D. Apágalo si tu aparato va lento."],
];
const valores = { noche: false, letra: false, contraste: false, quieto: false, sonido: true, voz: false, avisos: false, realismo: true, ...guardado.leer("ajustes", {}) };

export function aplicar() {
  const c = document.documentElement.classList;
  c.toggle("noche", valores.noche);
  c.toggle("letra-grande", valores.letra);
  c.toggle("contraste", valores.contraste);
  c.toggle("sin-movimiento", valores.quieto);
}

// ---------- sonido, voz y avisos ----------

// Los avisos hablan con la voz grabada del narrador, no con la del celular.
function hablar(texto, casa) { return narrar(casa ? [CASAS[casa - 1], texto] : texto, { espera: 3 }); }

export function festejar(que, texto, casa) {
  if (valores.sonido) {
    sonar(que === "pago" ? "moneda" : "aviso");
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(que === "pago" ? [90, 60, 180] : [120]);
  }
  if (valores.voz && valores.sonido) hablar(que === "pago" ? AVISOS.pago : que === "va" ? AVISOS.va : AVISOS.llega, casa <= 12 ? casa : 0);
  if (valores.avisos && document.hidden && window.Notification?.permission === "granted") {
    navigator.serviceWorker?.ready.then((r) => r.showNotification("PipaJunta", { body: texto, icon: "/estatico/icono-192.png", tag: que }));
  }
}

// ---------- ventana de ajustes ----------

async function cambiar(clave, caja) {
  if (clave === "avisos" && caja.checked) {
    const permiso = "Notification" in window && navigator.serviceWorker ? await Notification.requestPermission() : "no";
    if (permiso !== "granted") {
      caja.checked = false;
      avisar(permiso === "no" ? "Este navegador no permite avisos." : "Para activarlos, permite los avisos de este sitio en tu navegador.");
      return;
    }
  }
  valores[clave] = caja.checked;
  if (clave === "sonido") callar(!caja.checked);
  if (clave === "voz" && caja.checked) setTimeout(() => hablar(AVISOS.voz), 120);
  if (clave === "realismo" && caja.checked) sessionStorage.removeItem("sin-efectos");
  guardado.poner("ajustes", valores);
  aplicar();
}

export function abrirAjustes() {
  dialogo("Ajustes", h("p", { class: "nota" }, "Se guardan solo en este aparato."),
    h("ul", { class: "interruptores" }, OPCIONES.filter(([clave]) => clave !== "avisos" || hayAvisos).map(([clave, nombre, para]) => {
      const caja = h("input", { type: "checkbox", id: `ajuste-${clave}`, checked: valores[clave], role: "switch" });
      caja.addEventListener("change", () => cambiar(clave, caja));
      return h("li", {}, h("label", { for: caja.id }, h("strong", {}, nombre), h("span", {}, para)), caja);
    })));
}
