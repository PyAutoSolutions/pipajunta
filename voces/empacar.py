"""Junta las grabaciones en pocos archivos MP3 con un índice: cada frase es un MP3 completo pegado al anterior,
así la app baja un archivo por voz y abre solo el pedazo que necesita.

Uso: python voces/empacar.py carpeta_de_grabaciones carpeta_de_sonidos web
"""
import hashlib, json, subprocess, sys, tempfile
from pathlib import Path

GRAB, SON, WEB = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])


def mp3(wav, kb, hz):
    with tempfile.NamedTemporaryFile(suffix=".mp3") as f:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-ar", str(hz), "-b:a", f"{kb}k", "-map_metadata", "-1", "-id3v2_version", "0", f.name], check=True)
        return Path(f.name).read_bytes()


def voces():
    lista = json.loads(subprocess.check_output(["node", str(Path(__file__).with_name("textos.mjs"))]))
    (WEB / "voces").mkdir(exist_ok=True)
    indice, faltan = {}, 0
    for voz, grupos in lista.items():
        indice[voz] = {}
        for g, textos in grupos.items():
            datos, quedan, largos = bytearray(), [], []
            for t in textos:
                w = GRAB / f"{voz}-{hashlib.md5(t.encode()).hexdigest()[:10]}.wav"
                if not w.exists():
                    faltan += 1
                    continue
                b = mp3(w, 48 if voz == "narra" else 40, 24000)
                datos += b; quedan.append(t); largos.append(len(b))
            if quedan:
                (WEB / "voces" / f"{voz}-{g}.mp3").write_bytes(bytes(datos))
                indice[voz][g] = {"textos": quedan, "largos": largos}
    (WEB / "voces" / "indice.json").write_text(json.dumps(indice, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print("voces listas; faltan", faltan)


def sonidos():
    ciclos = json.loads((SON / "ciclos.json").read_text())
    BOTON = {"toque", "aviso", "error", "exito", "moneda"}
    paquetes, indice = {"boton": bytearray(), "calle": bytearray()}, {}
    for f in sorted(SON.glob("*.mp3")):
        if f.stem in paquetes:
            continue
        p = "boton" if f.stem in BOTON else "calle"
        b = f.read_bytes()
        indice[f.stem] = [p, len(paquetes[p]), len(b), *ciclos.get(f.stem, [])]
        paquetes[p] += b
    for p, b in paquetes.items():
        (SON / f"{p}.mp3").write_bytes(bytes(b))
    for f in SON.glob("*.mp3"):
        if f.stem not in paquetes:
            f.unlink()
    (SON / "ciclos.json").unlink()
    (SON / "indice.json").write_text(json.dumps(indice, separators=(",", ":")))
    print("sonidos:", {k: len(v) for k, v in paquetes.items()})


if __name__ == "__main__":
    if "--solo-voces" not in sys.argv:
        sonidos()
    voces()
