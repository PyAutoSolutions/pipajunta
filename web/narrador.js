// Guion del narrador. Cada texto tiene su grabación en voces/ (se hacen con voces/hacer.py).
export const PRESENTACION = [["/", "Cuando falta el agua, una familia paga una pipa completa aunque necesite poquita."], ["/viaje", "PipaJunta junta los pedidos y arma la ruta más corta que encuentra."], ["/gemelo", "Cada casa tiene su parte del tanque. Aquí se ve en vivo y en 3D."], ["/pipero", "El pipero ve su siguiente parada y cobra los litros exactos."], ["/como-funciona", "El pago va directo al pipero con CoDi. La descarga se abre cuando llega la confirmación."], ["/trampas", "Nadie puede marcar un pedido como pagado a mano. Se puede comprobar aquí."], ["/repartir", "Y la cuenta entre vecinos ya sirve hoy, con cualquier pipa."], ["/resumen", "Una pipa, varias casas, cada quien paga sus litros."]];
// Lo que se oye al tocar la bocina que está junto al título de cada página.
export const PAGINAS = {
  "/": "Bienvenido a PipaJunta. Cuando falta el agua, juntamos los pedidos de tu colonia, armamos la ruta y a cada casa se le cobra solo lo suyo.",
  "/viaje": "Estos son los viajes de hoy. Arriba ves cada pipa con las casas que le tocan, y a un lado, el mapa con su recorrido. Si cancelas una casa, la ruta se acomoda sola.",
  "/pedir": "Aquí pides tu agua. Marca un punto en el mapa, di cuántos litros necesitas y a qué hora puedes recibirla. También puedes dictarlo con tus palabras.",
  "/pipero": "Este es el panel del pipero. Muestra a dónde va, cuántos litros deja y cuánto se cobra. Cuando llega el pago, se abre la descarga.",
  "/resumen": "Este es el resumen del día: cuánto ahorró cada casa, cuántos kilómetros se evitaron y cuánta agua se entregó.",
  "/laboratorio": "En este laboratorio puedes mover las casas, cambiar las pipas y ver cómo se reparte la ruta en el momento.",
  "/como-funciona": "Funciona en tres pasos. Pides tu agua, la pipa llega con la ruta más corta, y pagas solo tus litros.",
  "/privacidad": "Esta es una demo. No pide tu nombre, tu correo ni tu domicilio, y lo que hagas se queda en tu aparato.",
  "/verificar": "Cada recibo trae un código. Escanéalo con la cámara y aquí verás si es auténtico.",
  "/estado": "Aquí puedes ver si todas las partes de PipaJunta están funcionando.",
  "/herramientas": "Estas son las herramientas. Sirven con pipas de verdad, no te registras y nada sale de tu aparato.",
  "/repartir": "¿Se van a juntar para pedir una pipa? Pon cuánto cuesta y cuántos litros quiere cada quien. La cuenta sale exacta, al centavo.",
  "/medir": "Asómate a tu tinaco, mueve el nivel y te decimos cuánta agua te queda y cuántos días te alcanza.",
  "/cartel": "Haz un cartel para tu calle. Entre más vecinos se apunten, menos paga cada quien.",
  "/reto": "Seis casas se pueden visitar en setecientos veinte órdenes distintos. ¿Encuentras el más corto antes que la computadora?",
  "/trampas": "Intenta hacer trampa. Cada botón hace un intento de verdad, y vas a ver cómo el servidor lo rechaza.",
  "/hoja": "Esta es la hoja de ruta. Tiene las paradas en orden, con la hora y los litros de cada casa.",
  "/estudio": "Aquí hay cuarenta calculadoras para decidir con números, en tu casa, en tu negocio y en tu colonia.",
  "/documentos": "Estos son formatos listos para llenar, imprimir o guardar.",
  "/gemelo": "Esta es la pipa de tu demo, en tres dimensiones. Gírala con el dedo. Cada división del tanque es el agua de una casa.",
  "/mando": "Este es el centro de mando. Aquí ves todas las pipas, los pagos y las entregas al mismo tiempo.",
  "/asistente": "Pregúntame por una casa, por una pipa o por el día. Te contesto con los datos de tu demo.",
  "/riesgo": "Aquí ensayamos el día miles de veces para saber qué tan probable es que todos reciban a tiempo.",
  "/semana": "Pon cada cuándo necesita agua cada casa, y sale el calendario que junta los pedidos.",
  "/puntos": "Cuando la calle no deja pasar a la pipa, aquí encuentras el mejor lugar para que todos caminen lo menos posible.",
  "/prioridad": "Cuando el agua no alcanza para todos, la colonia decide qué pesa más, y el orden queda claro.",
  "/turnos": "Reparte las tareas sin discutir, y salda quién le debe a quién con los menos pagos posibles.",
  "/bitacora": "Anota tus niveles y las pipas que llegan. Con eso sabes cuánta agua gastas de verdad.",
  "/entrega": "Para una entrega de verdad: revisa, firma con el dedo y guarda la constancia.",
  "/manejar": "Maneja la pipa por la colonia. Llevas diez toneladas de agua que se mueven contigo. Si frenas de golpe, te empujan.",
  "/agua": "Esta es una pecera llena de agua que pesa. Muévela con el dedo, avienta las cosas y mira qué flota y qué se hunde.",
  "/manguera": "Jala la punta amarilla hasta el tinaco y abre la válvula. Si la abres suelta, la presión la avienta.",
};
export const MISIONES_VOZ = ["Primera entrega. Arranca, avanza derecho y detente en el círculo amarillo.", "Tres casas. Reparte seis mil litros. Con cada entrega, la pipa pesa menos y frena mejor.", "Frena sin derramar. Agarra vuelo y detente sin tirar más de sesenta litros.", "La misma, pero con mamparas. Compara cuánto menos empuja el agua.", "Calle con topes. Si vas rápido, el agua brinca.", "El puente. Sube y baja sin que el agua se vaya toda para atrás.", "Eslalon. Pasa entre los conos sin tirar ninguno.", "Bajo la lluvia. El piso mojado agarra la mitad, así que frena antes.", "Entrega de noche. Llega con los faros prendidos hasta la casa tres.", "A medio tanque, que es cuando el agua más se mueve. Da la vuelta a la manzana.", "Calle cerrada. Hay tambos tapando el paso. Busca otra ruta.", "Boliche de tambos. Tira los quince de la pirámide.", "Lluvia de garrafones. Tumba los veinticuatro y mira cómo caen.", "Contra reloj. Dos casas en cuarenta y cinco segundos.", "Turno completo. Cinco casas, con topes, puente y conos.", "Paseo libre. Ve a donde quieras. Los vecinos te van a hablar, y cada vez pasa algo distinto."];
export const AVISOS = { gano: "¡Misión cumplida!", casi: "Casi. Inténtalo otra vez.", vuelco: "La pipa se volteó.", tiempo: "Se acabó el tiempo.", obstaculo: "Tocaste un obstáculo.", derrame: "Se tiró demasiada agua.", voz: "Listo, te voy a ir contando.", pago: "Pagado. Ya puedes descargar.", llega: "La pipa ya llegó.", va: "La pipa va en camino." };
export const CASAS = Array.from({ length: 12 }, (_, i) => `Casa ${["uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"][i]}.`);
