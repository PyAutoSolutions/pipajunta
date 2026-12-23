"""Todo lo que las pantallas necesitan saber de una sesión, en una sola consulta."""
import json

from . import bitacora, eventos, recibos
from .db import ahora, ahora_ms, transaccion
from .optimizador import (CARGA_MINIMA, METROS_POR_MINUTO, MINUTOS_DESCARGA,
                          le_sirve, litros_de, llegadas, mejor_carga, mejor_insercion, metros)
from .pedidos import (EN_CURSO, MENSAJES, casa_de, en_espera, km, la_sesion, motor_de,
                      paradas_de, terminado, totales)


def _cobros(con, sesion):
    """Los cobros vigentes de cada pedido, por método."""
    r = {}
    for c in con.execute("SELECT c.* FROM cobros c JOIN pedidos p ON p.id=c.pedido_id "
                         "WHERE p.sesion_id=? AND c.estado='vigente' ORDER BY c.id", (sesion,)):
        r.setdefault(c["pedido_id"], {})[c["metodo"]] = {
            "qr": c["qr_string"], "url": c["enlace_url"], "vence": c["vence"], "creado": c["creado"], "monto": c["monto_centavos"],
            "total_ejemplo": c["total_ejemplo_centavos"], "litros": c["litros"]}
    return r


def _pagos(con, sesion):
    r = {}
    for g in con.execute("SELECT c.pedido_id, c.litros, c.metodo, g.* FROM pagos g JOIN cobros c ON c.id=g.cobro_id "
                         "JOIN pedidos p ON p.id=c.pedido_id WHERE p.sesion_id=? ORDER BY g.n", (sesion,)):
        r.setdefault(g["pedido_id"], []).append(g)
    return r


def _mensajes(con, sesion):
    r = {}
    for m in con.execute("SELECT m.* FROM mensajes m JOIN pedidos p ON p.id=m.pedido_id "
                         "WHERE p.sesion_id=? ORDER BY m.id", (sesion,)):
        r.setdefault(m["pedido_id"], []).append(
            {"id": m["id"], "de": m["de"], "texto": MENSAJES[m["de"]][m["codigo"]], "cuando": m["cuando"]})
    return r


def _por_que_espera(casa, viajes) -> str:
    """La regla que hoy deja a esta casa en la lista de espera."""
    if not viajes:
        return "Todavía no hay ninguna pipa con viaje."
    con_lugar = [v for v in viajes if v["motor"].capacidad - litros_de(v["ruta"]) >= casa.litros]
    if not con_lugar:
        return f"Ninguna pipa con viaje tiene {casa.litros:,} litros libres."
    entra = [v for v in con_lugar if v["motor"].angosta_ok or not casa.angosta]
    if not entra:
        return f"Hay lugar en la {con_lugar[0]['nombre']}, pero no entra a calles angostas."
    paga = [v for v in entra if le_sirve(v["motor"], casa)]
    if not paga:
        return f"Hay lugar en la {entra[0]['nombre']}, pero cobraría más que su precio máximo."
    if not any(mejor_insercion(v["motor"], v["ruta"], casa, v["fijas"]) for v in paga):
        return f"Hay lugar en la {paga[0]['nombre']}, pero no pasa en su horario."
    return "Se está buscando lugar."


