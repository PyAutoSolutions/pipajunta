"""Casas y pipas inventadas. Ningún punto es un domicilio real."""

SALIDA = (19.3600, -99.2900)
ZONA = {"sur": 19.3400, "norte": 19.3900, "oeste": -99.3250, "este": -99.2550}

MANANA, TARDE, TODO = (8 * 60, 12 * 60), (12 * 60, 18 * 60), (8 * 60, 18 * 60)
HORARIOS = {"manana": MANANA, "tarde": TARDE, "todo": TODO}

# Lo que el vecino puede avisarle al pipero. Son opciones fijas, sin texto libre.
INDICACIONES = {
    "cisterna": "Descarga en cisterna",
    "azotea": "Tinaco en la azotea",
    "manguera": "Lleva manguera larga",
    "porton": "Toca el portón, no hay timbre",
}

# nombre, capacidad, precio en centavos, entra a calle angosta, hora de salida
PIPAS = [
    ("Pipa A", 10_000, 180_000, False, 8 * 60),
    ("Pipa B", 5_000, 95_000, True, 9 * 60),
]
# Sale solo cuando la lista de espera junta al menos 80% de su capacidad.
PIPA_DE_ESPERA = ("Pipa C", 5_000, 95_000, True, 13 * 60)

# casa, litros, lat, lng, horario, calle angosta, indicaciones
CASAS = [
    (1, 2000, 19.3690, -99.2786, TODO, False, "cisterna"),
    (2, 2000, 19.3736, -99.2747, TODO, False, "azotea"),
    (3, 1500, 19.3717, -99.2690, TODO, False, "azotea,manguera"),
    (4, 3000, 19.3781, -99.2671, TODO, False, "cisterna"),
    (5, 1500, 19.3808, -99.2757, TODO, False, "azotea,porton"),
    (6, 1500, 19.3672, -99.3014, TODO, False, "azotea"),
    (7, 1000, 19.3717, -99.3072, TODO, True, "azotea,manguera"),
    (8, 2500, 19.3555, -99.3043, TODO, False, "cisterna"),
]
# Pidieron después, cuando las dos pipas ya iban llenas.
CASAS_EN_ESPERA = [
    (9, 2000, 19.3817, -99.2719, TODO, False, "cisterna"),
    (10, 1000, 19.3618, -99.3129, TODO, True, "azotea,manguera"),
]
