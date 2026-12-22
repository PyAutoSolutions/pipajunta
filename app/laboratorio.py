"""Laboratorio de rutas: colonias inventadas para probar el optimizador con otros datos."""
import random

from .datos_demo import MANANA, SALIDA, TARDE, TODO, ZONA
from .optimizador import (CARGA_MINIMA, Casa, Pipa, litros_de, llegadas, metros,
                          metros_ruta, planear_con_detalle)

MAX_CASAS, MAX_POR_TIPO = 20, 3
GRANDE, CHICA = (10_000, 180_000, False), (5_000, 95_000, True)   # capacidad, precio, entra a calle angosta
SALIDAS = (8 * 60, 12 * 60, 9 * 60)


def _colonia(casas: int, semilla: int, angostas: bool, horarios: bool) -> list[Casa]:
    """Casas al azar alrededor de tres colonias. La misma semilla da siempre las mismas."""
    azar = random.Random(semilla)
    alto, ancho = ZONA["norte"] - ZONA["sur"], ZONA["este"] - ZONA["oeste"]
    focos = [(ZONA["sur"] + alto * azar.uniform(.2, .8), ZONA["oeste"] + ancho * azar.uniform(.15, .85))
             for _ in range(3)]
    lista = []
    for i in range(1, casas + 1):
        # Cada casa gasta siempre los mismos números al azar: al pedir más casas, las anteriores no cambian.
        foco, a, b = focos[azar.randrange(3)], azar.gauss(0, 1), azar.gauss(0, 1)
        litros, h, calle = azar.choice((500, 1000, 1000, 1500, 1500, 2000, 2000, 2500, 3000)), azar.random(), azar.random()
        lat = min(max(foco[0] + a * alto * .1, ZONA["sur"] + .001), ZONA["norte"] - .001)
        lng = min(max(foco[1] + b * ancho * .09, ZONA["oeste"] + .001), ZONA["este"] - .001)
        horario = TODO if not horarios or h > .5 else MANANA if h < .25 else TARDE
        lista.append(Casa(i, round(lat, 5), round(lng, 5), litros, *horario, angostas and calle < .25))
    return lista


def correr(casas: int, semilla: int, grandes: int, chicas: int, angostas: bool, horarios: bool, propias=()) -> dict:
    """`propias` son las casas que la persona puso en el mapa: (lat, lng, litros)."""
    lista = _colonia(casas, semilla, angostas, horarios)
    lista += [Casa(casas + i, lat, lng, litros, *TODO) for i, (lat, lng, litros) in enumerate(propias, 1)]
    tipos = [GRANDE] * grandes + [CHICA] * chicas
    pipas = [Pipa(i, cap, *SALIDA, SALIDAS[i % 3], ok) for i, (cap, _, ok) in enumerate(tipos)]
    r = planear_con_detalle(lista, pipas)
    rutas, separados, juntos, como_piden = [], 0, 0, 0
    for p, (_, precio, _) in zip(pipas, tipos):
        ruta = r["plan"][p.id]
        litros = litros_de(ruta)
        sale = litros * 100 >= p.capacidad * CARGA_MINIMA
        if sale:
            separados += sum(2 * metros(p, c) for c in ruta)
            juntos += metros_ruta(p, ruta)
            como_piden += metros_ruta(p, sorted(ruta, key=lambda c: c.id))
        rutas.append({
            "pipa": f"Pipa {chr(65 + p.id)}", "capacidad": p.capacidad, "litros": litros, "sale": sale,
            "orden": [c.id for c in ruta], "horas": llegadas(p, ruta), "km": round(metros_ruta(p, ruta) / 1000, 2),
            "precio_litro": precio / 100 / litros if litros else None})
    con_pipa = {n for x in rutas if x["sale"] for n in x["orden"]}
    return {
        "casas": [{"n": c.id, "lat": c.lat, "lng": c.lng, "litros": c.litros, "desde": c.desde, "hasta": c.hasta,
                   "angosta": c.angosta} for c in lista],
        "rutas": rutas, "fuera": [c.id for c in lista if c.id not in con_pipa],
        "km_separados": round(separados / 1000, 1), "km_juntos": round(juntos / 1000, 1),
        "km_como_piden": round(como_piden / 1000, 1),   # las mismas casas, visitadas en el orden en que pidieron
        "litros_pedidos": litros_de(lista), "litros_entregados": sum(c.litros for c in lista if c.id in con_pipa),
        "metodo": r["metodo"], "ms": r["ms"], "salida": SALIDA,
        "propuestas": [{"metodo": x["metodo"], "litros": x["litros"], "km": round(x["metros"] / 1000, 1), "ms": x["ms"]}
                       for x in r["propuestas"]]}
