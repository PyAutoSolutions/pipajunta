"""Todo lo que el servidor guarda de una demo, para que la persona lo pueda descargar."""
from datetime import datetime

from .db import transaccion
from .pedidos import la_sesion
from .recibos import CDMX

# Qué se pide de cada tabla. La llave de la sesión y los identificadores de los cobros no salen.
CONSULTAS = {
    "pedidos": "SELECT casa, litros_pedidos, litros, espacio_libre_l, lat, lng, desde, hasta, calle_angosta, indicaciones, "
               "estado, recepcion, estrellas FROM pedidos WHERE sesion_id=? ORDER BY id",
    "pipas": "SELECT nombre, capacidad_l, precio_centavos, calle_angosta_ok, inicio, retraso_min, activa "
             "FROM pipas WHERE sesion_id=? ORDER BY id",
    "paradas": "SELECT i.nombre pipa, s.orden, p.casa FROM paradas s JOIN pedidos p ON p.id=s.pedido_id "
               "JOIN viajes v ON v.id=s.viaje_id JOIN pipas i ON i.id=v.pipa_id WHERE p.sesion_id=? ORDER BY i.id, s.orden",
    "cobros": "SELECT p.casa, c.metodo, c.litros, c.monto_centavos, c.creado, c.vence, c.estado "
              "FROM cobros c JOIN pedidos p ON p.id=c.pedido_id WHERE p.sesion_id=? ORDER BY c.id",
    "pagos": "SELECT p.casa, g.folio, g.transaction_id, g.monto_centavos, g.pagado_en, g.duplicado "
             "FROM pagos g JOIN cobros c ON c.id=g.cobro_id JOIN pedidos p ON p.id=c.pedido_id WHERE p.sesion_id=? ORDER BY g.n",
    "mensajes": "SELECT p.casa, m.de, m.codigo, m.cuando FROM mensajes m JOIN pedidos p ON p.id=m.pedido_id "
                "WHERE p.sesion_id=? ORDER BY m.id",
    "movimientos": "SELECT cuando, texto FROM bitacora WHERE sesion_id=? ORDER BY id",
}
FECHAS = ("creado", "vence", "pagado_en", "cuando")


def _fecha(segundos: int) -> str:
    return datetime.fromtimestamp(segundos, CDMX).isoformat()


def juntar(sesion: str) -> dict:
    with transaccion() as con:
        s = la_sesion(con, sesion)
        tablas = {nombre: [{k: _fecha(v) if k in FECHAS else v for k, v in dict(f).items()} for f in con.execute(sql, (sesion,))]
                  for nombre, sql in CONSULTAS.items()}
    return {"que_es": "Todo lo que PipaJunta guarda de esta demo. Las casas, las pipas y los precios son ficticios.",
            "empezo": _fecha(s["creada"]), "se_borra": _fecha(s["vence"]), **tablas}
