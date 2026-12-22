// Intenta hacer trampa: manda intentos de verdad al servidor y enseña qué contestó. Ninguno puede cambiar un pedido.
import { LOCAL, traer } from "../aparato.js";
import { esperar, h, icono, litros, quieto } from "../util.js";
import { app, boton, cambiar, casas, refrescar, todas } from "../nucleo.js";

// A diferencia de pedir(), aquí un error es la respuesta que se quiere ver.
async function intentar(metodo, ruta, cuerpo, encabezados = {}) {
  const r = await traer(ruta, { method: metodo, headers: { ...(cuerpo && { "Content-Type": "application/json" }), ...encabezados }, body: cuerpo && JSON.stringify(cuerpo) });
  const datos = await r.json().catch(() => null);
  return { codigo: r.status, texto: datos?.error ?? "", datos, rechazado: r.status >= 400 };
}
const sinPagar = (e) => todas(e).find((p) => !["pagado", "descargado"].includes(p.estado));
const completo = (p) => ({ litros: p.litros_pedidos, espacio_libre: p.espacio_libre, horario: "todo", lat: p.lat, lng: p.lng, angosta: p.angosta, indicaciones: p.indicaciones });

const INTENTOS = [
  { titulo: "Descargar sin pagar", que: (e) => `Se le pide al servidor terminar la descarga de la casa ${sinPagar(e).casa}, que no ha pagado.`, puede: sinPagar,
    hacer: (e) => intentar("POST", `/api/pedidos/${sinPagar(e).id}/descarga`) },
  { titulo: "Marcarla como pagada", que: (e) => `Se manda el pedido de la casa ${sinPagar(e).casa} con un dato de más: estado «pagado».`, puede: sinPagar,
    hacer: (e) => intentar("PUT", `/api/pedidos/${sinPagar(e).id}`, { ...completo(sinPagar(e)), estado: "pagado" }) },
  { titulo: "Cambiar el monto", que: () => "Se pide un cobro y el navegador propone cuánto pagar.", puede: sinPagar,
    hacer: (e) => intentar("POST", `/api/pedidos/${sinPagar(e).id}/cobro`, { litros: sinPagar(e).litros, monto: 0 }) },
  { titulo: "Inventar un aviso de pago", que: () => "Se manda un aviso como los de pey, pero con una firma inventada.", puede: () => true,
    async hacer() {
      const r = await intentar("POST", "/webhooks/pey", { type: "codi.qr.payment_received", amount: 0.01, codiQrId: "inventado", transactionId: "inventada", datePaid: Math.floor(Date.now() / 1000) },
        { "webhook-id": `trampa-${Date.now()}`, "webhook-timestamp": String(Math.floor(Date.now() / 1000)), "webhook-signature": `v1,${btoa("esta firma no la hizo pey, la hizo tu navegador")}`, "x-pipajunta-prueba": "1" });
      return { ...r, texto: r.datos?.resultado === "sin_configurar" ? "Los avisos todavía no están conectados en esta demo. No se acepta ninguno." : "La firma no es de pey. El aviso se tira sin leerlo." };
    } },
  { titulo: "Cancelar el pedido de otra persona", que: () => "Se usa el número de un pedido que no es de tu sesión.", puede: () => true,
    hacer(e) {
      const mios = todas(e).map((p) => p.id), antes = Math.min(...mios) - 1;
      return intentar("POST", `/api/pedidos/${antes > 0 ? antes : Math.max(...mios) + 1000}/cancelar`);
    } },
  { titulo: "Saltarte la fila", que: (e) => `Se dice que la pipa ya llegó a la casa ${ultima(e).casa}, aunque antes van otras.`, puede: (e) => ultima(e),
    hacer: (e) => intentar("POST", `/api/pedidos/${ultima(e).id}/llegada`) },
  { titulo: "Pedir más de lo que cabe", que: () => `Se piden ${litros(5000)} para un tinaco donde caben ${litros(1000)}.`, puede: () => true,
    hacer: () => intentar("POST", "/api/pedidos", { litros: 5000, espacio_libre: 1000, horario: "todo", lat: app.info.salida[0], lng: app.info.salida[1], angosta: false, indicaciones: [] }) },
  { titulo: "Meter código en un mensaje", que: () => "Se manda una etiqueta de HTML en lugar de un mensaje.", puede: () => true,
    hacer: (e) => intentar("POST", `/api/pedidos/${todas(e)[0].id}/mensaje`, { de: "vecino", codigo: "<b>hola</b>" }) },
  { titulo: "Falsificar un recibo", que: (e) => (pagada(e) ? `Se toma el recibo de la casa ${pagada(e).casa} y se le cambian los litros.` : "Se inventa un recibo con su folio y su código."), puede: () => true,
    async hacer(e) {
      const real = pagada(e)?.pago.verificar.split("?")[1].replace(/\bl=\d+/, "l=9000") ?? `f=PJ-261215-7K4MX&m=1&t=${Math.floor(Date.now() / 1000)}&l=9000&c=0123456789`;
      const r = await intentar("GET", `/api/verificar?${real}`);
      return { ...r, rechazado: r.datos?.autentico === false || r.codigo >= 400, texto: r.datos?.autentico === false ? "Ese recibo no es auténtico." : r.texto };
    } },
];
// La última parada de un viaje a la que todavía no le toca.
function ultima(e) { return e.viajes.filter((v) => v.paradas.filter((p) => p.estado !== "descargado").length > 1).map((v) => v.paradas.at(-1)).find((p) => p.estado === "asignado"); }
function pagada(e) { return casas(e).find((p) => p.pago); }
const huella = (e) => JSON.stringify(todas(e).map((p) => [p.id, p.estado, p.litros, p.total]).sort());

