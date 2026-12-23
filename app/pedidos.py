"""Pedidos: estados, precios, cancelación, cambios y recálculo.

Aquí no existe ninguna función que pase un pedido a «pagado»: eso solo lo hace
cobros.registrar_pago, con un webhook firmado o con la consulta directa al API.
"""
import json
import secrets
from functools import lru_cache

from . import datos_demo as demo
from .bitacora import anotar
from .db import ahora, transaccion
from .errores import Problema
from .optimizador import (CARGA_MINIMA, Casa, Pipa, le_sirve, litros_de, mejor_carga,
                          metros_ruta, ordenar, planear, rellenar)

DURACION_SESION = 24 * 3600
LITROS_MIN, LITROS_MAX, MAX_PROPIOS = 500, 5000, 10
# Con estos estados la casa ya no se mueve de lugar ni de pipa.
EN_CURSO = ("en_puerta", "cobrando", "qr_vencido", "en_revision", "pagado", "descargado")

MENSAJES = {
    "pipero": {
        "camino": "Ya voy en camino.",
        "llegue": "Ya llegué. ¿Me abres?",
        "tarde": "Voy a llegar un poco tarde.",
        "entrada": "Ten lista la entrada de tu tinaco o cisterna.",
    },
    "vecino": {
        "abro": "Ya te abro.",
        "espera": "Dame cinco minutos, por favor.",
        "porton": "Toca fuerte el portón.",
        "gracias": "Muchas gracias.",
    },
}
PROBLEMAS = {
    "menos": "llegó menos agua",
    "sucia": "el agua venía sucia",
    "tarde": "la pipa llegó tarde",
    "dano": "hubo un daño en la casa",
}


# ---------- precios ----------

def por_litros(precio: int, litros: int, base: int) -> int:
    """precio × litros ÷ base, redondeado al centavo."""
    return (2 * precio * litros + base) // (2 * base)


def repartir(precio: int, litros: list[int], maximos: list[int] | None = None) -> list[int]:
    """Divide el precio de la pipa según los litros. La suma siempre es exacta.

    Cada parte se redondea al centavo y lo que sobre se ajusta en la última casa.
    Si ese ajuste la haría pasar de su precio máximo, sigue con la casa anterior.
    """
    total = sum(litros)
    partes = [por_litros(precio, l, total) for l in litros]
    falta = precio - sum(partes)
    for i in reversed(range(len(partes))):
        if not falta:
            break
        libre = max((maximos[i] if maximos else precio) - partes[i], 0)
        ajuste = min(falta, libre) if falta > 0 else max(falta, -partes[i])
        partes[i] += ajuste
        falta -= ajuste
    return partes


