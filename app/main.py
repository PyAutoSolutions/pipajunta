"""Arranque y rutas de PipaJunta."""
import asyncio
import hashlib
import logging
import os
import secrets
import threading
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import Cookie, Depends, FastAPI, Path as EnRuta, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from starlette.exceptions import HTTPException

from . import cobros, datos_demo, db, eventos, laboratorio, mis_datos, pagina, pedidos, piperos, recibos
from .errores import Problema
from .vista import estado_sesion

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("pipajunta")

COOKIE = "pipajunta"
PANTALLAS = ("/", "/pedir", "/viaje", "/casa", "/puerta", "/pagar", "/recibo", "/pipero", "/resumen", "/laboratorio",
             "/como-funciona", "/privacidad", "/verificar", "/estado", "/gracias", "/herramientas", "/repartir", "/medir",
             "/cartel", "/reto", "/trampas", "/hoja", "/estudio", "/documentos", "/gemelo", "/mando", "/asistente",
             "/riesgo", "/semana", "/puntos", "/prioridad", "/turnos", "/bitacora", "/entrega",
             "/manejar", "/agua", "/manguera")
CUERPO_MAXIMO = 65_536


async def _cada(segundos, tarea):
    while True:
        try:
            await run_in_threadpool(tarea)
        except Exception:
            log.exception("Falló %s; se intenta otra vez", tarea.__name__)
        await asyncio.sleep(segundos)


@asynccontextmanager
async def vida(_app):
    db.abrir()
    eventos.iniciar()
    tareas = [asyncio.create_task(_cada(3, cobros.conciliar)),
              asyncio.create_task(_cada(600, pedidos.borrar_vencidas))]
    yield
    for t in tareas:
        t.cancel()
    await asyncio.gather(*tareas, return_exceptions=True)
    db.cerrar()


app = FastAPI(title="PipaJunta", lifespan=vida, docs_url=None, redoc_url=None, openapi_url=None)


# ---------- seguridad ----------

class Limite:
    """Cuántas veces por hora se puede hacer algo con una misma clave. Vive en memoria."""

    def __init__(self, maximo: int, ventana: int = 3600):
        self.maximo, self.ventana = maximo, ventana
        self._usos, self._candado = defaultdict(deque), threading.Lock()

    def permitir(self, clave: str) -> bool:
        with self._candado:
            t = time.monotonic()
            if len(self._usos) > 5000:
                for k in [k for k, v in self._usos.items() if not v or v[-1] < t - self.ventana]:
                    del self._usos[k]
            usos = self._usos[clave]
            while usos and usos[0] < t - self.ventana:
                usos.popleft()
            if len(usos) >= self.maximo:
                return False
            usos.append(t)
            return True


limite_cobros, limite_demo = Limite(15), Limite(60)
limite_celular, limite_laboratorio, limite_verificar = Limite(3), Limite(200), Limite(120)
_lugares_laboratorio = threading.BoundedSemaphore(2)
_sal = secrets.token_bytes(16)   # cambia en cada arranque: con ella nadie puede reconstruir un número


def ip_de(request: Request) -> str:
    # El proxy de Railway escribe X-Real-IP; fuera de Railway ese encabezado no es confiable.
    if os.environ.get("RAILWAY_ENVIRONMENT_ID") and (real := request.headers.get("x-real-ip")):
        return real
    return request.client.host if request.client else "?"


def _https() -> bool:
    return os.environ.get("PUBLIC_URL", "").startswith("https://")


@app.middleware("http")
async def encabezados(request: Request, call_next):
    largo = request.headers.get("content-length", "0")
    if not largo.isdigit() or int(largo) > CUERPO_MAXIMO:
        return JSONResponse({"error": "Eso es demasiado grande."}, 413)
    r = await call_next(request)
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["X-Frame-Options"] = "DENY"
    # OpenStreetMap pide saber desde qué sitio se usan sus mapas; solo se manda el dominio.
    r.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    r.headers["Permissions-Policy"] = "camera=(), microphone=(self), geolocation=()"   # el micrófono es para pedir hablando
    r.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; "
        "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
    if _https():
        r.headers["Strict-Transport-Security"] = "max-age=31536000"
    if request.url.path.startswith("/api/"):
        r.headers["Cache-Control"] = "no-store"
    else:
        r.headers.setdefault("Cache-Control", "no-cache")
    return r


