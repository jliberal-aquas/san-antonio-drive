# San Antonio Drive

Juego de navegador para manejar por la avenida Perimetral de San Antonio de los Altos, estado Miranda, Venezuela.

El primer tramo va de la Redoma de San Antonio a la Redoma de Rosalito, con el elevado y la subida a las torres OPS. También se entra a Los Castores. Por la calle Venezuela se sube al colegio de Las Marianitas, y por detrás de El Picacho se llega a la entrada cerrada de la Panamericana. Desde Rosalito se cruza el pueblo por la calle Bolívar, se da la vuelta a la plaza y se sube por El Faro hasta el mismo colegio. Debajo del elevado se dobla hacia el sur: por La Gonzalera se sube a La Morita y a Las Polonias.

## Jugar

Necesitas [Node.js](https://nodejs.org/) 24 y un navegador con WebGL 2.

```powershell
npm install
npm run dev
```

Abre <http://127.0.0.1:5317/> y pulsa «Manejar». Si ese puerto está ocupado, usa la dirección que aparece en la terminal.

| Tecla | Acción |
|---|---|
| Flechas o `W` `A` `S` `D` | Acelerar, frenar, retroceder y girar |
| Espacio | Freno de mano |
| `Q` y `E` | Bajar y subir cambios |
| `T` | Caja automática o manual |
| `N` | Día, atardecer y noche |
| `C` | Cambiar de cámara: exterior, cabina o capó |
| `H` | Corneta |
| `M` | Silenciar o activar el sonido |
| `R` | Volver al inicio |
| `Esc` | Pausa |

También sirve un mando: gatillos para acelerar y frenar, y la palanca izquierda para girar.

Si tu computadora va lenta, agrega `?quality=low` a la dirección. Para empezar en otro sitio usa `?start=` con `rosalito`, `overpass`, `ops`, `ops-top`, `castores`, `picacho`, `marianitas`, `panamericana`, `pueblo`, `suiza`, `faro`, `gonzalera`, `morita` o `polonias`. Para empezar a otra hora usa `?hora=atardecer` o `?hora=noche`.

## Qué hace

- [Manejo](docs/driving.md)
- [Sitio recreado](docs/site.md)
- [Vida en la calle](docs/street-life.md)
- [Imagen y sonido](docs/look-and-sound.md)

## Verificar el repositorio

- Git Bash: `tools/verify`
- PowerShell: `python tools/verify`

## Qué sabemos del sitio

- [Glosario](docs/glossary.md)
- [Trazado, elevado y alturas](docs/research/road-and-elevation.md)
- [Edificios e hitos](docs/research/buildings-and-landmarks.md)
- [Referencia visual](docs/research/visual-reference.md)
- [Fachadas del lado este](docs/research/facades-east.md)
- [Fachadas del lado oeste](docs/research/facades-west.md)
- [Fachadas, segunda ronda de fotos](docs/research/facades-round-2.md)
- [Edificios detrás de El Picacho](docs/research/picacho.md)
- [Techos vistos desde el satélite](docs/research/satellite.md)
- [El pueblo: plaza, iglesia y calles](docs/research/town.md)
- [La zona sur: La Gonzalera, La Morita y Las Polonias](docs/research/south.md)
- [Comercios comprobados en el mapa](docs/research/shops.md)

Datos del trazado: © colaboradores de OpenStreetMap, licencia ODbL.

Superficies y hojas: escaneos de [Poly Haven](https://polyhaven.com/) y [ambientCG](https://ambientcg.com/), licencia [CC0](https://creativecommons.org/publicdomain/zero/1.0/). La lista está en [superficies escaneadas](docs/research/scans.md).

Tu carro: [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), de Eric Chadwick (Darmstadt Graphics Group), licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es). Está modificado: sin logotipos ni colores alternos, y con alerón, difusor y escapes agregados.
