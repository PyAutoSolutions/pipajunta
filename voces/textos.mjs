// Junta todo lo que se dice y quién lo dice. Lo usa hacer.py.
import { F, DIALOGOS, DIALOGOS_NINOS, RESPUESTAS, TUYAS } from "../web/tres/frases.js";
import { AVISOS, CASAS, MISIONES_VOZ, PAGINAS, PRESENTACION } from "../web/narrador.js";
const calle = { todos: [], m: [], n: [] }; for (const l of Object.values(F)) for (const x of l) typeof x === "string" ? calle.todos.push(x) : x.n ? calle.n.push(x.n) : calle.m.push(x.m);
const { nino, ...r } = RESPUESTAS, resp = Object.values(r).flat(), u = (l) => [...new Set(l)];
const adulto = { calle: u(calle.todos), platica: u(DIALOGOS.flat()), respuesta: u(resp) }, mayor = { ...adulto, calle: u([...calle.todos, ...calle.m]) }, sinNinos = Object.values(F).filter((l) => !l.some((x) => x.n)).flat().filter((x) => typeof x === "string"), chico = { calle: u([...calle.n, ...sinNinos]), platica: u(DIALOGOS_NINOS.flat()), respuesta: u([...nino, ...r.rumbo, ...r.metros]) };
const V = { ana1: adulto, ana2: adulto, luis1: adulto, luis2: adulto, don1: mayor, don2: mayor, dona1: mayor, dona2: mayor, nino1: chico, nino2: chico, nina1: chico, nina2: chico, tu: { todo: TUYAS }, narra: { paginas: u([...Object.values(PAGINAS), ...PRESENTACION.map((x) => x[1])]), juego: u([...MISIONES_VOZ, ...Object.values(AVISOS), ...CASAS]) } };
console.log(JSON.stringify(V));