@app.exception_handler(Problema)
async def _problema(_r, e: Problema):
    return JSONResponse({"error": e.texto}, e.codigo)


@app.exception_handler(RequestValidationError)
async def _invalido(_r, e: RequestValidationError):
    if any(x["type"] == "extra_forbidden" for x in e.errors()):
        return JSONResponse({"error": "Mandaste un dato que no se acepta. El monto y el estado los decide el servidor."}, 422)
    return JSONResponse({"error": "Revisa los datos: falta alguno o no es válido."}, 422)


@app.exception_handler(HTTPException)
async def _http(request: Request, e: HTTPException):
    # Una dirección que no existe abre la app, que lo explica y ofrece volver.
    if e.status_code == 404 and "text/html" in request.headers.get("accept", ""):
        return HTMLResponse(pagina.html(str(request.base_url)), 404)
    return JSONResponse({"error": "Eso no existe." if e.status_code == 404 else "No se pudo hacer."}, e.status_code)


def sesion_actual(pipajunta: Annotated[str | None, Cookie()] = None) -> str:
    if not pipajunta:
        raise Problema(404, "Todavía no empiezas la demo.")
    return pipajunta


Sesion = Annotated[str, Depends(sesion_actual)]
Id = Annotated[int, EnRuta(ge=1, le=2**53)]


def _poner_cookie(r: Response, sesion: str) -> None:
    r.set_cookie(COOKIE, sesion, max_age=pedidos.DURACION_SESION, httponly=True, samesite="lax", secure=_https())


# ---------- datos que entran ----------

class Estricto(BaseModel):
    model_config = ConfigDict(extra="forbid")


class DatosPedido(Estricto):
    litros: int = Field(strict=True, ge=1, le=100_000)
    espacio_libre: int = Field(strict=True, ge=1, le=100_000)
    horario: Literal["manana", "tarde", "todo"]
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    angosta: bool = Field(False, strict=True)
    indicaciones: set[Literal["cisterna", "azotea", "manguera", "porton"]] = set()

    def datos(self):
        return (self.litros, self.espacio_libre, self.horario, self.lat, self.lng, self.angosta,
                [i for i in datos_demo.INDICACIONES if i in self.indicaciones])


class Litros(Estricto):
    litros: int = Field(strict=True, ge=1, le=100_000)


class Celular(Estricto):
    telefono: str = Field(pattern=r"^[0-9]{10}$")


class Mensaje(Estricto):
    de: Literal["pipero", "vecino"]
    codigo: str = Field(max_length=20)


class Recepcion(Estricto):
    problema: Literal["menos", "sucia", "tarde", "dano"] | None = None


class Calificacion(Estricto):
    estrellas: int = Field(strict=True, ge=1, le=5)


class Retraso(Estricto):
    minutos: int = Field(strict=True, ge=0, le=piperos.RETRASO_MAX, multiple_of=5)


class NuevaPipa(Estricto):
    capacidad: int = Field(strict=True, ge=3_000, le=20_000, multiple_of=500)
    precio: int = Field(strict=True, ge=300, le=8_000)   # pesos
    angosta_ok: bool = Field(strict=True)
    inicio: int = Field(strict=True, ge=6 * 60, le=17 * 60, multiple_of=30)


class CasaPropia(Estricto):
    lat: float = Field(ge=datos_demo.ZONA["sur"], le=datos_demo.ZONA["norte"], allow_inf_nan=False)
    lng: float = Field(ge=datos_demo.ZONA["oeste"], le=datos_demo.ZONA["este"], allow_inf_nan=False)
    litros: int = Field(strict=True, ge=pedidos.LITROS_MIN, le=pedidos.LITROS_MAX)


