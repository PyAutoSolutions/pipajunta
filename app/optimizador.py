"""Decide qué casas van en cada pipa y en qué orden.

Objetivo, en este orden: entregar más litros y recorrer menos kilómetros.
OR-Tools propone y el método propio (inserción + 2-opt) también; las dos
propuestas se mejoran igual y se queda la mejor. Nada usa azar: con los mismos
datos sale siempre el mismo resultado.
"""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from functools import lru_cache
from itertools import combinations
from math import asin, cos, inf, radians, sin, sqrt

log = logging.getLogger("pipajunta.optimizador")

FACTOR_CALLES = 1.35      # línea recta -> aproximación de calles
METROS_POR_MINUTO = 333   # cerca de 20 km/h
MINUTOS_DESCARGA = 15
ESPERA_MAXIMA = 45        # minutos que una pipa puede esperar a que abra un horario
CARGA_MINIMA = 80         # % de la pipa con el que un viaje sí sale


@dataclass(frozen=True)
class Casa:
    id: int
    lat: float
    lng: float
    litros: int
    desde: int = 8 * 60
    hasta: int = 18 * 60
    angosta: bool = False
    precio_max: int = 0     # centavos; 0 = sin tope


@dataclass(frozen=True)
class Pipa:
    id: int
    capacidad: int
    lat: float
    lng: float
    inicio: int = 8 * 60
    angosta_ok: bool = True
    precio: int = 0         # centavos; 0 = no se toma en cuenta


@lru_cache(maxsize=20_000)
def _metros(lat1, lng1, lat2, lng2) -> int:
    dlat, dlng = radians(lat2 - lat1), radians(lng2 - lng1)
    h = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng / 2) ** 2
    return round(2 * 6_371_000 * asin(sqrt(h)) * FACTOR_CALLES)


def metros(a, b) -> int:
    """Distancia estimada entre dos puntos, en metros enteros."""
    return _metros(a.lat, a.lng, b.lat, b.lng)


def metros_ruta(pipa: Pipa, ruta: list[Casa]) -> int:
    puntos = [pipa, *ruta, pipa]
    return sum(metros(a, b) for a, b in zip(puntos, puntos[1:])) if ruta else 0


def litros_de(ruta) -> int:
    return sum(c.litros for c in ruta)


# ---------- reglas fijas ----------

def le_sirve(pipa: Pipa, casa: Casa) -> bool:
    """La pipa entra a su calle y, aun con la carga mínima, no le cobraría más de su máximo."""
    if casa.angosta and not pipa.angosta_ok:
        return False
    if not (pipa.precio and casa.precio_max):
        return True
    return casa.precio_max * pipa.capacidad * CARGA_MINIMA >= pipa.precio * casa.litros * 100


def mejor_carga(pipa: Pipa, casas: list[Casa]) -> int:
    """Los litros que más llenan la pipa con pedidos enteros, sin ver todavía la ruta."""
    sumas = {0}
    for casa in casas:
        if le_sirve(pipa, casa):
            sumas |= {s + casa.litros for s in sumas if s + casa.litros <= pipa.capacidad}
    return max(sumas)


