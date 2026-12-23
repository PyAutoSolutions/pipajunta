"""Prepara los sonidos: recorta grabaciones reales de dominio público (CC0, freesound.org, por ESC-50) y fabrica los que no había.

Uso: python voces/sonidos.py carpeta_esc web/sonidos
"""
import json, subprocess, sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

ESC, SAL = Path(sys.argv[1]), Path(sys.argv[2])
R = 44100
rng = np.random.default_rng(7)
SAL.mkdir(parents=True, exist_ok=True)
CICLOS = {"reversa": [0.9, 0], "escoba": [0.75, 0]}   # los que suenan una y otra vez: cuánto dura la vuelta y dónde empieza


def lee(k):
    x, sr = sf.read(ESC / f"{k}.wav")
    x = x.mean(1) if x.ndim > 1 else x
    n = np.nonzero(np.abs(x) > 1e-4)[0]
    return x[n[0]:n[-1]].astype(float)


def paso(x, tipo, f, n=2):
    return sosfilt(butter(n, f, tipo, fs=R, output="sos"), x)


def env(x, ms=8):
    m = int(R * ms / 1000)
    return np.sqrt(np.convolve(x**2, np.ones(m) / m, "same"))


def trozos(x, piso=0.1, junta=0.12, cola=0.12, minimo=0.03):
    """Separa los golpes o ladridos de una grabación."""
    e = env(x)
    k = np.nonzero(e > e.max() * piso)[0]
    c = np.split(k, np.nonzero(np.diff(k) > junta * R)[0] + 1)
    return [x[max(q[0] - int(0.012 * R), 0):q[-1] + int(cola * R)] for q in c if len(q) > minimo * R]


def borde(x, a=0.004, b=0.06):
    x = x.copy()
    a, b = int(a * R), min(int(b * R), len(x) // 2)
    x[:a] *= np.linspace(0, 1, a)
    x[-b:] *= np.linspace(1, 0, b) ** 1.5
    return x


def guarda(n, x, pico=0.8, kb=64, rms=None):
    x = np.asarray(x, float)
    x = x - x.mean()
    x = x * (rms / np.sqrt((x**2).mean()) if rms else pico / np.abs(x).max())
    x = np.tanh(x * 0.95) / 0.95 if rms else x
    sf.write("/tmp/q.wav", x, R)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "/tmp/q.wav", "-ac", "1", "-b:a", f"{kb}k", "-map_metadata", "-1", str(SAL / f"{n}.mp3")], check=True)
    print(n, round(len(x) / R, 2), "s", flush=True)


def vuelta(n, x, seg, rms=0.1, kb=64, cruce=0.5):
    """Un ciclo sin costura: dura seg exactos y trae un poco de más a los lados."""
    N, c = int(seg * R), int(cruce * R)
    if len(x) < N + c:
        N = len(x) - c
        print("  ajusta", n, round(N / R, 2))
    y = x[:N].copy()
    w = np.linspace(0, 1, c)
    y[:c] = y[:c] * np.sqrt(w) + x[N:N + c] * np.sqrt(1 - w)
    e = int(0.15 * R)
    CICLOS[n] = [round(N / R, 4), 0.15]
    guarda(n, np.r_[y[-e:], y, y[:e]], rms=rms, kb=kb)


def ruido(s):
    return rng.standard_normal(int(s * R))


def t_(s):
    return np.arange(int(s * R)) / R


def cuarto(x, s=0.35, mezcla=0.12):
    """Un poco de eco de calle."""
    h = paso(ruido(s) * np.exp(-t_(s) * 14), "low", 5000)
    y = fftconvolve(x, h / np.sqrt((h**2).sum()))
    return np.r_[x, np.zeros(len(y) - len(x))] + y * mezcla


# ---------- grabaciones ----------
vuelta("motor-quieto", lee("4-186940-A-44"), 2.2, 0.16)
vuelta("motor", lee("5-243773-B-44"), 4.2, 0.16)
vuelta("coche", lee("3-141240-B-44"), 3.8, 0.14)
vuelta("bomba", lee("4-186935-A-44"), 2.0, 0.12)
vuelta("lluvia", lee("1-56311-A-10"), 4.3, 0.12)
vuelta("viento", paso(lee("5-117773-A-16"), "low", 3000), 4.3, 0.13)
vuelta("aves", paso(lee("4-187769-B-14"), "high", 900), 4.4, 0.07)
vuelta("grillos", lee("4-195707-A-13"), 4.4, 0.06)
vuelta("gallinas", lee("4-200330-B-6"), 4.0, 0.1)
vuelta("chorro", lee("5-205589-B-17"), 3.4, 0.12)
vuelta("olas", lee("4-182613-A-11"), 4.3, 0.12)
P = [("perro1", "3-155312-A-0"), ("perro2", "2-114587-A-0"), ("perro3", "4-184575-A-0"), ("perro4", "5-208030-A-0")]
for n, k in P:
    q = trozos(lee(k), 0.12, 0.35, 0.12)
    guarda(n, borde(max(q, key=lambda z: np.abs(z).max())[:int(1.6 * R)]), 0.85)