class Colonia(Estricto):
    casas: int = Field(strict=True, ge=0, le=laboratorio.MAX_CASAS)
    semilla: int = Field(strict=True, ge=0, le=999_999)
    grandes: int = Field(strict=True, ge=0, le=laboratorio.MAX_POR_TIPO)
    chicas: int = Field(strict=True, ge=0, le=laboratorio.MAX_POR_TIPO)
    angostas: bool = Field(strict=True)
    horarios: bool = Field(strict=True)
    propias: list[CasaPropia] = Field([], max_length=laboratorio.MAX_CASAS)


# ---------- demo ----------

@app.get("/api/info")
def info():
    maximo = pedidos.precio_maximo(1_000_000) / 1_000_000   # centavos por litro
    return {"cobro_listo": cobros.configurado(), "enlace_listo": cobros.enlace_disponible(), "cobro_real_centavos": cobros.monto_demo(),
            "video_url": os.environ.get("VIDEO_URL") or None, "precio_max_litro": round(maximo, 6),
            "zona": datos_demo.ZONA, "salida": datos_demo.SALIDA, "horarios": datos_demo.HORARIOS,
            "indicaciones": datos_demo.INDICACIONES, "mensajes": pedidos.MENSAJES, "problemas": pedidos.PROBLEMAS}


@app.post("/api/demo", status_code=201)
def crear_demo(request: Request, response: Response):
    if not limite_demo.permitir(ip_de(request)):
        raise Problema(429, "Se abrieron muchas demos desde esta conexión. Espera un rato.")
    sesion = pedidos.crear_sesion()
    _poner_cookie(response, sesion)
    return estado_sesion(sesion)


@app.delete("/api/demo", status_code=204)
def borrar_demo(sesion: Sesion):
    pedidos.borrar_sesion(sesion)
    eventos.avisar(sesion)
    r = Response(status_code=204)
    r.delete_cookie(COOKIE)
    return r


@app.get("/api/viajes")
def ver_viajes(sesion: Sesion):
    return estado_sesion(sesion)


@app.get("/api/mis-datos")
def descargar_mis_datos(sesion: Sesion):
    return JSONResponse(mis_datos.juntar(sesion), headers={"Content-Disposition": 'attachment; filename="mis-datos-pipajunta.json"'})


@app.get("/api/eventos")
async def ver_eventos(sesion: Sesion, request: Request):
    await run_in_threadpool(estado_sesion, sesion)   # 404 si la sesión no existe
    if eventos.abiertas(sesion) >= eventos.MAX_PANTALLAS:
        raise Problema(429, "Hay demasiadas pantallas abiertas con esta demo.")
    cola = eventos.suscribir(sesion)

    async def flujo():
        try:
            yield "retry: 2000\ndata: listo\n\n"
            while not await request.is_disconnected():
                try:
                    yield f"data: {await asyncio.wait_for(cola.get(), 15)}\n\n"
                except TimeoutError:
                    yield ": sigo aquí\n\n"
        finally:
            eventos.soltar(sesion, cola)

    return StreamingResponse(flujo(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})


# ---------- vecino ----------

@app.post("/api/pedidos", status_code=201)
def pedir(datos: DatosPedido, sesion: Sesion):
    r = pedidos.pedir(sesion, *datos.datos())
    eventos.avisar(sesion)
    return r


@app.put("/api/pedidos/{pedido_id}")
def cambiar(pedido_id: Id, datos: DatosPedido, sesion: Sesion):
    with cobros.con_candado(pedido_id):
        r = pedidos.cambiar(sesion, pedido_id, *datos.datos())
    eventos.avisar(sesion)
    return r


@app.post("/api/pedidos/{pedido_id}/cancelar")
def cancelar(pedido_id: Id, sesion: Sesion):
    with cobros.con_candado(pedido_id):
        r = pedidos.cancelar(sesion, pedido_id)
    eventos.avisar(sesion)
    return r


@app.post("/api/pedidos/{pedido_id}/regresar", status_code=201)
def regresar(pedido_id: Id, sesion: Sesion):
    r = pedidos.regresar(sesion, pedido_id)
    eventos.avisar(sesion)
    return r