def llegadas(pipa: Pipa, ruta: list[Casa]) -> list[int]:
    """Minuto del día en que la pipa llega a cada parada."""
    reloj, aqui, horas = pipa.inicio, pipa, []
    for casa in ruta:
        reloj = max(reloj + metros(aqui, casa) // METROS_POR_MINUTO, casa.desde)
        horas.append(reloj)
        reloj, aqui = reloj + MINUTOS_DESCARGA, casa
    return horas


def cumple_horario(pipa: Pipa, ruta: list[Casa], fijas: int = 0) -> bool:
    """Llega a todas a tiempo y sin esperar de más.

    Las primeras `fijas` paradas ya pasaron: su horario ya no se revisa.
    """
    reloj, aqui = pipa.inicio, pipa
    for i, casa in enumerate(ruta):
        llega = reloj + metros(aqui, casa) // METROS_POR_MINUTO
        if i >= fijas and not casa.desde - ESPERA_MAXIMA <= llega <= casa.hasta:
            return False
        reloj, aqui = max(llega, casa.desde) + MINUTOS_DESCARGA, casa
    return True


def es_valida(pipa: Pipa, ruta: list[Casa], fijas: int = 0) -> bool:
    return (
        litros_de(ruta) <= pipa.capacidad
        and all(le_sirve(pipa, c) for c in ruta[fijas:])
        and cumple_horario(pipa, ruta, fijas)
    )


# ---------- orden de una ruta ----------

def mejor_insercion(pipa, ruta, casa, fijas=0):
    """(metros totales, ruta) más corta que resulta de meter la casa, o None."""
    if litros_de(ruta) + casa.litros > pipa.capacidad or not le_sirve(pipa, casa):
        return None
    mejor = None
    for i in range(fijas, len(ruta) + 1):
        nueva = ruta[:i] + [casa] + ruta[i:]
        m = metros_ruta(pipa, nueva)
        if (mejor is None or m < mejor[0]) and cumple_horario(pipa, nueva, fijas):
            mejor = (m, nueva)
    return mejor


def _armar(pipa, casas, fijas=()):
    """Ruta con exactamente esas casas después de las fijas, o None si no se puede."""
    ruta = list(fijas)
    if litros_de(ruta) + litros_de(casas) > pipa.capacidad:
        return None
    for casa in casas:
        op = mejor_insercion(pipa, ruta, casa, len(fijas))
        if not op:
            return None
        ruta = op[1]
    return _dos_opt(pipa, ruta, len(fijas))


def _dos_opt(pipa, ruta, fijas=0):
    mejor, hubo_mejora = metros_ruta(pipa, ruta), True
    while hubo_mejora:
        hubo_mejora = False
        for i in range(fijas, len(ruta) - 1):
            for j in range(i + 1, len(ruta)):
                nueva = ruta[:i] + ruta[i:j + 1][::-1] + ruta[j + 1:]
                m = metros_ruta(pipa, nueva)
                if m < mejor and cumple_horario(pipa, nueva, fijas):
                    ruta, mejor, hubo_mejora = nueva, m, True
    return ruta


def _orden_exacto(pipa, fijas, sueltas, tope):
    """Prueba todos los órdenes podando los que ya van peor. Solo rutas cortas."""
    mejor = [tope, None]

    def seguir(ruta, faltan, recorrido, reloj):
        aqui = ruta[-1] if ruta else pipa
        if not faltan:
            total = recorrido + metros(aqui, pipa)
            if total < mejor[0]:
                mejor[:] = [total, ruta]
            return
        for casa in faltan:
            tramo = metros(aqui, casa)
            llega = reloj + tramo // METROS_POR_MINUTO
            if recorrido + tramo < mejor[0] and casa.desde - ESPERA_MAXIMA <= llega <= casa.hasta:
                seguir(ruta + [casa], [c for c in faltan if c.id != casa.id],
                       recorrido + tramo, max(llega, casa.desde) + MINUTOS_DESCARGA)

    reloj, aqui, recorrido = pipa.inicio, pipa, 0
    for casa in fijas:
        tramo = metros(aqui, casa)
        reloj = max(reloj + tramo // METROS_POR_MINUTO, casa.desde) + MINUTOS_DESCARGA
        recorrido, aqui = recorrido + tramo, casa
    seguir(list(fijas), sueltas, recorrido, reloj)
    return mejor[1]


def ordenar(pipa: Pipa, ruta: list[Casa], fijas: int = 0) -> list[Casa] | None:
    """El orden más corto que respeta los horarios, sin mover las primeras `fijas` paradas.

    Devuelve None si no hay ningún orden que llegue a tiempo a todas.
    """
    valida, sueltas = cumple_horario(pipa, ruta, fijas), ruta[fijas:]
    if len(sueltas) < 2:
        return ruta if valida else None
    if valida:
        ruta = _dos_opt(pipa, ruta, fijas)
    if len(sueltas) > 8:
        return ruta if valida else _armar(pipa, sueltas, ruta[:fijas])
    exacta = _orden_exacto(pipa, ruta[:fijas], sorted(sueltas, key=lambda c: c.id),
                           metros_ruta(pipa, ruta) if valida else inf)
    return exacta or (ruta if valida else None)


# ---------- reparto entre pipas ----------

def _planear_propio(casas, pipas):
    rutas = {p.id: [] for p in pipas}
    for casa in sorted(casas, key=lambda c: (-c.litros, c.id)):
        opciones = []
        for p in pipas:
            if op := mejor_insercion(p, rutas[p.id], casa):
                opciones.append((op[0] - metros_ruta(p, rutas[p.id]), p.id, op[1]))
        if opciones:
            _, pid, ruta = min(opciones, key=lambda o: o[:2])
            rutas[pid] = ruta
    return rutas


def _intercambiar(plan, casas, pipas, rondas=40):
    """Cambia hasta 2 casas por otras 2 entre pipas, o con las que quedaron fuera.

    En cada ronda acepta el cambio que más mejora: primero litros, luego metros.
    """
    grupos = [list(plan[p.id]) for p in pipas]
    usadas = {c.id for g in grupos for c in g}
    grupos.append([c for c in casas if c.id not in usadas])

    def subconjuntos(g):
        return [s for k in (0, 1, 2) for s in combinations(g, k)]

    for _ in range(rondas):
        mejor = None
        for a, pipa in enumerate(pipas):
            for b in range(a + 1, len(grupos)):
                otra = pipas[b] if b < len(pipas) else None
                base = metros_ruta(pipa, grupos[a]) + (metros_ruta(otra, grupos[b]) if otra else 0)
                carga_a, carga_b = litros_de(grupos[a]), litros_de(grupos[b])
                for salen in subconjuntos(grupos[a]):
                    for entran in subconjuntos(grupos[b]):
                        if not salen and not entran:
                            continue
                        dif = litros_de(entran) - litros_de(salen)
                        if carga_a + dif > pipa.capacidad or (otra and carga_b - dif > otra.capacidad):
                            continue
                        gana = 0 if otra else dif
                        if gana < 0 or (mejor and -gana > mejor[0]):
                            continue
                        na = _armar(pipa, [c for c in grupos[a] if c not in salen] + list(entran))
                        if na is None:
                            continue
                        nb = [c for c in grupos[b] if c not in entran] + list(salen)
                        if otra and (nb := _armar(otra, nb)) is None:
                            continue
                        extra = metros_ruta(pipa, na) + (metros_ruta(otra, nb) if otra else 0) - base
                        if (-gana, extra) < (mejor[:2] if mejor else (0, 0)):
                            mejor = (-gana, extra, a, b, na, nb)
        if not mejor:
            break
        _, _, a, b, grupos[a], grupos[b] = mejor
    return {p.id: g for p, g in zip(pipas, grupos)}


def _planear_ortools(casas, pipas):
    from ortools.constraint_solver import pywrapcp, routing_enums_pb2 as enums

    n = len(pipas)
    puntos = [*pipas, *casas]
    gestor = pywrapcp.RoutingIndexManager(len(puntos), n, list(range(n)), list(range(n)))
    modelo = pywrapcp.RoutingModel(gestor)
    dist = [[metros(a, b) for b in puntos] for a in puntos]

    def recorrido(i, j):
        return dist[gestor.IndexToNode(i)][gestor.IndexToNode(j)]

    def tiempo(i, j):
        a, b = gestor.IndexToNode(i), gestor.IndexToNode(j)
        return dist[a][b] // METROS_POR_MINUTO + (MINUTOS_DESCARGA if a >= n else 0)

    def litros(i):
        a = gestor.IndexToNode(i)
        return 0 if a < n else casas[a - n].litros

    modelo.SetArcCostEvaluatorOfAllVehicles(modelo.RegisterTransitCallback(recorrido))
    modelo.AddDimensionWithVehicleCapacity(
        modelo.RegisterUnaryTransitCallback(litros), 0, [p.capacidad for p in pipas], True, "litros")
    modelo.AddDimension(modelo.RegisterTransitCallback(tiempo), ESPERA_MAXIMA, 24 * 60, False, "reloj")
    reloj = modelo.GetDimensionOrDie("reloj")
    for v, p in enumerate(pipas):
        reloj.CumulVar(modelo.Start(v)).SetValue(p.inicio)
    for k, casa in enumerate(casas):
        idx = gestor.NodeToIndex(n + k)
        reloj.CumulVar(idx).SetRange(casa.desde, casa.hasta)
        # Dejar fuera un litro cuesta más que cualquier recorrido de la zona.
        modelo.AddDisjunction([idx], casa.litros * 1000)
        for v, p in enumerate(pipas):
            if not le_sirve(p, casa):
                modelo.VehicleVar(idx).RemoveValue(v)

    par = pywrapcp.DefaultRoutingSearchParameters()
    par.first_solution_strategy = enums.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION
    par.local_search_metaheuristic = enums.LocalSearchMetaheuristic.GREEDY_DESCENT
    par.time_limit.seconds = 1
    sol = modelo.SolveWithParameters(par)
    if sol is None:
        raise RuntimeError("OR-Tools no encontró solución")
    rutas = {}
    for v, p in enumerate(pipas):
        idx, ruta = sol.Value(modelo.NextVar(modelo.Start(v))), []
        while not modelo.IsEnd(idx):
            ruta.append(casas[gestor.IndexToNode(idx) - n])
            idx = sol.Value(modelo.NextVar(idx))
        rutas[p.id] = ruta
    return rutas


def _reparar(pipa, ruta):
    """OR-Tools puede proponer esperas que aquí no se permiten. Se quedan las casas que sí caben."""
    if es_valida(pipa, ruta):
        return ruta
    buena = []
    for casa in sorted(ruta, key=lambda c: (-c.litros, c.id)):
        if op := mejor_insercion(pipa, buena, casa):
            buena = op[1]
    return buena


def planear_con_detalle(casas: list[Casa], pipas: list[Pipa]) -> dict:
    """El reparto, qué método ganó, qué consiguió cada uno y cuánto tardó."""
    inicio, casas = time.perf_counter(), sorted(casas, key=lambda c: c.id)
    if not casas or not pipas:
        return {"plan": {p.id: [] for p in pipas}, "metodo": "propio", "ms": 0.0, "propuestas": []}

    def milesimas(desde):
        return round((time.perf_counter() - desde) * 1000, 1)

    por_id, mejor, propuestas = {p.id: p for p in pipas}, None, []
    for metodo, proponer in (("OR-Tools", _planear_ortools), ("propio", _planear_propio)):
        empieza = time.perf_counter()
        try:
            plan = proponer(casas, pipas)
        except Exception:
            if metodo == "propio":
                raise
            log.exception("OR-Tools falló; se usa el método propio")
            continue
        plan = _intercambiar({i: _reparar(por_id[i], r) for i, r in plan.items()}, casas, pipas)
        plan = {i: ordenar(por_id[i], r) for i, r in plan.items()}
        litros, recorrido = sum(litros_de(r) for r in plan.values()), sum(metros_ruta(por_id[i], r) for i, r in plan.items())
        propuestas.append({"metodo": metodo, "litros": litros, "metros": recorrido, "ms": milesimas(empieza)})
        if mejor is None or (-litros, recorrido) < mejor[0]:
            mejor = ((-litros, recorrido), metodo, plan)
    return {"plan": mejor[2], "metodo": mejor[1], "ms": milesimas(inicio), "propuestas": propuestas}


def planear(casas: list[Casa], pipas: list[Pipa]) -> dict[int, list[Casa]]:
    """Reparte las casas entre las pipas. Las que no caben no aparecen."""
    return planear_con_detalle(casas, pipas)["plan"]


def rellenar(pipa: Pipa, ruta: list[Casa], espera: list[Casa], fijas: int = 0):
    """Mete casas de la lista de espera en los litros libres.

    Entra primero la que más litros aproveche; si empatan, la que menos alargue.
    Devuelve (ruta nueva, casas que entraron).
    """
    entraron, espera = [], list(espera)
    while True:
        opciones = []
        for casa in espera:
            if op := mejor_insercion(pipa, ruta, casa, fijas):
                opciones.append((-casa.litros, op[0], casa.id, casa, op[1]))
        if not opciones:
            return ordenar(pipa, ruta, fijas) or ruta, entraron
        _, _, _, casa, ruta = min(opciones, key=lambda o: o[:3])
        entraron.append(casa)
        espera.remove(casa)
