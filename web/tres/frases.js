// Todo lo que se dice en voz alta. De aquí salen los globos y también las voces grabadas (voces/hacer.py).
// n: niños. m: mayores. Lo demás lo dice cualquiera.
export const F = {
  susto: ["¡Fíjate por dónde vas!", "¡Casi me pegas!", "¡Cuidado, hay gente!", { m: "¡Ay, qué susto me diste!" }, { n: "¡Aguas con la pipa!" }, { n: "¡Casi me apachurras!" }],
  rapido: ["¡Vas muy rápido!", "¡Despacio, hay niños!", "Aquí se maneja a 30.", { m: "¡Con calma, que nadie te corre!" }, { n: "¡Uy, vas volando!" }],
  lento: ["Así, despacito y sin tirar agua.", "Gracias por bajarle aquí.", { m: "Da gusto ver a alguien que maneja bien." }],
  claxon: ["¡Ya te oí!", "¿A quién le pitas?", "¡Ya voy, ya voy!", { m: "¡No tan fuerte, por favor!" }, { n: "¡Otra vez, otra vez!" }, { n: "¡Suena padrísimo!" }],
  claxones: ["¡Ya deja ese claxon!", "Ya te oímos todos.", { m: "¡Hay gente dormida!" }],
  choque: ["¡Le pegaste!", "¡Ay, eso sonó horrible!", "¿Estás bien?", { n: "¡Chocó, chocó!" }],
  tirar: ["¡Tiraste eso!", "¿Y quién lo va a levantar?", { n: "¡Boliche!" }],
  derrame: ["¡Estás tirando el agua!", "¡Se te sale por arriba!", "Frena suave, o llegas sin agua.", { m: "¡Tanta falta que nos hace!" }],
  banqueta: ["¡Esa es la banqueta!", "¡Por aquí caminamos nosotros!", { n: "¡Oye, la calle está allá!" }],
  contrario: ["¡Vas en sentido contrario!", "¡Por el otro carril!"],
  atora: ["¿Te ayudo a echarte en reversa?", "Dale para atrás, hay espacio."],
  entrega: ["¡Gracias! Ya hacía falta.", "¡Por fin, agua!", "Cada quien pagó lo suyo, qué fácil.", { m: "Dios te lo pague." }, { n: "¡Ya me puedo bañar!" }],
  vacia: ["Ya casi no traes agua.", "¿Vas por más agua?"],
  lluvia: ["¡Ya se soltó el agua!", "Pon cubetas, que esta es gratis.", "Con lluvia, frena antes.", { n: "¡A los charcos!" }],
  noche: ["Buenas noches.", "¿Todavía trabajando?", { m: "Maneja con cuidado, ya es de noche." }],
  hola: ["¡Hola! ¿Cómo va todo?", "Buen día.", "¿Traes agua?", { m: "Buenos días, qué bueno que viniste." }, { n: "¡Hola!" }, { n: "¿Me das un paseo?" }, { n: "¿Cuánta agua cabe ahí?" }],
  tamales: ["¡Uno de mole, por favor!", "¿Todavía hay de rajas?", "Huele riquísimo."],
  fiesta: ["¡Ven a bailar!", "¡Que no pare la música!"], baile: ["¡Eso, eso!", "¡Otra, otra!"], perro: ["No muerde, nomás ladra.", "¡Déjalo, perro!"], fuga: ["¡Se está tirando toda el agua!", "Ya llamé para que vengan."], apagon: ["Se fue la luz otra vez.", "Prende los faros."],
  coche: ["¡Órale, muévete!", "¡Pásale, pásale!", "¿Avanzas o te rebaso?"], aguador: ["Antes el agua llegaba así, en burro.", "Con permiso, va pasando el burro."],
  puesto: ["¡Tamales calientitos! ¡De mole, de rajas y de dulce!", "¡Pásele, pásele! Hay atole y tamales."],
  adios: ["¡Que te vaya bien!", "Nos vemos.", { n: "¡Adiós!" }, { m: "Con cuidado, ¿eh?" }], espera: ["Aquí te espero.", "No te tardes, por favor."],
};