for n, k in [("gato1", "5-177614-A-5"), ("gato2", "5-256452-A-5"), ("gallo", "5-200334-B-1"), ("risa-h", "3-119459-A-26"), ("risa-n", "4-164243-A-26"), ("risa-m", "1-72695-A-26"), ("tos", "4-155650-A-24"), ("estornudo", "3-150231-A-21"), ("claxon1", "1-17124-A-43"), ("claxon2", "4-175855-A-43"), ("claxon3", "5-179866-A-43"), ("gota", "3-156907-A-15"), ("lata", "5-236299-A-34")]:
    q = max(trozos(lee(k), 0.06, 0.5, 0.15), key=lambda z: (z**2).sum())
    guarda(n, borde(q[:int(3 * R)], b=0.1), 0.8)
guarda("trueno1", borde(lee("3-144891-A-19"), 0.02, 1.2), 0.9)
guarda("trueno2", borde(lee("4-156993-A-19"), 0.02, 1.2), 0.9)
guarda("campana", borde(lee("5-219044-A-46")[:int(4.5 * R)], 0.01, 1), 0.7)
guarda("aplauso", borde(lee("3-138114-A-22")[:int(3.4 * R)], 0.05, 1.2), 0.7)
guarda("chapuzon", borde(max(trozos(lee("4-174797-A-15"), 0.08, 0.3, 0.3), key=lambda z: np.abs(z).max())[:int(1.6 * R)], b=0.3), 0.85)
c = [q for k in ("2-117615-B-48", "1-160563-A-48", "2-117615-D-48") for q in trozos(lee(k), 0.12, 0.3, 0.5)]
for i, q in enumerate(sorted(c, key=lambda z: -np.abs(z).max())[:3]):
    guarda(f"cohete{i + 1}", borde(q[:int(2.5 * R)], b=0.5), 0.9)
x = lee("5-244310-A-25")
e = env(x, 20)
m, k = [], int(0.2 * R)
while len(m) < 6:
    i = int(np.argmax(e))
    m.append(i)
    e[max(i - k, 0):i + k] = 0
for i, p in enumerate(m):
    guarda(f"paso{i + 1}", borde(x[max(p - int(0.06 * R), 0):p + int(0.2 * R)], 0.01, 0.1), 0.6)

# ---------- fabricados ----------
def golpe(fs, caida, s, duro=0.25):
    t = t_(s)
    y = sum(a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t * d) for f, a, d in zip(fs, np.linspace(1, 0.35, len(fs)), np.linspace(caida, caida * 2.6, len(fs))))
    return y / np.abs(y).max() + duro * paso(ruido(s), "band", [500, 6000]) * np.exp(-t * 90)