export function trampas() {
  const marcador = h("p", { class: "cifra-grande", "aria-live": "polite" }), igual = h("p", { class: "permiso", hidden: true }, icono("listo"), h("span", {}));
  const resultados = new Map(), filas = INTENTOS.map((t) => ({ t, que: h("p"), respuesta: h("div", { class: "respuesta" }), el: null }));
  let antes = null;

  async function probar(f) {
    await refrescar();
    const e = app.estado;
    if (!f.t.puede(e)) { cambiar(f.respuesta, h("p", { class: "nota" }, "En tu demo ya no queda una casa para probar esto. Empieza de nuevo desde Viajes.")); return; }
    antes ??= huella(e);
    const r = await f.t.hacer(e);
    resultados.set(f.t, r.rechazado);
    cambiar(f.respuesta, h("span", { class: `estado ${r.rechazado ? "pagado" : "cancelado"}` }, icono(r.rechazado ? "escudo" : "alerta"), r.rechazado ? "Rechazado" : "Esto no debió pasar"),
      h("p", {}, `${r.codigo === 200 ? "El servidor contestó" : `El servidor contestó con el código ${r.codigo}`}: «${r.texto || "No"}»`));
    contar();
  }
  function contar() {
    const bien = [...resultados.values()].filter(Boolean).length;
    marcador.replaceChildren(h("strong", {}, resultados.size ? `${bien} de ${resultados.size}` : `${INTENTOS.length} trampas`), h("span", {}, resultados.size ? "intentos rechazados por el servidor." : "para llevarse agua gratis. Pruébalas todas o una por una."));
  }
  const todosLosIntentos = boton("Probar todas", async () => {
    igual.hidden = true;
    resultados.clear();
    antes = null;
    filas.forEach((f) => f.respuesta.replaceChildren());
    for (const f of filas) { await probar(f); await esperar(quieto() ? 0 : 260); }
    await refrescar();
    igual.lastChild.textContent = antes === huella(app.estado) ? "Tu demo sigue igual: ningún pedido cambió de estado, de litros ni de precio." : "Algo cambió en tu demo mientras probabas, quizá desde otra pantalla.";
    igual.hidden = false;
  }, "principal", icono("escudo"));
  contar();
  return {
    el: h("div", { class: "ancho pagina-trampas" },
      h("div", {}, h("h1", {}, "Intenta hacer trampa"), h("p", { class: "entrada" }, LOCAL ? "Los intentos son de verdad: cada botón se lo manda al servidor que esta versión trae adentro, con las mismas reglas que el que cobra, y te enseña lo que contesta." : "Los intentos son de verdad: cada botón se lo manda al mismo servidor que cobra y te enseña lo que contesta."),
        h("div", { class: "trampas-arriba" }, marcador, todosLosIntentos), igual),
      h("ol", { class: "intentos" }, filas.map((f) => (f.el = h("li", {}, h("h2", {}, f.t.titulo), f.que, f.respuesta, boton("Intentar", () => probar(f), "chico")))))),
    pintar(e) { for (const f of filas) f.que.textContent = f.t.puede(e) ? f.t.que(e) : ""; },
  };
}
