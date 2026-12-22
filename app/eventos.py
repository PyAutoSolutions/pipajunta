"""Avisos en vivo. Solo dicen que algo cambió; la pantalla vuelve a pedir los datos."""
import asyncio

MAX_PANTALLAS = 8   # por demo

_bucle: asyncio.AbstractEventLoop | None = None
_colas: dict[str, set[asyncio.Queue]] = {}


def iniciar() -> None:
    global _bucle
    _bucle = asyncio.get_running_loop()


def suscribir(sesion: str) -> asyncio.Queue:
    cola = asyncio.Queue(maxsize=1)   # varios avisos seguidos valen por uno
    _colas.setdefault(sesion, set()).add(cola)
    avisar(sesion)   # las demás pantallas ven que se conectó otra
    return cola


def soltar(sesion: str, cola: asyncio.Queue) -> None:
    grupo = _colas.get(sesion, set())
    grupo.discard(cola)
    if grupo:
        avisar(sesion)
    else:
        _colas.pop(sesion, None)


def abiertas(sesion: str) -> int:
    return len(_colas.get(sesion, ()))


def _repartir(sesion: str) -> None:
    for cola in _colas.get(sesion, ()):
        if cola.empty():
            cola.put_nowait("cambio")


def avisar(sesion: str) -> None:
    if _bucle and not _bucle.is_closed():
        _bucle.call_soon_threadsafe(_repartir, sesion)
