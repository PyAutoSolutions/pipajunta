// Todo lo que se puede hacer, en un solo lugar. El menú del celular usa la misma lista.
import { h, icono } from "../util.js";

export const GRUPOS = [
  ["Para usar hoy en tu calle", [
    ["/repartir", "cuentas", "Cuentas claras", "Divide una pipa de verdad entre vecinos y manda la cuenta por WhatsApp."],
    ["/medir", "tinaco", "¿Cuánta agua me queda?", "Para cuántos días te alcanza y cuándo te conviene pedir."],
    ["/cartel", "cartel", "Cartel para la calle", "Con los litros que faltan y un código para apuntarse."]]],
  ["Simuladores con física real", [
    ["/manejar", "volante", "Maneja la pipa", "16 misiones, una colonia viva y sucesos al azar."],
    ["/agua", "pecera", "Laboratorio de agua", "24 experimentos con agua de partículas que tú mueves."],
    ["/manguera", "manguera", "Conecta la manguera", "Jálala, colócala y llena el tinaco."]]],
  ["Estudio y documentos", [
    ["/estudio", "grafica", "Estudio del agua", "40 calculadoras para la casa, los vecinos, el pipero y la colonia."],
    ["/documentos", "documento", "Documentos", "Acuerdos, constancias, cartas y bitácoras listos para imprimir."],
    ["/bitacora", "cuaderno", "Bitácora del agua", "Anota tus niveles y descubre cuánto gastas."],
    ["/entrega", "firma", "Entrega firmada", "Revisa la pipa, firma con el dedo y guarda la constancia."],
    ["/turnos", "reloj", "Turnos y cuentas", "Reparte tareas y salda quién le debe a quién."]]],
  ["Para operar el día", [
    ["/gemelo", "cubo", "Gemelo digital", "La pipa de tu demo en 3D y en vivo."],
    ["/mando", "pantalla", "Centro de mando", "Mapa en 3D, llegadas y alertas en una sola pantalla."],
    ["/asistente", "microfono", "Pregúntale a tu demo", "¿A qué hora llega la casa 4? Contesta con tus datos."]]],
  ["Para planear", [
    ["/riesgo", "alerta", "Riesgo del día", "Qué tan probable es que todos reciban a tiempo."],
    ["/semana", "calendario", "Calendario de pipas", "Junta los pedidos de cuatro semanas."],
    ["/puntos", "pin", "Puntos de entrega", "Dónde conviene parar cuando la pipa no entra a la calle."],
    ["/prioridad", "podio", "¿A quién surtir primero?", "Un orden claro cuando no alcanza para todos."]]],
  ["Para probar el optimizador", [
    ["/laboratorio", "ruta", "Laboratorio de rutas", "Pon casas y pipas donde quieras y mira cómo se reparten."],
    ["/reto", "trofeo", "Gánale a la ruta", "Arma tú el recorrido y compáralo con el de PipaJunta."]]],
  ["Para desconfiar", [
    ["/trampas", "antifaz", "Intenta hacer trampa", "Manda intentos de verdad al servidor y mira qué te contesta."],
    ["/verificar", "recibo", "Comprobar un recibo", "Con su código o con el enlace que te mandaron."],
    ["/estado", "semaforo", "Estado del servicio", "Si los cobros están conectados y cuánto tardan los avisos."],
    ["/privacidad", "candado", "Aviso de privacidad", "Qué se guarda, cuándo se borra y cómo descargarlo."]]],
  ["De esta demo", [
    ["/casa", "casa", "Seguir una casa", "En qué va su pedido y a qué hora llega la pipa."],
    ["/hoja", "imprimir", "Hoja de ruta", "Las paradas de una pipa, para llevarlas en papel."],
    ["/como-funciona", "dinero", "Cómo funciona", "El camino del dinero, del precio y de la ruta."]]],
];

export const herramientas = () => ({ el: h("div", { class: "ancho pagina-herramientas" },
  h("div", {}, h("h1", {}, "Herramientas"), h("p", { class: "entrada" }, "Las cuentas y el cálculo de tu tinaco sirven con pipas de verdad: no te registras y lo que escribas no sale de tu aparato.")),
  h("div", { class: "grupos" }, GRUPOS.map(([titulo, cosas]) => h("section", {}, h("h2", {}, titulo),
    h("ul", {}, cosas.map(([href, dibujo, que, para]) => h("li", {}, h("a", { href }, icono(dibujo), h("span", {}, h("strong", {}, que), h("span", {}, para))))))))) ) });
