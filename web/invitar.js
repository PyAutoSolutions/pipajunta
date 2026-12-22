// Abrir la misma demo en otro aparato: para pagar desde el celular o para que otro vecino pida agua.
import { avisar, copiar, compartir, dialogo, h, icono, plural, porWhatsApp } from "./util.js";
import { liga, LOCAL } from "./aparato.js";
import { app, boton } from "./nucleo.js";
import { dibujarQR } from "./qr.js";

export function invitar(titulo = "Invita a tus vecinos") {
  const e = app.estado;
  if (!LOCAL && !e?.enlace) { avisar("Necesitas conexión para invitar."); return; }
  const url = liga(e.enlace ?? "/");
  const texto = "Vamos a compartir una pipa de agua. Entra, pide tus litros y cada quien paga lo suyo. Es una demo con datos ficticios:";
  dialogo(titulo,
    h("p", {}, LOCAL ? "Quien abra este enlace entra a PipaJunta con su propia demo. La tuya se queda en este aparato." : "Quien abra este enlace entra a esta misma demo. Lo que haga se ve aquí al momento, y al revés."),
    h("div", { class: "invitacion" }, dibujarQR(url, "Código para abrir esta demo en otro aparato", "qr chico"),
      h("div", { class: "pila" },
        h("p", { class: "nota" }, "Este código abre PipaJunta. No es un cobro."),
        h("a", { class: "boton principal", href: porWhatsApp(`${texto} ${url}`), target: "_blank", rel: "noopener" }, icono("mensaje"), "Mandar por WhatsApp"),
        boton("Compartir", () => compartir({ titulo: "PipaJunta", texto, url }), "", icono("compartir")),
        boton("Copiar enlace", () => copiar(url), "discreto"))),
    !LOCAL && h("p", { class: "nota" }, `${plural(e.pantallas || 1, "pantalla abierta", "pantallas abiertas")} en este momento. Quien tenga el enlace puede pedir, cambiar y cancelar, así que compártelo solo con quien quieras.`));
}
