# Créditos de sonido y voz

## Voces

Todas las voces se generaron en esta computadora con **Supertonic 3** (Supertone, licencia OpenRAIL-M para el modelo y MIT para el código) a través de **sherpa-onnx** (Apache-2.0). Cada frase se revisó con el reconocedor **Whisper small** (OpenAI, MIT) y se volvió a grabar si no se entendía. No son voces de personas reales. Los guiones están en `web/tres/frases.js` y `web/narrador.js`; `voces/hacer.py` las vuelve a grabar y `voces/empacar.py` las junta.

## Sonidos grabados

Grabaciones de dominio público (CC0) de freesound.org, tomadas de la colección ESC-50 (Piczak, 2015). Se usaron solo las marcadas CC0 por su autor; se recortaron, se emparejaron para que suenen en ciclo y se igualó su volumen con `voces/sonidos.py`.

- fireworks: «Fireworks July 3, 2012» de daveincamas — http://www.freesound.org/people/daveincamas/sounds/160563/
- car_horn: «car sharp horn.wav» de cognito perceptu — http://www.freesound.org/people/cognito%20perceptu/sounds/17124/
- rain: «Rain_06.wav» de Q.K. — http://www.freesound.org/people/Q.K./sounds/56311/
- laughing: «laugh5_woman.wav» de sagetyrtle — http://www.freesound.org/people/sagetyrtle/sounds/72695/
- dog: «Buddy Bark.wav» de InDaHouse20 — http://www.freesound.org/people/InDaHouse20/sounds/114587/
- fireworks: «Fireworks - explode and fizz.wav» de soundmary — http://www.freesound.org/people/soundmary/sounds/117615/
- fireworks: «Fireworks - explode and fizz.wav» de soundmary — http://www.freesound.org/people/soundmary/sounds/117615/
- laughing: «Male Laughter.wav» de Eneasz — http://www.freesound.org/people/Eneasz/sounds/119459/
- clapping: «Small Crowd Clapping 2» de snakebarney — http://www.freesound.org/people/snakebarney/sounds/138114/
- engine: «Renault 19 underhood acceleration» de lovretta — http://www.freesound.org/people/lovretta/sounds/141240/
- thunderstorm: «20120202 Bangkok Thunderstorm» de kijjaz — http://www.freesound.org/people/kijjaz/sounds/144891/
- sneezing: «Female Sneeze» de domvoice — http://www.freesound.org/people/domvoice/sounds/150231/
- dog: «Dog Barking» de Jace — http://www.freesound.org/people/Jace/sounds/155312/
- water_drops: «Water drop» de Elfman-Rox — http://www.freesound.org/people/Elfman-Rox/sounds/156907/
- coughing: «Cough» de poorenglishjuggler — http://www.freesound.org/people/poorenglishjuggler/sounds/155650/
- thunderstorm: «Thunder.wav» de chrscrwfrd18 — http://www.freesound.org/people/chrscrwfrd18/sounds/156993/
- laughing: «Young girl laughing uncontrollably.mp3» de caculo — http://www.freesound.org/people/caculo/sounds/164243/
- water_drops: «120115_05 stones drop bath.WAV» de toiletrolltube — http://www.freesound.org/people/toiletrolltube/sounds/174797/
- car_horn: «120218_01 car horn (2).wav» de toiletrolltube — http://www.freesound.org/people/toiletrolltube/sounds/175855/
- sea_waves: «CFX-20130331-UK-DorsetSeaBeach02.wav» de Carlvus — http://www.freesound.org/people/Carlvus/sounds/182613/
- dog: «Dog barking outside» de magnus589 — http://www.freesound.org/people/magnus589/sounds/184575/
- engine: «engine_idle_loop.wav» de ReadeOnly — http://www.freesound.org/people/ReadeOnly/sounds/186935/
- engine: «engine3_idle_loop.wav» de ReadeOnly — http://www.freesound.org/people/ReadeOnly/sounds/186940/
- chirping_birds: «binaural-birds-06-05-2013.flac» de dwareing — http://www.freesound.org/people/dwareing/sounds/187769/
- crickets: «Evening_crickets.wav» de adneonlux — http://www.freesound.org/people/adneonlux/sounds/195707/
- hen: «chicken_chatter.aif» de jsbarrett — http://www.freesound.org/people/jsbarrett/sounds/200330/
- wind: «roaring wind.aiff» de klangfabrik — http://www.freesound.org/people/klangfabrik/sounds/117773/
- cat: «02 Cat Miauing» de aminut — http://www.freesound.org/people/aminut/sounds/177614/
- car_horn: «car horn 2 - 11.4.11.wav» de toiletrolltube — http://www.freesound.org/people/toiletrolltube/sounds/179866/
- rooster: «rooster_crows_inside.aif» de jsbarrett — http://www.freesound.org/people/jsbarrett/sounds/200334/
- pouring_water: «WATER_INTO_GLASS_CLOSE_01.wav» de justingregoire — http://www.freesound.org/people/justingregoire/sounds/205589/
- dog: «Chihuahua Barks» de Mewsel — http://www.freesound.org/people/Mewsel/sounds/208030/
- church_bells: «Church Clock Strikes 12.wav» de JarredGibb — http://www.freesound.org/people/JarredGibb/sounds/219044/
- can_opening: «Opening beer can 1.wav» de beansqueso31 — http://www.freesound.org/people/beansqueso31/sounds/236299/
- engine: «Diesel-drive2.wav» de fastson — http://www.freesound.org/people/fastson/sounds/243773/
- footsteps: «Walking on pavement.wav» de JohnsonBrandEditing — http://www.freesound.org/people/JohnsonBrandEditing/sounds/244310/
- cat: «Cat meow» de philsapphire — http://www.freesound.org/people/philsapphire/sounds/256452/

## Sonidos hechos a mano

El motor de aire de los frenos, la alarma de reversa, el claxon de la pipa, los golpes de conos, tambos y garrafones, el tope, el choque, la escoba, la puerta, el timbre, el aleteo, el rebuzno, los cascos, el balón, la moneda, los avisos y la cumbia de la fiesta se sintetizaron con código para este proyecto (`voces/sonidos.py`).
