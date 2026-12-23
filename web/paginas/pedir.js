// 2. Pedir agua.
import { avisar, h } from "../util.js";
import { conDemo, hacer, ir, parametro } from "../nucleo.js";
import { Dictado } from "../dictado.js";
import { formularioPedido } from "../formulario.js";

// «¿Cuánta agua me queda?» manda aquí los litros que ya calculó.
const deLaDireccion = (nombre, maximo) => { const n = Number(parametro(nombre)); return Number.isInteger(n) && n >= 500 && n <= maximo ? n : undefined; };

export function pedirAgua() {
  const litros = deLaDireccion("litros", 5000), espacio = deLaDireccion("espacio", 50_000);
  const f = formularioPedido({
    inicial: { litros: litros ?? 2000, espacio: espacio ?? Math.max(2500, litros ?? 0), horario: "todo", angosta: false, indicaciones: [], punto: [19.3665, -99.2822] },
    texto: "Confirmar pedido",
    async alEnviar(datos) {
      try {
        await conDemo();
        await hacer("POST", "/api/pedidos", datos);
        await ir("/viaje");
      } catch (e) { avisar(e.message, "mal"); }
    },
  });
  const dictado = new Dictado(f.poner);
  return { el: h("div", { class: "ancho" }, h("h1", {}, "Pedir agua"), dictado.el, f.el), montar: f.montar, quitar: () => { dictado.quitar(); f.quitar(); } };
}
