// Entiende un pedido dicho o escrito con palabras de todos los días. Solo llena el formulario: nunca pide nada.
const NUMEROS = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiun: 21, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, treinta: 30,
  cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200,
  trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 };

const simplificar = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/\bm ?(3|³)/g, " metros cubicos ").replace(/(\d)[ ,.](?=\d{3}(?!\d))/g, "$1").replace(/(\d)(?=[a-z])/g, "$1 ");
const valor = (p) => (/^\d/.test(p ?? "") ? Number(p) : NUMEROS[p]);

// «dos mil quinientos», «2 mil 500» y «2,500» son el mismo número.
function leerNumeros(palabras) {
  const lista = [];
  for (let i = 0; i < palabras.length; i++) {
    let total = 0, grupo = null, j = i;
    for (; j < palabras.length; j++) {
      const p = palabras[j], n = valor(p), cabe = (x) => grupo === null || (x < 100 && grupo >= 100 && grupo % 100 === 0) || (x < 10 && grupo >= 20 && grupo % 10 === 0);
      if (p === "mil") { if (total) break; total = (grupo ?? 1) * 1000; grupo = null; }
      else if (p === "y" && j > i && valor(palabras[j + 1]) < 10 && grupo >= 20 && grupo % 10 === 0) continue;
      else if (n !== undefined && cabe(n)) grupo = (grupo ?? 0) + n;
      else break;
    }
    if (j === i) continue;
    lista.push({ n: total + (grupo ?? 0), antes: palabras.slice(Math.max(0, i - 4), i).join(" "), despues: palabras.slice(j, j + 4).join(" ") });
    i = j - 1;
  }
  return lista;
}

function leerHorario(t, numeros) {
  const manana = /\b(en|por|de|toda) la manana\b|\btemprano\b|\bantes de (las doce|las 12|mediodia|comer)\b/.test(t);
  const tarde = /\btardes?\b(?! de lo)|\bdespues de (las doce|las 12|mediodia|comer)\b/.test(t) && !/\bmas tarde\b/.test(t);
  if (/\btodo el dia\b|\b(a )?cualquier hora\b|\ba la hora que\b/.test(t) || (manana && tarde)) return "todo";
  if (manana || tarde) return manana ? "manana" : "tarde";
  const hora = numeros.find((x) => /\b(a|de|desde|como a|despues de) las?$/.test(x.antes) && x.n >= 1 && x.n <= 18);
  return hora && (hora.n >= 8 && hora.n < 12 ? "manana" : hora.n >= 12 || hora.n <= 6 ? "tarde" : undefined);
}

export function entender(texto) {
  const t = simplificar(texto), palabras = t.match(/\d+(?:\.\d+)?|[a-z]+/g) ?? [], junto = palabras.join(" "), numeros = leerNumeros(palabras);
  const r = {}, sinUso = [];
  for (const x of numeros) {
    const cubicos = /^metros? cubicos?/.test(x.despues), n = cubicos ? Math.round(x.n * 1000) : x.n, deLitros = cubicos || /^(litros?|lts?|l)\b/.test(x.despues);
    if (/^(personas?|gentes?|adultos?|habitantes?|de familia|en (la |mi )?casa)\b/.test(x.despues) || (/\b(somos|vivimos|viven|seremos)( como| unos)?$/.test(x.antes) && !deLitros)) r.personas ??= x.n;
    else if (/\b(tinaco|cisterna|deposito|aljibe|tambo)( que)?( es)? de( unos| como)?$|\b(caben?|cabran|capacidad de|espacio (para|de))( unos| como| hasta)?$/.test(x.antes) && n >= 100) r.espacio ??= n;
    else if (deLitros) r.litros ??= n;
    else if (!/\blas?$/.test(x.antes) && n >= 300) sinUso.push(n);
  }
  r.litros ??= sinUso[0];
  if (r.personas && (r.personas > 20 || !Number.isInteger(r.personas))) delete r.personas;
  r.horario = leerHorario(junto, numeros);
  if (/\bno (es|esta) (muy |tan )?(angosta|estrecha)\b|\b(calle|avenida) (muy |es |esta )*(ancha|amplia|grande)\b/.test(junto)) r.angosta = false;
  else if (/\b(angosta|angostita|estrecha|callejon|privada chica)\b|\bno (entra|pasa|cabe) (la |una )?(pipa )?grande\b/.test(junto)) r.angosta = true;
  const hay = (re) => re.test(junto), indicaciones = [];
  if (hay(/\bcisterna\b|\baljibe\b/) && !hay(/\b(no tengo|no hay|sin) cisterna\b/)) indicaciones.push("cisterna");
  if (hay(/\b(azotea|techo|arriba)\b/)) indicaciones.push("azotea");
  if (hay(/\bmanguera\b/)) indicaciones.push("manguera");
  if (hay(/\b(porton|timbre)\b/)) indicaciones.push("porton");
  if (indicaciones.length) r.indicaciones = indicaciones;
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined));
}
