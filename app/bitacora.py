"""Lo que fue pasando en la demo, en frases ya escritas. Nunca lleva texto del usuario."""
from .db import ahora

VISIBLES = 40


def anotar(con, sesion: str, tipo: str, texto: str) -> None:
    con.execute("INSERT INTO bitacora (sesion_id,cuando,tipo,texto) VALUES (?,?,?,?)", (sesion, ahora(), tipo, texto))


def leer(con, sesion: str) -> list[dict]:
    """Los últimos movimientos, del más nuevo al más viejo."""
    return [{"id": b["id"], "cuando": b["cuando"], "tipo": b["tipo"], "texto": b["texto"]} for b in con.execute(
        "SELECT * FROM bitacora WHERE sesion_id=? ORDER BY id DESC LIMIT ?", (sesion, VISIBLES))]


def hechos(con, sesion: str) -> list[str]:
    """Qué tipos de movimiento ya ocurrieron. Con esto avanza la guía de la demo."""
    return [t["tipo"] for t in con.execute(
        "SELECT DISTINCT tipo FROM bitacora WHERE sesion_id=? ORDER BY tipo", (sesion,))]
