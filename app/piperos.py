"""Lo que puede hacer el pipero con su pipa: avisar retrasos, suspender y ofrecer otra."""
from . import pedidos as ped
from .bitacora import anotar
from .db import transaccion
from .errores import Problema
from .optimizador import llegadas, ordenar

MAX_PIPAS = 6
RETRASO_MAX = 180


def _viaje(con, sesion, viaje_id):
    v = con.execute("SELECT * FROM viajes WHERE id=? AND sesion_id=?", (viaje_id, sesion)).fetchone()
    if not v:
        raise Problema(404, "Ese viaje ya no existe en tu sesión.")
    return v


def retrasar(sesion, viaje_id, minutos: int) -> dict:
    """Mueve las horas de llegada. Quien ya no alcance su horario pasa a la lista de espera."""
    with transaccion() as con:
        ped.la_sesion(con, sesion)
        viaje = _viaje(con, sesion, viaje_id)
        paradas = ped.paradas_de(con, viaje_id)
        if ped.terminado(paradas):
            raise Problema(409, "Ese viaje ya terminó.")
        con.execute("UPDATE pipas SET retraso_min=? WHERE id=?", (minutos, viaje["pipa_id"]))
        pipa = ped.pipa_de(con, viaje)
        motor, casas = ped.motor_de(pipa), [ped.casa_de(p) for p in paradas]
        fijas, fuera = sum(p["estado"] in ped.EN_CURSO for p in paradas), []
        while ordenar(motor, casas, fijas) is None:
            horas = llegadas(motor, casas)
            peor = max(range(fijas, len(casas)), key=lambda i: (horas[i] - casas[i].hasta, i))
            fuera.append(casas.pop(peor).id)
        ped.a_la_espera(con, fuera)
        cambio = {"tipo": "retraso", "minutos": minutos,
                  "salieron": [p["casa"] for p in paradas if p["id"] in fuera]}
        cambio |= ped.reacomodar(con, sesion, viaje, set(fuera))
        texto = (f"La {pipa['nombre']} avisó que va {minutos} minutos tarde." if minutos
                 else f"La {pipa['nombre']} avisó que ya va a tiempo.")
        if cambio["salieron"]:
            texto += f" Ya no alcanza el horario de {ped.enlistar(cambio['salieron'])}."
        anotar(con, sesion, "retraso", texto)
        ped.recordar(con, sesion, cambio)
        return cambio


def suspender(sesion, viaje_id) -> dict:
    """La pipa no puede seguir. Lo que faltaba por entregar busca lugar en otra, sin cobro."""
    with transaccion() as con:
        ped.la_sesion(con, sesion)
        viaje = _viaje(con, sesion, viaje_id)
        pipa, paradas = ped.pipa_de(con, viaje), ped.paradas_de(con, viaje_id)
        abierta = next((p for p in paradas if p["estado"] in ped.EN_CURSO and p["estado"] != "descargado"), None)
        if abierta:
            raise Problema(409, f"Primero termina en la casa {abierta['casa']}.")
        faltan = [p for p in paradas if p["estado"] == "asignado"]
        if not faltan:
            raise Problema(409, "Ese viaje ya terminó.")
        con.execute("UPDATE pipas SET activa=0 WHERE id=?", (pipa["id"],))
        ped.a_la_espera(con, [p["id"] for p in faltan])
        hechas = [ped.casa_de(p) for p in paradas if p["estado"] == "descargado"]
        if hechas:
            ped.guardar_ruta(con, viaje_id, ped.motor_de(pipa), hechas)
        else:
            con.execute("DELETE FROM viajes WHERE id=?", (viaje_id,))
        ped.rellenar_viajes(con, sesion)
        nuevos = ped.formar_viajes(con, sesion)
        ids = [p["id"] for p in faltan]
        esperan = [p["casa"] for p in ped.en_espera(con, sesion) if p["id"] in ids]
        movidas = [p["casa"] for p in faltan if p["casa"] not in esperan]
        texto = f"La {pipa['nombre']} no puede seguir."
        if movidas:
            texto += f" Pasaron a otra pipa {ped.enlistar(movidas)}."
        if esperan:
            texto += f" En lista de espera: {ped.enlistar(esperan)}."
        anotar(con, sesion, "suspension", texto)
        cambio = {"tipo": "suspension", "pipa": pipa["nombre"], "pipa_id": pipa["id"], "movidas": movidas,
                  "esperan": esperan, "viajes_nuevos": nuevos}
        ped.recordar(con, sesion, cambio)
        return cambio


def activar(sesion, pipa_id) -> dict:
    """La pipa suspendida vuelve a estar disponible."""
    with transaccion() as con:
        ped.la_sesion(con, sesion)
        pipa = con.execute("SELECT * FROM pipas WHERE id=? AND sesion_id=?", (pipa_id, sesion)).fetchone()
        if not pipa:
            raise Problema(404, "Esa pipa no existe en tu sesión.")
        if pipa["activa"]:
            raise Problema(409, f"La {pipa['nombre']} ya está disponible.")
        con.execute("UPDATE pipas SET activa=1, retraso_min=0 WHERE id=?", (pipa_id,))
        anotar(con, sesion, "pipa", f"La {pipa['nombre']} volvió a estar disponible.")
        ped.rellenar_viajes(con, sesion)
        nuevos = ped.formar_viajes(con, sesion)
        cambio = {"tipo": "pipa", "pipa": pipa["nombre"], "nueva": False, "viajes_nuevos": nuevos}
        ped.recordar(con, sesion, cambio)
        return cambio


def ofrecer(sesion, capacidad: int, precio: int, angosta_ok: bool, inicio: int) -> dict:
    """Otra pipa entra a la demo. Sale si la lista de espera junta el 80% y acepta su precio."""
    with transaccion() as con:
        ped.la_sesion(con, sesion)
        cuantas = con.execute("SELECT COUNT(*) n FROM pipas WHERE sesion_id=?", (sesion,)).fetchone()["n"]
        if cuantas >= MAX_PIPAS:
            raise Problema(429, f"En la demo caben hasta {MAX_PIPAS} pipas.")
        nombre = f"Pipa {chr(ord('A') + cuantas)}"
        ped.insertar_pipa(con, sesion, nombre, capacidad, precio, angosta_ok, inicio, propia=True)
        anotar(con, sesion, "pipa", f"Se ofreció la {nombre}: {capacidad:,} litros por ${precio / 100:,.0f}.")
        nuevos = ped.formar_viajes(con, sesion)
        cambio = {"tipo": "pipa", "pipa": nombre, "nueva": True, "viajes_nuevos": nuevos}
        ped.recordar(con, sesion, cambio)
        return cambio