def precio_maximo(litros: int, angosta: bool = False) -> int:
    """Lo más que puede pagar la casa: la pipa más cara que le sirve, al 80%."""
    pipas = [p for p in (*demo.PIPAS, demo.PIPA_DE_ESPERA) if p[3] or not angosta]
    return max(-(-precio * litros * 100 // (cap * CARGA_MINIMA)) for _, cap, precio, _, _ in pipas)


# ---------- lectura ----------

def km(m: int) -> float:
    return round(m / 1000, 2)


def casa_de(p) -> Casa:
    return Casa(p["id"], p["lat"], p["lng"], p["litros"], p["desde"], p["hasta"],
                bool(p["calle_angosta"]), p["precio_max_centavos"])


def motor_de(pipa) -> Pipa:
    return Pipa(pipa["id"], pipa["capacidad_l"], pipa["lat"], pipa["lng"],
                pipa["inicio"] + pipa["retraso_min"], bool(pipa["calle_angosta_ok"]), pipa["precio_centavos"])


def la_sesion(con, sesion):
    s = con.execute("SELECT * FROM sesiones WHERE id=? AND vence>?", (sesion or "", ahora())).fetchone()
    if not s:
        raise Problema(404, "Tu sesión de la demo ya terminó. Empieza otra.")
    return s


def cargar_pedido(con, sesion, pedido_id):
    p = con.execute("SELECT * FROM pedidos WHERE id=? AND sesion_id=?", (pedido_id, sesion)).fetchone()
    if not p:
        raise Problema(404, "Ese pedido no existe en tu sesión.")
    return p


def paradas_de(con, viaje_id):
    return con.execute(
        "SELECT p.* FROM paradas s JOIN pedidos p ON p.id=s.pedido_id WHERE s.viaje_id=? ORDER BY s.orden",
        (viaje_id,)).fetchall()


def en_espera(con, sesion):
    return con.execute(
        "SELECT * FROM pedidos WHERE sesion_id=? AND estado='en_espera' ORDER BY id", (sesion,)).fetchall()


def viaje_de(con, pedido_id):
    return con.execute(
        "SELECT v.* FROM viajes v JOIN paradas s ON s.viaje_id=v.id WHERE s.pedido_id=?", (pedido_id,)).fetchone()


def pipa_de(con, viaje):
    return con.execute("SELECT * FROM pipas WHERE id=?", (viaje["pipa_id"],)).fetchone()


def terminado(paradas) -> bool:
    return bool(paradas) and all(p["estado"] == "descargado" for p in paradas)


def totales(con, viaje, paradas=None) -> dict[int, int]:
    """Cuánto paga cada casa del viaje en el ejemplo, en centavos."""
    paradas = paradas if paradas is not None else paradas_de(con, viaje["id"])
    if viaje["litros_precio_fijo"]:
        return {p["id"]: p["total_centavos"] for p in paradas}
    filas = sorted(paradas, key=lambda p: p["casa"])
    partes = repartir(pipa_de(con, viaje)["precio_centavos"], [p["litros"] for p in filas],
                      [p["precio_max_centavos"] for p in filas]) if filas else []
    return {p["id"]: t for p, t in zip(filas, partes)}


def enlistar(casas) -> str:
    """[9, 10] -> «las casas 9 y 10»."""
    n = [str(c) for c in casas]
    return f"la casa {n[0]}" if len(n) == 1 else f"las casas {', '.join(n[:-1])} y {n[-1]}"


# ---------- viajes ----------

def guardar_ruta(con, viaje_id, motor, ruta):
    con.execute("DELETE FROM paradas WHERE viaje_id=?", (viaje_id,))
    con.executemany("INSERT INTO paradas VALUES (?,?,?)", [(viaje_id, c.id, i + 1) for i, c in enumerate(ruta)])
    con.executemany("UPDATE pedidos SET estado='asignado' WHERE id=? AND estado='en_espera'", [(c.id,) for c in ruta])
    con.execute("UPDATE viajes SET km_estimados=?, version=version+1 WHERE id=?",
                (km(metros_ruta(motor, ruta)), viaje_id))


def _abrir_viaje(con, sesion, pipa_id, motor, ruta):
    vid = con.execute("INSERT INTO viajes (sesion_id,pipa_id,km_estimados,version) VALUES (?,?,0,0)",
                      (sesion, pipa_id)).lastrowid
    guardar_ruta(con, vid, motor, ruta)


def formar_viajes(con, sesion) -> list[str]:
    """Con la lista de espera arma viajes en las pipas libres que junten el 80%."""
    libres = con.execute(
        "SELECT * FROM pipas WHERE sesion_id=? AND activa=1 AND id NOT IN (SELECT pipa_id FROM viajes) ORDER BY id",
        (sesion,)).fetchall()
    formados = []
    for fila in libres:
        motor, casas = motor_de(fila), [casa_de(p) for p in en_espera(con, sesion)]
        if mejor_carga(motor, casas) * 100 < motor.capacidad * CARGA_MINIMA:
            continue
        ruta = planear(casas, [motor])[motor.id]
        if litros_de(ruta) * 100 < motor.capacidad * CARGA_MINIMA:
            continue
        _abrir_viaje(con, sesion, fila["id"], motor, ruta)
        formados.append(fila["nombre"])
        anotar(con, sesion, "viaje_nuevo", f"Con la lista de espera se formó el viaje de la {fila['nombre']}: "
               f"{litros_de(ruta):,} litros para {len(ruta)} casas.")
    return formados


def rellenar_viaje(con, sesion, viaje, sin=frozenset()) -> list[int]:
    """Saca las casas `sin`, llena los litros libres con la lista de espera y reordena.

    Devuelve los pedidos que entraron.
    """
    fila, todas = pipa_de(con, viaje), paradas_de(con, viaje["id"])
    paradas = [p for p in todas if p["id"] not in sin]
    motor, fijas = motor_de(fila), sum(p["estado"] in EN_CURSO for p in paradas)
    ruta = ordenar(motor, [casa_de(p) for p in paradas], fijas)
    if ruta is None:
        raise Problema(409, "No se pudo recalcular la ruta. No se cambió nada.")
    nuevas = []
    if fila["activa"] and (sin or not terminado(todas)):
        ruta, nuevas = rellenar(motor, ruta, [casa_de(p) for p in en_espera(con, sesion)], fijas)
    if [c.id for c in ruta] != [p["id"] for p in todas]:
        guardar_ruta(con, viaje["id"], motor, ruta)
    if viaje["litros_precio_fijo"]:
        for c in nuevas:
            con.execute("UPDATE pedidos SET total_centavos=MIN(precio_max_centavos,?) WHERE id=?",
                        (por_litros(fila["precio_centavos"], c.litros, viaje["litros_precio_fijo"]), c.id))
    return [c.id for c in nuevas]


def rellenar_viajes(con, sesion):
    for v in con.execute("SELECT * FROM viajes WHERE sesion_id=? ORDER BY id", (sesion,)).fetchall():
        rellenar_viaje(con, sesion, v)


def a_la_espera(con, ids):
    con.executemany("UPDATE pedidos SET estado='en_espera', total_centavos=NULL WHERE id=?", [(i,) for i in ids])


def reacomodar(con, sesion, viaje, sin=frozenset()) -> dict:
    """Recalcula un viaje sin esas casas y dice cómo estaba y cómo quedó.

    Si nadie cabe en los litros libres, el viaje sigue mientras conserve el 80% de
    la carga. Con menos se reprograma: sus casas pasan a la lista de espera sin cobro.
    """
    pipa, antes = pipa_de(con, viaje), paradas_de(con, viaje["id"])
    cambio = {"pipa": pipa["nombre"], "orden_antes": [p["casa"] for p in antes], "km_antes": viaje["km_estimados"],
              "entraron": [], "reprogramado": False}
    entraron = rellenar_viaje(con, sesion, viaje, sin)
    despues = paradas_de(con, viaje["id"])
    empezado = any(p["estado"] in EN_CURSO for p in despues)
    if not empezado and sum(p["litros"] for p in despues) * 100 < pipa["capacidad_l"] * CARGA_MINIMA:
        a_la_espera(con, [p["id"] for p in despues])
        con.execute("DELETE FROM viajes WHERE id=?", (viaje["id"],))
        cambio["reprogramado"] = True
    else:
        cambio |= {
            "entraron": [p["casa"] for p in despues if p["id"] in entraron],
            "orden_despues": [p["casa"] for p in despues],
            "km_despues": con.execute("SELECT km_estimados k FROM viajes WHERE id=?", (viaje["id"],)).fetchone()["k"]}
    cambio["viajes_nuevos"] = formar_viajes(con, sesion)
    return cambio


def contar_recalculo(cambio) -> str:
    """Cómo quedó el viaje, en una frase para la bitácora."""
    if cambio["reprogramado"]:
        return f"La {cambio['pipa']} se reprogramó porque no llegaba al {CARGA_MINIMA}% de su carga."
    if cambio["entraron"]:
        verbo = "Entró" if len(cambio["entraron"]) == 1 else "Entraron"
        return f"{verbo} {enlistar(cambio['entraron'])} y la ruta de la {cambio['pipa']} quedó en {cambio['km_despues']:.1f} km."
    return f"Nadie más cabía y la {cambio['pipa']} sigue con {cambio['km_despues']:.1f} km de ruta."


def recordar(con, sesion, cambio):
    con.execute("UPDATE sesiones SET ultimo_cambio=? WHERE id=?", (json.dumps(cambio), sesion))


# ---------- empezar y pedir ----------

@lru_cache(maxsize=1)
def _plan_inicial() -> list[list[int]]:
    """Números de casa por pipa, en orden. Siempre sale igual, así que se calcula una vez."""
    casas = [Casa(c[0], c[2], c[3], c[1], *c[4], c[5]) for c in demo.CASAS]
    motores = [Pipa(i, cap, *demo.SALIDA, inicio, ok) for i, (_, cap, _, ok, inicio) in enumerate(demo.PIPAS)]
    plan = planear(casas, motores)
    return [[c.id for c in plan[m.id]] for m in motores]


def _insertar_pedido(con, sesion, casa, litros, espacio, lat, lng, horario, angosta, indicaciones="", propio=False):
    return con.execute(
        "INSERT INTO pedidos (sesion_id,casa,alias,lat,lng,litros,litros_pedidos,espacio_libre_l,desde,hasta,"
        "calle_angosta,indicaciones,propio,precio_max_centavos,estado) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'en_espera')",
        (sesion, casa, f"Casa {casa}", lat, lng, litros, litros, espacio, *horario, int(angosta), indicaciones,
         int(propio), precio_maximo(litros, angosta))).lastrowid


def insertar_pipa(con, sesion, nombre, capacidad, precio, angosta_ok, inicio, propia=False):
    return con.execute(
        "INSERT INTO pipas (sesion_id,nombre,capacidad_l,precio_centavos,calle_angosta_ok,inicio,lat,lng,propia) "
        "VALUES (?,?,?,?,?,?,?,?,?)",
        (sesion, nombre, capacidad, precio, int(angosta_ok), inicio, *demo.SALIDA, int(propia))).lastrowid


def crear_sesion() -> str:
    sesion = secrets.token_urlsafe(24)
    with transaccion() as con:
        t = ahora()
        con.execute("INSERT INTO sesiones (id,creada,vence) VALUES (?,?,?)", (sesion, t, t + DURACION_SESION))

        def alta(casas):
            for casa, litros, lat, lng, horario, angosta, indicaciones in casas:
                _insertar_pedido(con, sesion, casa, litros, litros + 500, lat, lng, horario, angosta, indicaciones)

        alta(demo.CASAS)
        por_numero = {p["casa"]: casa_de(p) for p in en_espera(con, sesion)}
        for datos, orden in zip(demo.PIPAS, _plan_inicial()):
            pid = insertar_pipa(con, sesion, *datos)
            motor = motor_de(con.execute("SELECT * FROM pipas WHERE id=?", (pid,)).fetchone())
            _abrir_viaje(con, sesion, pid, motor, [por_numero[n] for n in orden])
        alta(demo.CASAS_EN_ESPERA)
        insertar_pipa(con, sesion, *demo.PIPA_DE_ESPERA)
        anotar(con, sesion, "inicio", f"Empezó la demo: {len(demo.CASAS)} casas en {len(demo.PIPAS)} pipas "
               f"y {len(demo.CASAS_EN_ESPERA)} en lista de espera.")
    return sesion


def _validar(litros, espacio, lat, lng):
    if not LITROS_MIN <= litros <= LITROS_MAX:
        raise Problema(422, f"Pide entre {LITROS_MIN} y {LITROS_MAX:,} litros.")
    if espacio < litros:
        raise Problema(422, f"En tu tinaco o cisterna solo caben {espacio:,} litros. Pide esa cantidad o menos.")
    z = demo.ZONA
    if not (z["sur"] <= lat <= z["norte"] and z["oeste"] <= lng <= z["este"]):
        raise Problema(422, "Ese punto queda fuera de la zona de la demo. Elige uno dentro del mapa.")


def _acomodar_nuevo(con, sesion, pid) -> str | None:
    """Busca lugar para un pedido recién puesto en espera. Devuelve la pipa o None."""
    rellenar_viajes(con, sesion)
    formar_viajes(con, sesion)
    viaje = viaje_de(con, pid)
    return pipa_de(con, viaje)["nombre"] if viaje else None


def _cabe_otro(con, sesion):
    if con.execute("SELECT COUNT(*) n FROM pedidos WHERE sesion_id=? AND propio=1",
                   (sesion,)).fetchone()["n"] >= MAX_PROPIOS:
        raise Problema(429, f"Llegaste a {MAX_PROPIOS} pedidos en esta demo. Empieza otra para seguir.")


def pedir(sesion, litros, espacio, horario, lat, lng, angosta=False, indicaciones=()) -> dict:
    _validar(litros, espacio, lat, lng)
    with transaccion() as con:
        la_sesion(con, sesion)
        _cabe_otro(con, sesion)
        casa = con.execute("SELECT MAX(casa)+1 n FROM pedidos WHERE sesion_id=?", (sesion,)).fetchone()["n"]
        pid = _insertar_pedido(con, sesion, casa, litros, espacio, lat, lng, demo.HORARIOS[horario], angosta,
                               ",".join(indicaciones), propio=True)
        anotar(con, sesion, "pedido", f"La casa {casa} pidió {litros:,} litros.")
        pipa = _acomodar_nuevo(con, sesion, pid)
        recordar(con, sesion, {"tipo": "pedido", "casa": casa, "pedido": pid, "pipa": pipa})
        return {"id": pid, "casa": casa, "pipa": pipa}


# ---------- cambios del vecino ----------

def cancelar(sesion, pedido_id) -> dict:
    with transaccion() as con:
        la_sesion(con, sesion)
        p = cargar_pedido(con, sesion, pedido_id)
        if p["estado"] not in ("en_espera", "asignado", "en_puerta"):
            raise Problema(409, "Esta casa ya no se puede cancelar porque su cobro ya empezó.")
        viaje = viaje_de(con, pedido_id)
        con.execute("UPDATE pedidos SET estado='cancelado' WHERE id=?", (pedido_id,))
        cambio = {"tipo": "cancelacion", "casa": p["casa"], "pedido": pedido_id, "pipa": None, "viajes_nuevos": []}
        if viaje:
            cambio |= reacomodar(con, sesion, viaje, {pedido_id})
            anotar(con, sesion, "cancelacion", f"La casa {p['casa']} canceló. {contar_recalculo(cambio)}")
        else:
            anotar(con, sesion, "cancelacion", f"La casa {p['casa']} salió de la lista de espera.")
        recordar(con, sesion, cambio)
        return cambio


def regresar(sesion, pedido_id) -> dict:
    """La casa que canceló vuelve a pedir lo mismo. Es un pedido nuevo con los mismos datos."""
    with transaccion() as con:
        la_sesion(con, sesion)
        p = cargar_pedido(con, sesion, pedido_id)
        repetida = con.execute("SELECT 1 FROM pedidos WHERE sesion_id=? AND casa=? AND estado!='cancelado'",
                               (sesion, p["casa"])).fetchone()
        if p["estado"] != "cancelado" or repetida:
            raise Problema(409, f"La casa {p['casa']} ya tiene un pedido en curso.")
        _cabe_otro(con, sesion)
        pid = _insertar_pedido(con, sesion, p["casa"], p["litros_pedidos"], p["espacio_libre_l"], p["lat"], p["lng"],
                               (p["desde"], p["hasta"]), p["calle_angosta"], p["indicaciones"], propio=True)
        con.execute("UPDATE pedidos SET propio=? WHERE id=?", (p["propio"], pid))
        anotar(con, sesion, "pedido", f"La casa {p['casa']} volvió a pedir {p['litros_pedidos']:,} litros.")
        pipa = _acomodar_nuevo(con, sesion, pid)
        recordar(con, sesion, {"tipo": "regreso", "casa": p["casa"], "pedido": pid, "pipa": pipa})
        return {"id": pid, "casa": p["casa"], "pipa": pipa}


def cambiar(sesion, pedido_id, litros, espacio, horario, lat, lng, angosta, indicaciones) -> dict:
    """Cambia un pedido antes de que llegue la pipa.

    Si todavía cabe en su viaje, conserva su lugar. Si no, busca otra pipa o pasa
    a la lista de espera.
    """
    _validar(litros, espacio, lat, lng)
    with transaccion() as con:
        la_sesion(con, sesion)
        p = cargar_pedido(con, sesion, pedido_id)
        if p["estado"] not in ("en_espera", "asignado"):
            raise Problema(409, "La pipa ya llegó a esta casa. El pedido ya no se puede cambiar.")
        desde, hasta = demo.HORARIOS[horario]
        con.execute(
            "UPDATE pedidos SET litros=?, litros_pedidos=?, espacio_libre_l=?, desde=?, hasta=?, lat=?, lng=?, "
            "calle_angosta=?, indicaciones=?, precio_max_centavos=? WHERE id=?",
            (litros, litros, espacio, desde, hasta, lat, lng, int(angosta), ",".join(indicaciones),
             precio_maximo(litros, angosta), pedido_id))
        viaje = viaje_de(con, pedido_id)
        cambio = {"tipo": "cambio", "casa": p["casa"], "pedido": pedido_id, "pipa": None, "viajes_nuevos": []}
        if viaje:
            fila, paradas = pipa_de(con, viaje), paradas_de(con, viaje["id"])
            motor, casas = motor_de(fila), [casa_de(x) for x in paradas]
            fijas = sum(x["estado"] in EN_CURSO for x in paradas)
            # Se arma de nuevo con la regla completa: litros, calle, precio y horario.
            ruta = ordenar(motor, casas, fijas) if litros_de(casas) <= motor.capacidad else None
            if ruta and all(le_sirve(motor, c) for c in casas[fijas:]):
                guardar_ruta(con, viaje["id"], motor, ruta)
                if viaje["litros_precio_fijo"]:
                    total = por_litros(fila["precio_centavos"], litros, viaje["litros_precio_fijo"])
                    con.execute("UPDATE pedidos SET total_centavos=MIN(precio_max_centavos,?) WHERE id=?",
                                (total, pedido_id))
                cambio |= reacomodar(con, sesion, viaje)
            else:
                a_la_espera(con, [pedido_id])
                cambio |= reacomodar(con, sesion, viaje, {pedido_id})
                rellenar_viajes(con, sesion)
        else:
            _acomodar_nuevo(con, sesion, pedido_id)
        viaje = viaje_de(con, pedido_id)
        cambio["quedo_en"] = pipa_de(con, viaje)["nombre"] if viaje else None
        anotar(con, sesion, "cambio", f"La casa {p['casa']} cambió su pedido a {litros:,} litros. "
               + (f"Va en la {cambio['quedo_en']}." if viaje else "Quedó en la lista de espera."))
        recordar(con, sesion, cambio)
        return cambio


# ---------- en la puerta ----------

def llegada(sesion, pedido_id) -> None:
    with transaccion() as con:
        la_sesion(con, sesion)
        p = cargar_pedido(con, sesion, pedido_id)
        viaje = viaje_de(con, pedido_id)
        if p["estado"] != "asignado" or not viaje:
            raise Problema(409, "Esta casa no está lista para recibir la pipa.")
        paradas = paradas_de(con, viaje["id"])
        siguiente = next(x for x in paradas if x["estado"] != "descargado")
        if siguiente["id"] != pedido_id:
            raise Problema(409, f"Primero hay que terminar en la casa {siguiente['casa']}.")
        if not viaje["litros_precio_fijo"]:
            # Desde la primera puerta el precio por litro queda fijo para todo el viaje.
            for pid, total in totales(con, viaje, paradas).items():
                con.execute("UPDATE pedidos SET total_centavos=? WHERE id=?", (total, pid))
            con.execute("UPDATE viajes SET litros_precio_fijo=? WHERE id=?",
                        (sum(x["litros"] for x in paradas), viaje["id"]))
        con.execute("UPDATE pedidos SET estado='en_puerta' WHERE id=?", (pedido_id,))
        anotar(con, sesion, "llegada", f"La {pipa_de(con, viaje)['nombre']} llegó a la casa {p['casa']}.")


def descargar(sesion, pedido_id) -> None:
    with transaccion() as con:
        la_sesion(con, sesion)
        p = cargar_pedido(con, sesion, pedido_id)
        if not con.execute("UPDATE pedidos SET estado='descargado' WHERE id=? AND estado='pagado'",
                           (pedido_id,)).rowcount:
            raise Problema(409, "Todavía no se puede descargar: falta la confirmación del pago.")
        anotar(con, sesion, "descarga", f"Se descargaron {p['litros']:,} litros en la casa {p['casa']}.")


def recibir(sesion, pedido_id, problema: str | None) -> None:
    """El vecino confirma que recibió sus litros o dice qué salió mal."""
    with transaccion() as con:
        la_sesion(con, sesion)
        p = cargar_pedido(con, sesion, pedido_id)
        if p["estado"] != "descargado":
            raise Problema(409, "Podrás confirmar cuando el pipero termine la descarga.")
        con.execute("UPDATE pedidos SET recepcion=? WHERE id=?", (problema or "completo", pedido_id))
        anotar(con, sesion, "problema" if problema else "recibido",
               f"La casa {p['casa']} reportó un problema: {PROBLEMAS[problema]}." if problema
               else f"La casa {p['casa']} confirmó que recibió sus {p['litros']:,} litros.")


def calificar(sesion, pedido_id, estrellas: int) -> None:
    """El vecino califica la entrega. Puede cambiar de opinión."""
    with transaccion() as con:
        la_sesion(con, sesion)
        p = cargar_pedido(con, sesion, pedido_id)
        if p["estado"] != "descargado":
            raise Problema(409, "Podrás calificar cuando el pipero termine la descarga.")
        con.execute("UPDATE pedidos SET estrellas=? WHERE id=?", (estrellas, pedido_id))
        anotar(con, sesion, "estrellas", f"La casa {p['casa']} calificó a la {pipa_de(con, viaje_de(con, pedido_id))['nombre']} "
               f"con {estrellas} {'estrella' if estrellas == 1 else 'estrellas'}.")


def mandar_mensaje(sesion, pedido_id, de, codigo) -> None:
    if codigo not in MENSAJES[de]:
        raise Problema(422, "Ese mensaje no existe.")
    with transaccion() as con:
        la_sesion(con, sesion)
        p = cargar_pedido(con, sesion, pedido_id)
        if p["estado"] in ("cancelado", "en_espera"):
            raise Problema(409, "Esta casa todavía no tiene pipa.")
        if con.execute("SELECT COUNT(*) n FROM mensajes WHERE pedido_id=?", (pedido_id,)).fetchone()["n"] >= 20:
            raise Problema(429, "Ya hay muchos mensajes en este pedido.")
        con.execute("INSERT INTO mensajes (pedido_id,de,codigo,cuando) VALUES (?,?,?,?)",
                    (pedido_id, de, codigo, ahora()))


def borrar_sesion(sesion) -> None:
    with transaccion() as con:
        con.execute("DELETE FROM sesiones WHERE id=?", (sesion or "",))


def borrar_vencidas() -> None:
    with transaccion() as con:
        con.execute("DELETE FROM sesiones WHERE vence<=?", (ahora(),))
        con.execute("DELETE FROM webhooks WHERE recibido_en<?", (ahora() - 7 * 86400,))