def estado_sesion(sesion: str) -> dict:
    with transaccion() as con:
        s = la_sesion(con, sesion)
        pipas = {p["id"]: p for p in con.execute("SELECT * FROM pipas WHERE sesion_id=? ORDER BY id", (sesion,))}
        cobros, pagos, mensajes = _cobros(con, sesion), _pagos(con, sesion), _mensajes(con, sesion)

        def ver(p, total=None, **extra):
            gs = pagos.get(p["id"], [])
            g = next((g for g in gs if not g["duplicado"]), None)
            vigentes = cobros.get(p["id"], {}) if p["estado"] == "cobrando" else {}
            return {
                "id": p["id"], "casa": p["casa"], "alias": p["alias"], "propio": bool(p["propio"]),
                "lat": p["lat"], "lng": p["lng"], "litros": p["litros"], "litros_pedidos": p["litros_pedidos"],
                "espacio_libre": p["espacio_libre_l"], "desde": p["desde"], "hasta": p["hasta"],
                "angosta": bool(p["calle_angosta"]), "indicaciones": [i for i in p["indicaciones"].split(",") if i],
                "estado": p["estado"], "total": total, "precio_max": p["precio_max_centavos"],
                "cobro": vigentes.get("qr"), "cobro_celular": vigentes.get("celular"),
                "cobro_enlace": vigentes.get("enlace"),
                "pago": {"folio": g["folio"], "monto": g["monto_centavos"], "pagado_en": g["pagado_en"],
                         "referencia": str(p["id"] % 10_000_000), "metodo": g["metodo"], "via": g["via"],
                         "recibido_ms": g["recibido_ms"], "guardado_ms": g["guardado_ms"],
                         "verificar": recibos.enlace(g["folio"], g["monto_centavos"], g["pagado_en"], g["litros"])}
                if g and p["estado"] in ("pagado", "descargado") else None,
                "duplicados": sum(x["duplicado"] for x in gs),
                "recepcion": p["recepcion"], "estrellas": p["estrellas"], "mensajes": mensajes.get(p["id"], []), **extra}

        viajes, motores = [], []
        for v in con.execute("SELECT * FROM viajes WHERE sesion_id=? ORDER BY pipa_id", (sesion,)).fetchall():
            pipa, paradas = pipas[v["pipa_id"]], paradas_de(con, v["id"])
            tot, motor, ruta = totales(con, v, paradas), motor_de(pipa), [casa_de(p) for p in paradas]
            litros, horas = litros_de(ruta), llegadas(motor, ruta)
            base = v["litros_precio_fijo"] or litros
            fijas = sum(p["estado"] in EN_CURSO for p in paradas)
            pagadas = [p for p in paradas if p["estado"] in ("pagado", "descargado")]
            notas = [p["estrellas"] for p in paradas if p["estrellas"]]
            vuelta = metros(ruta[-1], motor) // METROS_POR_MINUTO if ruta else 0
            motores.append({"nombre": pipa["nombre"], "motor": motor, "ruta": ruta, "fijas": fijas})
            viajes.append({
                "id": v["id"], "pipa": pipa["nombre"], "pipa_id": pipa["id"], "activa": bool(pipa["activa"]),
                "capacidad": pipa["capacidad_l"], "precio": pipa["precio_centavos"],
                "angosta_ok": bool(pipa["calle_angosta_ok"]), "salida": [pipa["lat"], pipa["lng"]],
                "inicio": motor.inicio, "regreso": (horas[-1] + MINUTOS_DESCARGA + vuelta) if ruta else motor.inicio,
                "retraso": pipa["retraso_min"], "litros": litros, "libres": pipa["capacidad_l"] - litros,
                "km": v["km_estimados"], "version": v["version"], "precio_fijo": bool(v["litros_precio_fijo"]),
                "precio_litro": pipa["precio_centavos"] / 100 / base if base else None,
                "precio_litro_max": pipa["precio_centavos"] / pipa["capacidad_l"] / CARGA_MINIMA,
                "km_separados": km(sum(2 * metros(motor, c) for c in ruta)),
                "calificacion": {"promedio": round(sum(notas) / len(notas), 1), "cuantas": len(notas)} if notas else None,
                "terminado": terminado(paradas), "entregados": sum(p["litros"] for p in paradas if p["estado"] == "descargado"),
                "cobrado": sum(tot[p["id"]] for p in pagadas),
                "por_cobrar": sum(tot[p["id"]] for p in paradas if p not in pagadas),
                "paradas": [ver(p, tot[p["id"]], hora=h) for p, h in zip(paradas, horas)],
            })
        filas = en_espera(con, sesion)
        con_viaje = {v["pipa_id"] for v in viajes}
        juntos = sum(p["litros"] for p in filas)
        return {
            "vence": s["vence"], "ahora": ahora(), "ahora_ms": ahora_ms(), "viajes": viajes,
            "espera": [ver(p, motivo=_por_que_espera(casa_de(p), motores)) for p in filas],
            "pipas_libres": [{
                "id": p["id"], "nombre": p["nombre"], "capacidad": p["capacidad_l"], "precio": p["precio_centavos"],
                "angosta_ok": bool(p["calle_angosta_ok"]), "inicio": p["inicio"], "activa": bool(p["activa"]),
                "minimo": p["capacidad_l"] * CARGA_MINIMA // 100,
                "precio_litro_max": p["precio_centavos"] / p["capacidad_l"] / CARGA_MINIMA,
                "juntos": mejor_carga(motor_de(p), [casa_de(x) for x in filas])}
                for p in pipas.values() if p["id"] not in con_viaje],
            "en_espera_litros": juntos,
            "ultimo_cambio": json.loads(s["ultimo_cambio"]) if s["ultimo_cambio"] else None,
            "bitacora": bitacora.leer(con, sesion), "hechos": bitacora.hechos(con, sesion),
            "pantallas": eventos.abiertas(sesion), "enlace": f"/unirse/{sesion}",
        }