@app.post("/api/pedidos/{pedido_id}/cobro-celular")
def cobrar_al_celular(pedido_id: Id, datos: Celular, sesion: Sesion, request: Request):
    # El número solo viaja al API. Aquí se cuenta con una huella que no se puede revertir.
    huella = hashlib.sha256(_sal + datos.telefono.encode()).hexdigest()
    cobros.crear_otro(sesion, pedido_id, "celular", lambda: limite_cobros.permitir(ip_de(request))
                      and limite_celular.permitir(huella), datos.telefono)
    return estado_sesion(sesion)


@app.post("/api/pedidos/{pedido_id}/cobro-enlace")
def cobrar_con_enlace(pedido_id: Id, sesion: Sesion, request: Request):
    """Para que pague otra persona: se le manda el enlace por mensaje."""
    cobros.crear_otro(sesion, pedido_id, "enlace", lambda: limite_cobros.permitir(ip_de(request)))
    return estado_sesion(sesion)


@app.post("/api/pedidos/{pedido_id}/revisar")
def revisar_pago(pedido_id: Id, sesion: Sesion):
    return {"encontrado": cobros.revisar(sesion, pedido_id)}


@app.post("/api/pedidos/{pedido_id}/recepcion", status_code=204)
def recepcion(pedido_id: Id, datos: Recepcion, sesion: Sesion):
    pedidos.recibir(sesion, pedido_id, datos.problema)
    eventos.avisar(sesion)


@app.post("/api/pedidos/{pedido_id}/calificacion", status_code=204)
def calificar(pedido_id: Id, datos: Calificacion, sesion: Sesion):
    pedidos.calificar(sesion, pedido_id, datos.estrellas)
    eventos.avisar(sesion)


@app.post("/api/pedidos/{pedido_id}/mensaje", status_code=204)
def mensaje(pedido_id: Id, datos: Mensaje, sesion: Sesion):
    pedidos.mandar_mensaje(sesion, pedido_id, datos.de, datos.codigo)
    eventos.avisar(sesion)


@app.get("/api/pedidos/{pedido_id}/calendario.ics")
def calendario(pedido_id: Id, sesion: Sesion):
    estado = estado_sesion(sesion)
    for v in estado["viajes"]:
        for p in v["paradas"]:
            if p["id"] == pedido_id:
                return Response(recibos.calendario(p, v, estado["ahora"]), media_type="text/calendar",
                                headers={"Content-Disposition": f'attachment; filename="pipa-casa-{p["casa"]}.ics"'})
    raise Problema(404, "Esta casa todavía no tiene hora de llegada.")


# ---------- pipero ----------

@app.post("/api/pedidos/{pedido_id}/llegada", status_code=204)
def llegada(pedido_id: Id, sesion: Sesion):
    pedidos.llegada(sesion, pedido_id)
    eventos.avisar(sesion)


@app.post("/api/pedidos/{pedido_id}/cobro")
def cobrar(pedido_id: Id, datos: Litros, sesion: Sesion, request: Request):
    cobros.crear(sesion, pedido_id, datos.litros, lambda: limite_cobros.permitir(ip_de(request)))
    return estado_sesion(sesion)


@app.post("/api/pedidos/{pedido_id}/descarga", status_code=204)
def descarga(pedido_id: Id, sesion: Sesion):
    pedidos.descargar(sesion, pedido_id)
    eventos.avisar(sesion)


@app.post("/api/viajes/{viaje_id}/retraso")
def retraso(viaje_id: Id, datos: Retraso, sesion: Sesion):
    r = piperos.retrasar(sesion, viaje_id, datos.minutos)
    eventos.avisar(sesion)
    return r


@app.post("/api/viajes/{viaje_id}/suspender")
def suspender(viaje_id: Id, sesion: Sesion):
    r = piperos.suspender(sesion, viaje_id)
    eventos.avisar(sesion)
    return r


@app.post("/api/pipas", status_code=201)
def ofrecer_pipa(datos: NuevaPipa, sesion: Sesion):
    r = piperos.ofrecer(sesion, datos.capacidad, datos.precio * 100, datos.angosta_ok, datos.inicio)
    eventos.avisar(sesion)
    return r


@app.post("/api/pipas/{pipa_id}/activar")
def activar_pipa(pipa_id: Id, sesion: Sesion):
    r = piperos.activar(sesion, pipa_id)
    eventos.avisar(sesion)
    return r


