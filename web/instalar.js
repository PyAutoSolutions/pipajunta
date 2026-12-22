// Poner PipaJunta en la pantalla de inicio. Android lo ofrece; en iPhone se hace desde el menú de compartir.
import { LOCAL } from "./aparato.js";
import { dialogo, h } from "./util.js";

let oferta = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); oferta = e; });
addEventListener("appinstalled", () => { oferta = null; });

const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const yaInstalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

export const sePuedeInstalar = () => !LOCAL && !yaInstalada() && (oferta !== null || esIphone());
export function instalar() {
  if (oferta) { oferta.prompt(); oferta = null; return; }
  dialogo("Instalar PipaJunta", h("p", {}, "Queda como una app más y abre aunque no tengas señal."),
    h("ol", { class: "numerada" }, h("li", {}, "Toca el botón de compartir de Safari."), h("li", {}, "Elige «Agregar a inicio»."), h("li", {}, "Confirma con «Agregar».")));
}