guarda("tambo", cuarto(borde(golpe([86, 143, 212, 305, 467, 702, 1130], 7, 1.1, 0.5)), 0.4, 0.1), 0.8)
guarda("garrafon", cuarto(borde(golpe([118, 187, 296, 540], 17, 0.5, 0.45)), 0.3, 0.08), 0.8)
guarda("cono", cuarto(borde(golpe([160, 240, 390], 30, 0.3, 0.8)), 0.3, 0.06), 0.7)
t = t_(0.9)
guarda("choque", cuarto(borde(golpe([58, 95, 171, 390, 823, 1490, 2310], 9, 0.9, 1.1) + 0.5 * paso(ruido(0.9), "band", [1500, 9000]) * np.exp(-t * 11) * (rng.random(len(t)) > 0.6)), 0.5, 0.12), 0.95)
t = t_(0.45)
guarda("tope", borde(np.sin(2 * np.pi * (72 - 40 * t) * t) * np.exp(-t * 11) + 0.18 * paso(ruido(0.45), "low", 900) * np.exp(-t * 16) + 0.06 * golpe([610, 930, 1480], 24, 0.45, 0)), 0.85)
t = t_(0.85)
guarda("frenos", borde(paso(ruido(0.85), "band", [1800, 9500]) * np.minimum(t * 60, 1) * np.exp(-t * 5.2) + 0.25 * np.sin(2 * np.pi * 95 * t) * np.exp(-t * 40)), 0.6)
t = t_(0.9)
b = np.sign(np.sin(2 * np.pi * 1180 * t)) * (t < 0.42)
guarda("reversa", borde(paso(paso(b, "low", 3800), "high", 700), 0.004, 0.02), 0.45)
t = t_(1.5)
h = sum(np.sin(2 * np.pi * f * k * t + k) * a for f in (233, 294, 349) for k, a in ((1, 1), (2, 0.8), (3, 0.62), (4, 0.42), (5, 0.3), (6, 0.2), (7, 0.13)))
h = np.tanh(h * 0.45) * np.minimum(t * 22, 1) * np.minimum((1.5 - t) * 9, 1) + 0.05 * paso(ruido(1.5), "band", [900, 4000])
guarda("claxon-pipa", cuarto(paso(h, "band", [180, 4800], 1), 0.6, 0.16), 0.85)
N = int(5.2 * R)
v = paso(ruido(5.2), "low", 420) * 2.2 + paso(ruido(5.2), "band", [700, 2600]) * 0.35
vuelta("llantas", v, 4.4, 0.12)
t = t_(0.75)
guarda("escoba", borde(paso(ruido(0.75), "band", [1500, 7800]) * np.sin(np.pi * t / 0.75) ** 1.6 * (0.75 + 0.25 * np.sign(paso(ruido(0.75), "low", 70)))), 0.5)
t = t_(0.5)
guarda("puerta", cuarto(borde(golpe([74, 128, 233, 415], 22, 0.5, 0.7) + np.r_[np.zeros(int(0.05 * R)), golpe([900, 1600, 2500], 60, 0.45, 0.4) * 0.25]), 0.3, 0.1), 0.85)
t = t_(1.3)
timbre = sum(np.sin(2 * np.pi * f * t) * a * np.exp(-t * d) for f, a, d in ((2140, 1, 4), (4310, 0.5, 6), (6890, 0.3, 9), (2158, 0.6, 4.2)))
guarda("timbre", borde(timbre + np.r_[np.zeros(int(0.16 * R)), timbre[:-int(0.16 * R)]]), 0.5)
t = t_(1.1)
guarda("aleteo", borde(paso(ruido(1.1), "band", [350, 3600]) * np.maximum(np.sin(2 * np.pi * 11 * t * (1 - t * 0.12)), 0) ** 2.2 * np.exp(-t * 1.5)), 0.7)


def bufido(f0, s, aspira):
    t = t_(s)
    f = f0 * (1 + 0.16 * np.sin(np.pi * t / s)) * (1 + 0.012 * paso(ruido(s), "low", 30) * 8)
    fase = 2 * np.pi * np.cumsum(f) / R
    g = (np.mod(fase, 2 * np.pi) / np.pi - 1) ** 3 + 0.35 * np.sin(fase / 2)
    g += (0.9 if aspira else 0.25) * ruido(s) * (0.4 + 0.6 * (np.sin(fase) > 0))
    y = sum(paso(g, "band", [c * 0.82, c * 1.2], 1) * a for c, a in ((760, 1), (1250, 0.8), (2500, 0.5), (3600, 0.25)))
    return y / np.abs(y).max() * np.sin(np.pi * np.minimum(t / s, 1)) ** 0.5


y = np.concatenate([q for i in range(5) for q in (bufido(610 - i * 18, 0.34, True) * 0.65, np.zeros(int(0.03 * R)), bufido(236 - i * 11, 0.52, False), np.zeros(int(0.05 * R)))])
guarda("burro", cuarto(y * np.linspace(1, 0.55, len(y)), 0.5, 0.12), 0.8)
t = t_(0.09)
guarda("casco", cuarto(borde(golpe([520, 830, 1340], 55, 0.16, 0.6)), 0.25, 0.05), 0.6)
guarda("toque", borde(np.sin(2 * np.pi * 900 * np.exp(-t * 12) * t) * np.exp(-t * 60)), 0.35)


def marimba(notas, paso_=0.11, s=0.9):
    y = np.zeros(int((len(notas) * paso_ + s) * R))
    t = t_(s)
    for i, f in enumerate(notas):
        q = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 22) + 0.12 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t * 50)) * np.exp(-t * 6)
        a = int(i * paso_ * R)
        y[a:a + len(q)] += q
    return cuarto(y, 0.5, 0.15)


