// Arranque: registra las páginas, la barra de navegación y el menú.
import { LOCAL } from "./aparato.js";
import { dialogo, h, icono } from "./util.js";
import { app, mostrar, registrar } from "./nucleo.js";
import { abrirAjustes, aplicar } from "./ajustes.js";
import { instalar, sePuedeInstalar } from "./instalar.js";
import { invitar } from "./invitar.js";
import { buscar } from "./buscador.js";
import { presentar } from "./presentacion.js";
import { inicio } from "./paginas/inicio.js";
import { pedirAgua } from "./paginas/pedir.js";
import { viajes } from "./paginas/viajes.js";
import { seguimiento } from "./paginas/seguimiento.js";
import { cobro } from "./paginas/cobro.js";
import { recibo } from "./paginas/recibo.js";
import { pipero } from "./paginas/pipero.js";
import { resumen } from "./paginas/resumen.js";
import { laboratorio } from "./paginas/laboratorio.js";
import { comoFunciona, estado, gracias, noExiste, privacidad, verificar } from "./paginas/textos.js";
import { GRUPOS, herramientas } from "./paginas/herramientas.js";

for (const e of document.querySelectorAll("[data-icono]")) e.replaceWith(icono(e.dataset.icono));

// Páginas que se cargan hasta que alguien las abre.
const alAbrir = (cargar, nombre) => async () => {
  const pagina = await cargar().catch(() => { throw Object.assign(new Error("No se pudo cargar esta página. Revisa tu internet e intenta otra vez."), { codigo: 0 }); });
  return pagina[nombre]();
};

aplicar();
registrar("/", "", inicio);
registrar("/pedir", "Pedir agua", pedirAgua);
registrar("/viaje", "Viajes de hoy", viajes, true);
registrar("/casa", "Seguimiento", seguimiento, true);
registrar("/puerta", "En la puerta", () => cobro("puerta"), true);
registrar("/pagar", "Pagar", () => cobro("pagar"), true);
registrar("/recibo", "Recibo", recibo, true);
registrar("/pipero", "Panel del pipero", pipero, true);
registrar("/resumen", "Resumen del día", resumen, true);
registrar("/laboratorio", "Laboratorio de rutas", laboratorio);
registrar("/como-funciona", "Cómo funciona", comoFunciona);
registrar("/privacidad", "Aviso de privacidad", privacidad);
registrar("/verificar", "Comprobar un recibo", verificar);
registrar("/estado", "Estado del servicio", estado);
registrar("/gracias", "Gracias", gracias);
registrar("/herramientas", "Herramientas", herramientas);
registrar("/repartir", "Cuentas claras", alAbrir(() => import("./paginas/repartir.js"), "cuentasClaras"));
registrar("/medir", "¿Cuánta agua me queda?", alAbrir(() => import("./paginas/medir.js"), "medir"));
registrar("/cartel", "Cartel para la calle", alAbrir(() => import("./paginas/cartel.js"), "cartel"));
registrar("/reto", "Gánale a la ruta", alAbrir(() => import("./paginas/reto.js"), "reto"));
registrar("/trampas", "Intenta hacer trampa", alAbrir(() => import("./paginas/trampas.js"), "trampas"), true);
registrar("/hoja", "Hoja de ruta", alAbrir(() => import("./paginas/hoja.js"), "hoja"), true);
registrar("/estudio", "Estudio del agua", alAbrir(() => import("./estudio/motor.js"), "estudio"));
registrar("/documentos", "Documentos", alAbrir(() => import("./estudio/documentos.js"), "documentos"));
registrar("/gemelo", "Gemelo digital", alAbrir(() => import("./paginas/gemelo.js"), "gemelo"), true);
registrar("/mando", "Centro de mando", alAbrir(() => import("./paginas/mando.js"), "mando"), true);
registrar("/asistente", "Pregúntale a tu demo", alAbrir(() => import("./paginas/asistente.js"), "asistente"), true);
registrar("/riesgo", "Riesgo del día", alAbrir(() => import("./paginas/planeacion.js"), "riesgo"), true);
registrar("/semana", "Calendario de pipas", alAbrir(() => import("./paginas/planeacion.js"), "semana"));
registrar("/puntos", "Puntos de entrega", alAbrir(() => import("./paginas/planeacion.js"), "puntos"));
registrar("/prioridad", "¿A quién surtir primero?", alAbrir(() => import("./paginas/planeacion.js"), "prioridad"));
registrar("/turnos", "Turnos y cuentas", alAbrir(() => import("./paginas/planeacion.js"), "turnos"));
registrar("/bitacora", "Bitácora del agua", alAbrir(() => import("./paginas/registro.js"), "bitacora"));
registrar("/entrega", "Entrega firmada", alAbrir(() => import("./paginas/registro.js"), "entrega"));
registrar("/manejar", "Maneja la pipa", alAbrir(() => import("./paginas/manejo.js"), "manejo"));
registrar("/agua", "Laboratorio de agua", alAbrir(() => import("./paginas/agua.js"), "agua"));
registrar("/manguera", "Conecta la manguera", alAbrir(() => import("./paginas/manguera.js"), "manguera"));
registrar("*", "Esta página no existe", noExiste);

function abrirMenu() {
  const hacer = (texto, accion, dibujo) => h("li", {}, h("button", { type: "button", onclick: () => { d.close(); accion(); } }, icono(dibujo), texto));
  const d = dialogo("Más", h("ul", { class: "menu" }, hacer("Buscar", buscar, "lupa"), hacer("Ver la presentación", presentar, "empezar"), app.estado && hacer("Invitar a un vecino", () => invitar(), "compartir"), hacer("Ajustes", abrirAjustes, "ajustes"),
    sePuedeInstalar() && hacer("Instalar en este aparato", instalar, "bajar")),
  ...GRUPOS.map(([titulo, cosas]) => h("section", {}, h("h3", {}, titulo), h("ul", { class: "menu" }, cosas.map(([href, dibujo, que]) => h("li", {}, h("a", { href }, icono(dibujo), que)))))));
}
for (const b of document.querySelectorAll("[data-ajustes]")) b.addEventListener("click", abrirAjustes);
document.querySelector(".saltar").addEventListener("click", (e) => { e.preventDefault(); const m = document.getElementById("contenido"); m.focus({ preventScroll: true }); m.scrollIntoView(); });
document.getElementById("buscar").addEventListener("click", buscar);
document.getElementById("mas").addEventListener("click", abrirMenu);

if (!LOCAL && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* sin él, la app solo pierde el modo sin señal */ });
mostrar(false);