// Pláticas completas: habla uno, contesta el otro.
export const DIALOGOS = [
  ["¿Ya pediste tu parte de la pipa?", "Sí, pedí mil litros.", "Yo también. Entre seis sale mejor.", "Claro, la pipa entera me costaba el triple."],
  ["¿A qué hora pasa la pipa?", "Dicen que antes de las once.", "Entonces voy a destapar la cisterna.", "Yo te aviso cuando la vea venir."],
  ["Ayer no cayó ni una gota.", "En mi casa tampoco.", "¿Y cómo le hiciste para bañarte?", "Con dos cubetas y mucha paciencia."],
  ["¿Ya pagaste lo tuyo?", "Sí, desde el celular.", "¿Y sí les llegó?", "Luego, luego. Cambió solito a pagado."],
  ["¿Viste la fuga de la esquina?", "Sí, ya la reporté.", "Qué coraje, tanta agua tirada.", "Y nosotros cuidando cada cubeta."],
  ["Mañana hay junta de vecinos.", "¿A qué hora?", "A las siete, en la cancha.", "Ahí nos vemos, yo llevo el café."],
  ["¿Cómo sigue tu mamá?", "Ya mejor, gracias por preguntar.", "Me la saludas mucho.", "De tu parte, se va a poner contenta."],
  ["Mi tinaco ya está casi vacío.", "¿Y cuánto le cabe?", "Mil cien litros.", "Pide ochocientos y no se te tira nada."],
  ["¿Sentiste el calor de ayer?", "No me dejó dormir.", "A mí tampoco, y sin agua es peor.", "A ver si hoy llueve tantito."],
  ["El perro volvió a tirar la basura.", "¿Otra vez?", "Ya le puse una piedra a la tapa.", "Ese perro es más listo que tú."],
  ["¿Vas al mercado?", "Sí, ¿te traigo algo?", "Un kilo de jitomate, si no es molestia.", "Ninguna, al rato te lo paso a dejar."],
  ["Qué bonita quedó tu fachada.", "Gracias, la pintamos el domingo.", "Yo quiero pintar la mía de azul.", "Me sobró una cubeta, te la regalo."],
];
export const DIALOGOS_NINOS = [
  ["¿Jugamos a las escondidas?", "¡Sí, tú cuentas!", "¡Uno, dos, tres, ya voy!", "¡No se vale, hiciste trampa!"],
  ["¡Mira, viene la pipa!", "¡Está enorme!", "De grande yo quiero manejar una.", "¡Y yo te ayudo con la manguera!"],
  ["¿Ya hiciste la tarea?", "Me falta la de mate.", "Yo te explico, está bien fácil.", "¡Gracias, eres lo máximo!"],
];
// Lo que te contestan cuando te detienes a platicar.
export const RESPUESTAS = {
  si: ["Sí, déjame trescientos litros allá, donde está el círculo.", "Sí, déjame quinientos litros allá, donde está el círculo.", "Sí, déjame ochocientos litros allá, donde está el círculo."],
  no: ["Ahorita no, gracias. Mi tinaco está lleno.", "Primero lleva la que ya te pidieron.", "Hoy no, gracias. Te esperan en otra casa."],
  rumbo: ["Derecho,", "Date la vuelta,", "A tu izquierda,", "A tu derecha,"], metros: ["como a diez metros.", "como a veinte metros.", "como a treinta metros.", "como a cuarenta metros.", "como a cincuenta metros.", "como a sesenta metros.", "como a ochenta metros.", "como a cien metros.", "como a ciento cincuenta metros.", "como a doscientos metros."],
  libre: ["Pasea tranquilo, hoy no hay pedidos."], estan: ["Juntando agua de lluvia en cubetas.", "Bien, pero vienes tirando mucha agua.", "Contentos, hoy sí nos llegó el agua.", "Bien. Hace tres días que no cae agua.", "Bien, entre todos pedimos la pipa."],
  nino: ["Pregúntale a mi mamá.", "¡A donde quieras!", "¡Muy bien! Estamos jugando."],
};
export const TUYAS = ["¿Quieres agua?", "¿Por dónde me voy?", "¿Cómo están por aquí?", "¡Adiós!", "¡Hola!"];
