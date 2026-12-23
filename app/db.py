"""SQLite: tablas y transacciones. El dinero va siempre en centavos enteros."""
import os
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path

VERSION = 3   # súbela si cambia el esquema
DE_SESION = ("webhooks", "cobros", "mensajes", "bitacora", "paradas", "viajes", "pedidos", "pipas", "sesiones")

ESQUEMA = """
CREATE TABLE IF NOT EXISTS sesiones (
  id TEXT PRIMARY KEY, creada INTEGER NOT NULL, vence INTEGER NOT NULL, ultimo_cambio TEXT);
CREATE TABLE IF NOT EXISTS pipas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, sesion_id TEXT NOT NULL REFERENCES sesiones(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL, capacidad_l INTEGER NOT NULL, precio_centavos INTEGER NOT NULL,
  calle_angosta_ok INTEGER NOT NULL, inicio INTEGER NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
  activa INTEGER NOT NULL DEFAULT 1, retraso_min INTEGER NOT NULL DEFAULT 0, propia INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, sesion_id TEXT NOT NULL REFERENCES sesiones(id) ON DELETE CASCADE,
  casa INTEGER NOT NULL, alias TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
  litros INTEGER NOT NULL, litros_pedidos INTEGER NOT NULL, espacio_libre_l INTEGER NOT NULL,
  desde INTEGER NOT NULL, hasta INTEGER NOT NULL, calle_angosta INTEGER NOT NULL DEFAULT 0,
  indicaciones TEXT NOT NULL DEFAULT '', propio INTEGER NOT NULL DEFAULT 0,
  precio_max_centavos INTEGER NOT NULL, total_centavos INTEGER,
  estado TEXT NOT NULL, recepcion TEXT, estrellas INTEGER CHECK (estrellas BETWEEN 1 AND 5),
  CHECK (litros > 0 AND litros <= espacio_libre_l AND litros <= litros_pedidos));
CREATE TABLE IF NOT EXISTS viajes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, sesion_id TEXT NOT NULL REFERENCES sesiones(id) ON DELETE CASCADE,
  pipa_id INTEGER NOT NULL UNIQUE REFERENCES pipas(id) ON DELETE CASCADE,
  km_estimados REAL NOT NULL, version INTEGER NOT NULL DEFAULT 1, litros_precio_fijo INTEGER);
CREATE TABLE IF NOT EXISTS paradas (
  viaje_id INTEGER NOT NULL REFERENCES viajes(id) ON DELETE CASCADE,
  pedido_id INTEGER NOT NULL UNIQUE REFERENCES pedidos(id) ON DELETE CASCADE, orden INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cobros (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  metodo TEXT NOT NULL DEFAULT 'qr', codi_qr_id TEXT UNIQUE, transaccion_id TEXT UNIQUE, enlace_id TEXT UNIQUE,
  qr_string TEXT, enlace_url TEXT,
  litros INTEGER NOT NULL, total_ejemplo_centavos INTEGER NOT NULL,
  monto_centavos INTEGER NOT NULL, creado INTEGER NOT NULL, vence INTEGER NOT NULL,
  consultado INTEGER NOT NULL DEFAULT 0, estado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pagos (
  n INTEGER PRIMARY KEY AUTOINCREMENT, folio TEXT NOT NULL UNIQUE, transaction_id TEXT NOT NULL UNIQUE,
  cobro_id INTEGER, monto_centavos INTEGER NOT NULL, pagado_en INTEGER NOT NULL,
  duplicado INTEGER NOT NULL DEFAULT 0, via TEXT NOT NULL, recibido_ms INTEGER NOT NULL, guardado_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS webhooks (
  webhook_id TEXT PRIMARY KEY, recibido_en INTEGER NOT NULL, resultado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bitacora (
  id INTEGER PRIMARY KEY AUTOINCREMENT, sesion_id TEXT NOT NULL REFERENCES sesiones(id) ON DELETE CASCADE,
  cuando INTEGER NOT NULL, tipo TEXT NOT NULL, texto TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mensajes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  de TEXT NOT NULL, codigo TEXT NOT NULL, cuando INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS pipas_sesion ON pipas(sesion_id);
CREATE INDEX IF NOT EXISTS pedidos_sesion ON pedidos(sesion_id);
CREATE INDEX IF NOT EXISTS viajes_sesion ON viajes(sesion_id);
CREATE INDEX IF NOT EXISTS paradas_viaje ON paradas(viaje_id);
CREATE INDEX IF NOT EXISTS cobros_pedido ON cobros(pedido_id);
CREATE INDEX IF NOT EXISTS cobros_estado ON cobros(estado);
CREATE INDEX IF NOT EXISTS pagos_cobro ON pagos(cobro_id);
CREATE INDEX IF NOT EXISTS bitacora_sesion ON bitacora(sesion_id);
CREATE INDEX IF NOT EXISTS mensajes_pedido ON mensajes(pedido_id);
"""

_candado = threading.RLock()
_con: sqlite3.Connection | None = None


def abrir(ruta: str | None = None) -> None:
    global _con
    ruta = ruta or os.environ.get("DATABASE_PATH", "datos/pipajunta.db")
    Path(ruta).parent.mkdir(parents=True, exist_ok=True)
    _con = sqlite3.connect(ruta, check_same_thread=False, isolation_level=None)
    _con.row_factory = sqlite3.Row
    _con.execute("PRAGMA journal_mode=WAL")
    _con.execute("PRAGMA busy_timeout=5000")
    anterior = _con.execute("PRAGMA user_version").fetchone()[0]
    if anterior != VERSION:
        # Las demos duran 24 horas, así que con otro esquema se empieza de cero.
        # Los pagos sí se conservan desde la versión 2.
        for tabla in DE_SESION + (("pagos",) if anterior < 2 else ()):
            _con.execute(f"DROP TABLE IF EXISTS {tabla}")
        _con.execute(f"PRAGMA user_version={VERSION}")
    _con.execute("PRAGMA foreign_keys=ON")
    _con.executescript(ESQUEMA)
    # Un reinicio a media creación deja el cobro sin QR: nadie lo vio, no sirve.
    _con.execute("UPDATE cobros SET estado='fallido' WHERE estado='creando'")


def cerrar() -> None:
    global _con
    if _con:
        _con.close()
        _con = None


@contextmanager
def transaccion():
    """Todo o nada. Un solo hilo a la vez usa la conexión."""
    with _candado:
        _con.execute("BEGIN IMMEDIATE")
        try:
            yield _con
        except BaseException:
            _con.execute("ROLLBACK")
            raise
        _con.execute("COMMIT")


def ahora() -> int:
    return int(time.time())


def ahora_ms() -> int:
    return int(time.time() * 1000)