guarda("exito", marimba([523.3, 659.3, 784, 1046.5]), 0.6)
guarda("aviso", marimba([587.3, 784], 0.14), 0.5)
guarda("error", marimba([330, 262], 0.16, 0.6), 0.5)
t = t_(0.7)
guarda("moneda", borde(sum(np.sin(2 * np.pi * f * t) * np.exp(-t * d) * a for f, d, a in ((3120, 9, 1), (4870, 12, 0.7), (7410, 18, 0.5), (9120, 25, 0.3))) + 0), 0.45)
t = t_(0.22)
guarda("balon", borde(np.sin(2 * np.pi * (190 - 260 * t) * t) * np.exp(-t * 24) + 0.15 * paso(ruido(0.22), "band", [800, 3000]) * np.exp(-t * 60)), 0.7)

# ---------- cumbia: bajo, güiro, congas, campana y acordeón ----------
bpm = 94
n4 = 60 / bpm
largo = 16 * n4
y = np.zeros(int((largo + 2) * R))


def pon(q, en, vol):
    a = int(en * R)
    y[a:a + len(q)] += q[:len(y) - a] * vol


def nota(m):
    return 440 * 2 ** ((m - 69) / 12)


def acordeon(f, s):
    t = t_(s)
    w = sum(np.sin(2 * np.pi * f * d * k * t + k * d) / k ** 1.05 for d in (1, 1.004, 0.9965, 2.003) for k in (1, 2, 3, 4, 5, 6, 7))
    return paso(w, "band", [250, 5200], 1) * np.minimum(t * 45, 1) * np.minimum((s - t) * 28, 1)


def bajo(f, s):
    t = t_(s)
    return (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t) + 0.15 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 3.2) * np.minimum(t * 200, 1) * np.minimum((s - t) * 60, 1)


def conga(f, d=14):
    t = t_(0.3)
    return np.sin(2 * np.pi * (f + 60 * np.exp(-t * 50)) * t) * np.exp(-t * d) + 0.3 * paso(ruido(0.3), "band", [900, 4500]) * np.exp(-t * 80)


def guiro(s):
    t = t_(s)
    return paso(ruido(s), "band", [2800, 9000]) * (np.sin(2 * np.pi * 62 * t) > 0.1) * np.sin(np.pi * t / s) ** 0.7


for c, (r, ac) in enumerate([(45, (57, 60, 64)), (45, (57, 60, 64)), (40, (56, 59, 64)), (45, (57, 60, 64))]):
    z = c * 4 * n4
    for q in (0, 2):
        pon(bajo(nota(r), n4 * 0.95), z + q * n4, 0.55)
        pon(bajo(nota(r + 7), n4 * 0.5), z + (q + 1) * n4, 0.45)
        pon(bajo(nota(r + 12), n4 * 0.45), z + (q + 1.5) * n4, 0.4)
    for q in range(4):
        pon(guiro(n4 * 0.44), z + q * n4, 0.2)
        pon(guiro(n4 * 0.15), z + (q + 0.5) * n4, 0.16)
        pon(guiro(n4 * 0.15), z + (q + 0.75) * n4, 0.16)
        pon(conga(205, 18), z + (q + 0.5) * n4, 0.28)
        pon(conga(165), z + (q + 0.75) * n4, 0.34)
        pon(golpe([810, 1240, 2030], 26, 0.2, 0.1), z + q * n4, 0.1)
        for m in ac:
            pon(acordeon(nota(m), n4 * 0.2), z + (q + 0.5) * n4, 0.03)
MEL = [(0, 76, .5), (.5, 76, .5), (1, 74, .5), (1.5, 72, .5), (2, 74, .5), (2.5, 76, 1), (4, 72, .5), (4.5, 72, .5), (5, 71, .5), (5.5, 69, .5), (6, 71, .5), (6.5, 72, 1), (8, 71, .5), (8.5, 71, .5), (9, 72, .5), (9.5, 74, .5), (10, 76, .5), (10.5, 74, .5), (11, 71, .75), (12, 72, .5), (12.5, 71, .5), (13, 69, 1), (14.5, 64, .5), (15, 69, .5), (15.5, 71, .4)]
for en, m, s in MEL:
    pon(acordeon(nota(m), s * n4 * 0.94), en * n4, 0.075)
    pon(acordeon(nota(m - 12), s * n4 * 0.94), en * n4, 0.03)
y = cuarto(y, 0.45, 0.1)
K = int(largo * R)
y[:len(y) - K] += y[K:]
y = y[:K]
e = int(0.15 * R)
CICLOS["cumbia"] = [round(K / R, 4), 0.15]
guarda("cumbia", np.r_[y[-e:], y, y[:e]], rms=0.15, kb=80)
print("cumbia dura", largo)

(SAL / "ciclos.json").write_text(json.dumps(CICLOS))
