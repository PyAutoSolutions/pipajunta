// 6. Recibo: se puede compartir, guardar como imagen, imprimir y comprobar.
import { IMPRIMIR, imprimir, liga } from "../aparato.js";
import { compartir, compartirImagen, copiar, h, icono, litros, pesos } from "../util.js";
import { boton, cambiar, datos, enlace, viajeDe } from "../nucleo.js";
import { confirmacion, paraLaProxima, siCambia } from "../piezas.js";
import { dibujarQR, pintarQR } from "../qr.js";
import { Guia } from "../guia.js";
import { elegido } from "./cobro.js";
import { recepcion } from "./seguimiento.js";

const fecha = (s) => new Date(s * 1000).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" });

function filasDe(p, v) {
  return [["Folio", p.pago.folio], ["Casa", `Casa ${p.casa}, ${v.pipa}`], ["Litros", litros(p.litros)], ["Total del ejemplo", pesos(p.total)],
    ["Cobro real", pesos(p.pago.monto)], ["Pagado con", { qr: "QR de CoDi", celular: "CoDi en el celular", enlace: "Enlace de pago" }[p.pago.metodo]], ["Hora del pago", fecha(p.pago.pagado_en)],
    ["Referencia", p.pago.referencia], ["Entrega", p.estado === "descargado" ? "Descargado" : "Pagado, falta descargar"]];
}
const enTexto = (filas) => "Recibo de PipaJunta\n" + filas.map((f) => f.join(": ")).join("\n") + "\nDatos ficticios. El cobro de la demo es real.";

// El recibo como imagen, para mandarlo por mensaje.
async function imagen(filas, url) {
  await Promise.all(["700 64px 'Barlow Condensed'", "600 34px Barlow", "400 34px Barlow"].map((f) => document.fonts.load(f)));
  const c = document.createElement("canvas"), W = 1080, alto = 300 + filas.length * 78 + 440;
  c.width = W;
  c.height = alto;
  const x = c.getContext("2d");
  x.fillStyle = "#F3F7F8"; x.fillRect(0, 0, W, alto);
  x.fillStyle = "#10262E"; x.fillRect(0, 0, W, 190);
  x.fillStyle = "#FFC21A"; x.fillRect(0, 190, W, 14);
  x.fillStyle = "#fff"; x.font = "700 92px 'Barlow Condensed'"; x.fillText("PipaJunta", 70, 125);
  x.font = "600 44px 'Barlow Condensed'"; x.textAlign = "right"; x.fillText("Recibo", W - 70, 122);
  filas.forEach(([a, b], i) => {
    const y = 290 + i * 78;
    x.textAlign = "left"; x.fillStyle = "#47606A"; x.font = "400 34px Barlow"; x.fillText(a, 70, y);
    x.textAlign = "right"; x.fillStyle = "#10262E"; x.font = "600 34px Barlow"; x.fillText(b, W - 70, y, 640);
    x.fillStyle = "#C5D3D8"; x.fillRect(70, y + 24, W - 140, 2);
  });
  const y = 290 + filas.length * 78;
  pintarQR(x, url, 70, y, 340);
  x.textAlign = "left"; x.fillStyle = "#10262E"; x.font = "600 34px Barlow"; x.fillText("Escanéalo para comprobar", 450, y + 90); x.fillText("que este recibo es auténtico.", 450, y + 136);
  x.fillStyle = "#47606A"; x.font = "400 30px Barlow"; x.fillText("Casa, litros y total son ficticios.", 450, y + 210); x.fillText("El cobro real no se devuelve.", 450, y + 252);
  return new Promise((r) => c.toBlob(r, "image/png"));
}

export function recibo() {
  const guia = new Guia(), cuerpo = h("div"), si = siCambia();
  return {
    el: h("div", { class: "ancho recibo" }, h("h1", {}, "Recibo"), cuerpo, guia.el),
    pintar(e) {
      const p = elegido(e);
      guia.pintar(e);
      const v = p && viajeDe(e, p);
      si([p, v?.paradas.map((x) => x.estado)], () => {
        if (!p?.pago) {
          cambiar(cuerpo, h("p", {}, "Esta casa todavía no tiene un pago confirmado."), h("div", { class: "botones" }, p && enlace("Ver el cobro", `/puerta?p=${p.id}`, "principal"), enlace("Volver a los viajes", "/viaje")));
          return;
        }
        const filas = filasDe(p, v), url = liga(p.pago.verificar), siguiente = v.paradas.find((x) => x.estado === "asignado");
        cambiar(cuerpo,
          h("div", { class: "hoja" }, datos(filas, ""),
            h("div", { class: "comprobante" }, dibujarQR(url, "Código para comprobar este recibo", "qr chico"), h("p", {}, "Quien escanee este código puede comprobar que el recibo es auténtico. No es un cobro."))),
          p.estado === "descargado" && recepcion(p, v),
          h("div", { class: "botones" },
            p.estado === "pagado" && enlace("Terminar la descarga", `/puerta?p=${p.id}`, "pagado"),
            siguiente && p.estado === "descargado" && enlace(`Seguir a la casa ${siguiente.casa}`, `/puerta?p=${siguiente.id}`, "llego"),
            boton("Compartir", () => compartir({ titulo: `Recibo ${p.pago.folio}`, texto: enTexto(filas), url }), "", icono("compartir")),
            boton("Mandar como imagen", async () => compartirImagen(`recibo-${p.pago.folio}.png`, await imagen(filas, url), `Recibo ${p.pago.folio}`), "", icono("bajar")),
            boton("Copiar", () => copiar(`${enTexto(filas)}\n${url}`)),
            boton(IMPRIMIR, () => imprimir("Recibo"), "", icono("imprimir")),
            enlace("Volver a los viajes", "/viaje", "discreto")),
          h("p", { class: "nota" }, "Las casas, los litros y el total del ejemplo son ficticios. El cobro real llegó a una cuenta de pruebas y no se devuelve."),
          p.estado === "descargado" && paraLaProxima(p),
          h("section", { class: "como-se-confirmo" }, h("h2", {}, "Así se confirmó este pago"), confirmacion(p)));
      });
    },
  };
}