@app.get("/api/corte.csv")
def corte(sesion: Sesion):
    return Response(recibos.corte_csv(estado_sesion(sesion)), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="corte-pipajunta.csv"'})


# ---------- sin sesión ----------

@app.post("/api/laboratorio")
def probar_rutas(datos: Colonia, request: Request):
    if datos.grandes + datos.chicas == 0:
        raise Problema(422, "Pon al menos una pipa.")
    if not 1 <= datos.casas + len(datos.propias) <= laboratorio.MAX_CASAS:
        raise Problema(422, f"Pon entre 1 y {laboratorio.MAX_CASAS} casas.")
    if not limite_laboratorio.permitir(ip_de(request)):
        raise Problema(429, "Ya probaste muchas rutas en la última hora. Espera un rato.")
    if not _lugares_laboratorio.acquire(timeout=5):
        raise Problema(503, "Hay mucha gente probando rutas. Intenta otra vez.")
    try:
        return laboratorio.correr(**datos.model_dump(exclude={"propias"}), propias=[(c.lat, c.lng, c.litros) for c in datos.propias])
    finally:
        _lugares_laboratorio.release()


@app.get("/api/verificar")
def verificar(request: Request, f: Annotated[str, Query(max_length=40)], m: int, t: int, l: int,
              c: Annotated[str, Query(max_length=20)]):
    if not limite_verificar.permitir(ip_de(request)):
        raise Problema(429, "Se revisaron muchos recibos desde esta conexión. Espera un rato.")
    return {"autentico": recibos.es_autentico(f, m, t, l, c)}


@app.get("/api/estado")
def estado_servicio(request: Request):
    publica = cobros.sitio() or str(request.base_url).rstrip("/")
    return cobros.diagnostico() | {"cobro_listo": cobros.configurado(), "webhook": f"{publica}/webhooks/pey",
                                   "ahora": db.ahora()}


@app.get("/salud")
def salud():
    with db.transaccion() as con:
        con.execute("SELECT COUNT(*) FROM sesiones").fetchone()
    return {"app": "bien", "base_de_datos": "bien", "cobro_configurado": cobros.configurado()}


@app.post("/webhooks/pey")
async def webhook(request: Request):
    recibido_ms, crudo = db.ahora_ms(), b""
    async for pedazo in request.stream():
        crudo += pedazo
        if len(crudo) > CUERPO_MAXIMO:
            return JSONResponse({"resultado": "cuerpo_invalido"}, 413)
    codigo, resultado = await run_in_threadpool(cobros.recibir_webhook, crudo, dict(request.headers), recibido_ms)
    return JSONResponse({"resultado": resultado}, codigo)


# ---------- pantallas ----------

@app.get("/unirse/{sesion}")
def unirse(sesion: str):
    """Abre la misma demo en otro aparato, para pagar desde el celular o invitar a un vecino."""
    try:
        estado_sesion(sesion)
    except Problema:
        return RedirectResponse("/", 303)
    r = RedirectResponse("/viaje", 303)
    _poner_cookie(r, sesion)
    return r


def _pantalla(request: Request):
    return HTMLResponse(pagina.html(str(request.base_url)))


for _ruta in PANTALLAS:
    app.add_api_route(_ruta, _pantalla, methods=["GET", "HEAD"], include_in_schema=False)


@app.get("/sw.js", include_in_schema=False)
def service_worker():
    return Response(pagina.SERVICE_WORKER, media_type="text/javascript")


@app.get("/app.webmanifest", include_in_schema=False)
def manifiesto():
    return FileResponse(pagina.WEB / "app.webmanifest", media_type="application/manifest+json")


@app.get("/robots.txt", include_in_schema=False)
def robots():
    return Response("User-agent: *\nDisallow: /api/\nDisallow: /unirse/\n", media_type="text/plain")


app.add_middleware(pagina.Comprimir, minimum_size=1000, compresslevel=6)
app.mount(pagina.RAIZ, pagina.Fijos(directory=pagina.WEB), name="fijos")
app.mount("/estatico", StaticFiles(directory=pagina.WEB), name="estatico")
