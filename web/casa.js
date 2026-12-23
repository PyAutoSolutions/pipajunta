// La casa con su tinaco en la azotea, o con su cisterna: una foto del modelo en 3D con su número y el nivel del agua.
import { h } from "./util.js";

const FOTOS = [1, 2, 3, 4, 5].map((n) => new URL(`fotos/casa${n}.webp`, import.meta.url).href);

export class CasaDibujo {
  constructor({ numero = null, cisterna = false, etiqueta = null } = {}) {
    this.agua = h("i");
    this.el = h("span", { class: `casa-dibujo${cisterna ? " con-cisterna" : ""}`, role: etiqueta ? "img" : null, "aria-label": etiqueta, "aria-hidden": etiqueta ? null : "true" },
      h("img", { src: FOTOS[((numero ?? 1) - 1) % 5], alt: "", width: "520", height: "620", decoding: "async" }),
      numero != null && h("b", { class: "placa-casa" }, String(numero)), h("span", { class: "nivel-casa" }, this.agua));
    this.poner(0.2, false);
  }
  // nivel: de 0 a 1. encendida: si la casa ya está dentro de la pipa.
  poner(nivel, encendida) {
    this.agua.style.transform = `scaleY(${Math.min(Math.max(nivel, 0), 1)})`;
    this.el.classList.toggle("encendida", encendida);
  }
}
