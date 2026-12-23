// Pedir hablando o con una frase escrita. Llena el formulario y la persona lo revisa: aquí no se manda nada.
import { hayMicrofono } from "./aparato.js";
import { entender } from "./entender.js";
import { h, icono, lista, litros, plural } from "./util.js";
import { app } from "./nucleo.js";

const Reconocer = hayMicrofono && (window.SpeechRecognition || window.webkitSpeechRecognition);
const HORAS = { manana: "de 8 a 12", tarde: "de 12 a 18", todo: "todo el día" };
const FALLAS = { "not-allowed": "Para usar tu voz, permite el micrófono en este sitio. También puedes escribirlo.", "no-speech": "No se escuchó nada. Intenta otra vez o escríbelo.",
  "audio-capture": "No se encontró un micrófono. Escríbelo aquí.", network: "Tu navegador no pudo convertir la voz en texto. Escríbelo aquí." };

function contar(r) {
  const cosas = [r.litros && litros(r.litros), r.espacio && `te caben ${litros(r.espacio)}`, r.personas && plural(r.personas, "persona", "personas"), r.horario && HORAS[r.horario],
    r.angosta === true && "calle angosta", r.angosta === false && "calle normal", ...(r.indicaciones ?? []).map((i) => app.info.indicaciones[i].toLowerCase())].filter(Boolean);
  return cosas.length ? `Entendí: ${lista(cosas)}. Revísalo antes de confirmar.` : "No encontré litros ni horario. Prueba con «Quiero dos mil litros en la tarde».";
}

export class Dictado {
  constructor(alEntender) {
    this.alEntender = alEntender;
    this.frase = h("textarea", { id: "frase", rows: "2", maxlength: "300", autocomplete: "off", enterkeyhint: "done", "aria-describedby": "frase-ejemplo",
      onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); this.leer(); } } });
    this.respuesta = h("p", { class: "entendido", role: "status", hidden: true });
    this.microfono = Reconocer && h("button", { type: "button", class: "boton microfono", "aria-pressed": "false", onclick: () => this.escuchar() }, icono("microfono"), h("span", {}, "Hablar"));
    this.el = h("section", { class: "dictado", "aria-labelledby": "titulo-dictado" },
      h("h2", { id: "titulo-dictado" }, h("label", { for: "frase" }, "Pídela como la dirías")),
      h("form", { onsubmit: (e) => { e.preventDefault(); this.leer(); } },
        h("p", { class: "nota", id: "frase-ejemplo" }, "Por ejemplo: «Quiero dos mil litros en la tarde y mi calle es angosta»."),
        h("div", { class: "con-frase" }, this.frase, this.microfono, h("button", { type: "submit", class: "boton tinta" }, "Llenar el pedido"))),
      this.respuesta,
      Reconocer && h("p", { class: "nota" }, "Con «Hablar», tu navegador convierte la voz en texto. En Chrome lo hace con un servicio de Google."));
  }
  responder(texto) { this.respuesta.textContent = texto; this.respuesta.hidden = false; }
  leer() {
    const r = entender(this.frase.value);
    if (Object.keys(r).length) this.alEntender(r);
    this.responder(contar(r));
  }
  escuchar() {
    if (this.oye) { this.oye.stop(); return; }
    const oye = (this.oye = new Reconocer()), texto = this.microfono.lastChild;
    let falla = null, algo = false;
    oye.lang = "es-MX";
    oye.interimResults = true;
    oye.onresult = (e) => { algo = true; this.frase.value = [...e.results].map((x) => x[0].transcript).join(" ").slice(0, 300); };
    oye.onerror = (e) => { falla = e.error; };
    oye.onend = () => {
      this.oye = null;
      this.microfono.setAttribute("aria-pressed", "false");
      texto.textContent = "Hablar";
      if (algo) this.leer(); else if (falla !== "aborted") this.responder(FALLAS[falla] ?? FALLAS["no-speech"]);
    };
    this.microfono.setAttribute("aria-pressed", "true");
    texto.textContent = "Te escucho…";
    this.respuesta.hidden = true;
    try { oye.start(); } catch { oye.onend(); }
  }
  quitar() { this.oye?.abort(); }
}
