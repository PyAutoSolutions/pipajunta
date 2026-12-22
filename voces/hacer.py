"""Graba las voces de PipaJunta con Supertonic 3 (código abierto) y revisa cada una con un reconocedor de voz.

Uso: python voces/hacer.py carpeta_de_modelos salida [parte total]
Modelos: github.com/k2-fsa/sherpa-onnx → sherpa-onnx-supertonic-3-tts-int8 y sherpa-onnx-whisper-small.
"""
import hashlib, json, math, re, subprocess, sys, unicodedata
from pathlib import Path

import numpy as np
import sherpa_onnx as so
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

M, SAL = Path(sys.argv[1]), Path(sys.argv[2])
PARTE, TOTAL = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 1)
# voz base, tono (más de 1 es más aguda y pequeña) y velocidad
VOCES = {"ana1": (0, 1.02, 1.06), "ana2": (4, 1.05, 1.08), "luis1": (5, 1.0, 1.06), "luis2": (7, 1.0, 1.0), "don1": (9, 1.0, 0.93), "don2": (6, 0.95, 0.93), "dona1": (2, 0.95, 0.95), "dona2": (4, 0.9, 0.93),
         "nino1": (3, 1.2, 1.05), "nino2": (1, 1.3, 1.05), "nina1": (3, 1.33, 1.05), "nina2": (0, 1.42, 1.05), "tu": (8, 1.0, 1.04), "narra": (1, 1.0, 0.98)}
DICE = {"30.": "treinta.", "3D": "tres dé", "PipaJunta": "Pipa Junta", "CoDi": "Codi"}


def para_decir(t):
    for a, b in DICE.items():
        t = t.replace(a, b)
    t = re.sub(r"z", "s", re.sub(r"Z", "S", t))
    t = re.sub(r"(?<!c)c(?=[eiéí])", "s", re.sub(r"C(?=[eiéí])", "S", t))  # seseo, como se habla en México
    return t.replace("«", "").replace("»", "") if not t.endswith(",") else t[:-1] + "."


S = M / "sherpa-onnx-supertonic-3-tts-int8-2026-05-11"
W = M / "sherpa-onnx-whisper-small"
habla = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=1, supertonic=so.OfflineTtsSupertonicModelConfig(
    duration_predictor=str(S / "duration_predictor.int8.onnx"), text_encoder=str(S / "text_encoder.int8.onnx"), vector_estimator=str(S / "vector_estimator.int8.onnx"),
    vocoder=str(S / "vocoder.int8.onnx"), tts_json=str(S / "tts.json"), unicode_indexer=str(S / "unicode_indexer.bin"), voice_style=str(S / "voice.bin")))))
oido = so.OfflineRecognizer.from_whisper(encoder=str(W / "small-encoder.int8.onnx"), decoder=str(W / "small-decoder.int8.onnx"), tokens=str(W / "small-tokens.txt"), language="es", num_threads=1)


def di(texto, sid, vel):
    g = so.GenerationConfig()
    g.sid, g.speed, g.num_steps = sid, vel, 10
    g.extra["lang"] = "es"
    a = habla.generate(texto, g)
    return np.array(a.samples, np.float32), a.sample_rate


def oye(x, sr):
    if not len(x) or not np.isfinite(x).all():
        return ""
    g = math.gcd(sr, 16000)
    y = np.r_[np.zeros(3200), resample_poly(x, 16000 // g, sr // g), np.zeros(8000)].astype(np.float32)
    s = oido.create_stream()
    s.accept_waveform(16000, y)
    oido.decode_stream(s)
    return s.result.text


NUM = {"10": "diez", "20": "veinte", "30": "treinta", "40": "cuarenta", "50": "cincuenta", "60": "sesenta", "80": "ochenta", "100": "cien", "150": "ciento cincuenta", "200": "doscientos", "300": "trescientos", "500": "quinientos", "800": "ochocientos",
       "1": "uno", "2": "dos", "3": "tres", "4": "cuatro", "5": "cinco", "6": "seis", "7": "siete", "8": "ocho", "9": "nueve", "11": "once", "12": "doce", "15": "quince", "24": "veinticuatro", "45": "cuarenta y cinco", "720": "setecientos veinte", "6000": "seis mil", "1000": "mil", "1100": "mil cien", "7": "siete"}


def plano(s):
    s = re.sub(r"(\d),(\d{3})", r"\1\2", s)
    s = re.sub(r"\d+", lambda m: NUM.get(m[0], m[0]), s.lower())
    s = "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))
    return re.sub(r"[^a-z]", "", s).replace("z", "s").replace("ce", "se").replace("ci", "si").replace("h", "").replace("v", "b").replace("ll", "y")


def lejos(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1] / max(len(a), 1)


def limpia(x, sr, tono):
    if tono != 1:  # cambia el tamaño de la voz sin vocoder: se oye como otra persona, no como máquina
        n = round(tono * 100)
        x = resample_poly(x, 100, n)
    x = sosfilt(butter(2, 70, "high", fs=sr, output="sos"), x)
    m = int(sr * 0.01)
    e = np.sqrt(np.convolve(x**2, np.ones(m) / m, "same"))
    x = np.nan_to_num(x)
    k = np.nonzero(e > e.max() * 0.02)[0]
    if not len(k):
        return x
    x = x[max(k[0] - int(sr * 0.03), 0):k[-1] + int(sr * 0.09)]
    f = int(sr * 0.012)
    x[:f] *= np.linspace(0, 1, f)
    x[-3 * f:] *= np.linspace(1, 0, 3 * f)
    v = np.sqrt((x[e[:len(x)] > e.max() * 0.1] ** 2).mean()) if len(x) else 1
    x = x * 0.13 / max(v, 1e-5)
    return np.tanh(x * 1.05) / 1.05


if __name__ == "__main__":
    lista = json.loads(subprocess.check_output(["node", str(Path(__file__).with_name("textos.mjs"))]))
    (SAL / "wav").mkdir(parents=True, exist_ok=True)
    tarea = [(v, t) for v, gs in lista.items() for l in gs.values() for t in l]
    for n, (v, t) in enumerate(tarea):
        if n % TOTAL != PARTE:
            continue
        sid, tono, vel = VOCES[v]
        f = SAL / "wav" / f"{v}-{hashlib.md5(t.encode()).hexdigest()[:10]}"
        if f.with_suffix(".json").exists():
            continue
        mejor = None
        prisa = 1.08 if "!" in t else 1.0
        for _ in range(3 if len(t) > 20 else 7):
            x, sr = di(para_decir(t), sid, vel * prisa / tono)
            y = limpia(x, sr, tono)
            oyo = oye(y, sr)
            e = lejos(plano(para_decir(t)), plano(oyo))
            if mejor is None or e < mejor[0]:
                mejor = (e, y, oyo)
            if e <= 0.06:
                break
        sf.write(f.with_suffix(".wav"), mejor[1], sr)
        f.with_suffix(".json").write_text(json.dumps({"voz": v, "texto": t, "error": round(mejor[0], 3), "oyo": mejor[2], "seg": round(len(mejor[1]) / sr, 2)}, ensure_ascii=False))
        print(n, v, round(mejor[0], 2), t[:50], "→", mejor[2][:50], flush=True)
