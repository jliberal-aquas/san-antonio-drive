# Zona sur: La Gonzalera, La Morita y Las Polonias

Leído el 2026-12-24. Marco: origen 10.3746, -66.9603; x = metros al este, z = metros al sur.
Los datos entraron a `data/site-geometry.json` y `data/roofs.json`. Las vías se abren en `src/site/roads.ts`.

## Fuentes

| Fuente | URL | Fecha |
|---|---|---|
| OpenStreetMap, parte sur (ODbL) | https://api.openstreetmap.org/api/0.6/map.json?bbox=-66.9750,10.3540,-66.9540,10.3690 | 2026-12-24 |
| OpenStreetMap, parte norte (ODbL) | https://api.openstreetmap.org/api/0.6/map.json?bbox=-66.9850,10.3680,-66.9400,10.3950 | 2026-12-24 (consulta del archivo local) |
| Alturas Copernicus GLO-30, superficie, EGM2008 | https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N10_00_W067_00_DEM/Copernicus_DSM_COG_10_N10_00_W067_00_DEM.tif | 2026-12-24 (archivo local) |
| Contornos de edificios de Microsoft (ODbL) | https://github.com/microsoft/GlobalMLBuildingFootprints | 2026-12-24 (archivo local) |
| Vista satelital de Google Maps | https://www.google.com/maps/@10.368939,-66.962083,19z/data=!3m1!1e3 (y las vistas vecinas) | 2026-12-24 |

La vista satelital se miró y se anotó. Ninguna imagen se copió al repositorio.

## Nivel de cada dato

| Dato | Nivel | Fuente |
|---|---|---|
| Trazado de calles, contornos del mapa, áreas y portones | medido | OpenStreetMap |
| Ancho de las calzadas | estimado: 7,4 m la carretera y 5,4 m cada vía bajo el elevado | Vista satelital, a ojo |
| Alturas del terreno | estimado: superficie de 30 m, con techos y árboles | Copernicus |
| Lugar y tamaño de techos de Microsoft | medido, con unos 3 m de error | Microsoft, revisado en la vista satelital |
| Techos añadidos a ojo | medido a ojo, con unos 4 m de error | Vista satelital |
| Color, uso y forma del techo | estimado | Vista satelital |
| Pisos de los techos | estimado por sombras y paredes visibles; es la parte menos fiable | Vista satelital |
| Pisos de las torres en el mapa | medido (etiqueta `building:levels`) | OpenStreetMap |
| Color de las paredes de las casas | desconocido | Ninguna |

## Cómo se leyó

La zona se partió en cuadros de 330 por 225 metros (15 cuadros). Cada contorno de Microsoft se dibujó sobre la foto y se miró.
Los techos que faltaban se trazaron a ojo. Después se volvieron a dibujar sobre la foto para comprobarlos.
Se revisaron 280 contornos y se descartaron 8 por no ser un techo claro.
No se dibujan otra vez los techos de un edificio que el mapa ya trae (torres de La Morita, colegio, centros comerciales).

## Sitios de referencia

| Sitio | Posición (x, z) | Aspecto | Nivel y fuente |
|---|---|---|---|
| Parroquia La Sagrada Familia (mapa: «Iglesia Los Castores», 800803731) | -172, 217 | Techo de tejas anaranjado con faldones, al oeste de la carretera. Cuerpo de ladrillo en estructura de concreto, unos 2 niveles sobre planta abierta, cerca blanca | Posición medida (mapa). Techo visto (satélite). Fachada vista por la investigación de ruta en foto de Google de julio 2024 |
| C.C. La Gonzalera (276533040) | -141, 266 | Barra larga y baja al este de la carretera, techo claro, 2 pisos, pared de baldosas claras, marcos de ventana azules, puestos de carro al frente | Posición y pisos medidos (mapa). Aspecto visto (satélite y foto de Google de junio 2022) |
| C.C. La Morita (área 526893436) | -59, 615 | Concreto gris, 2 pisos de locales y galería con baranda blanca, terraza de techo anaranjado, dos cuerpos altos (uno de techo oscuro y otro gris) | Posición medida. Aspecto visto. Pisos de los cuerpos altos (12) estimados por la sombra |
| Torres de La Morita (526893416 a 526893435) | x -80 a 231, z 531 a 708 | Torres de concreto, paredes beige o rosado pálido, techos planos cuadrados grises, blancos o verde grisáceo, estacionamiento alrededor | Lugar y pisos (12, 14 y 16) medidos (mapa). Techos vistos. Color de paredes estimado |
| Colegio Mater Dei (526897376, 526897377) | 299 a 334, 588 a 625 | Techos rojos de lámina, ala de 3 pisos con franja gris, galería larga y canchas azules y verdes en el patio | Contorno medido. Techos vistos. Paredes de ladrillo y crema, vistas en foto de Google de octubre 2016 |
| C.C. Las Polonias (526897387) | -483, 1196 | 2 pisos, concreto gris, techo plano gris claro con equipos, balcón alto con baranda blanca | Contorno y pisos medidos. Techo visto. Fachada vista en foto de Google de febrero 2017 |

Los rótulos y nombres de comercios no se reproducen.

## Dónde cerrar cada calle lateral

El punto de cierre está unos 10 m dentro de la calle lateral. Nivel: medido (mapa).
Los primeros cruces del tramo A (hasta el metro 47) son la avenida que el juego ya tiene: no se cierran sin revisar.

| Tramo y metro | Cierre (x, z) | Nombre |
|---|---|---|
| A 110 | -83, 113 | Entrada de servicio sin nombre |
| A 235 | -131, 229 | Estacionamiento de La Gonzalera (sin nombre en el mapa) |
| A 273 | -165, 257 | Calle Los Castores |
| A 310 | -163, 298 | Entrada de servicio sin nombre |
| B 12 | -239, 490 | Calle sin nombre (526893414) |
| B 202 | -209, 655 | Calle peatonal o compartida sin nombre (105690007) |
| B 420 | -275, 855 | Calle sin nombre (526897383) |
| B 456 | -311, 868 | Entrada de servicio (1237163907) |
| B 568 | -345, 985 | Calle sin nombre (1007657402) |
| B 651 | -402, 1044 | Entrada de servicio (1236781516) |
| B 669 | -416, 1057 | Calle La Culebrera |
| B 738 | -456, 1107 | Entrada de servicio (1236781517) |
| B 791 | -474, 1153 | Entrada de servicio (1236781515) |
| B 817 | -486, 1177 | Entrada de servicio (1236781514) |
| B 849 | -501, 1207 | Entrada de servicio (1236781513) |
| B 876 | -529, 1224 | Primer Acceso Urbanización Las Polonias |
| Fin de B | -522, 1241 | Carretera San Antonio - San Diego |
| C 188 | -107, 554 | Calle sin nombre (526893415) |
| C 266 | -25, 590 | Ruta 4 (entrada oeste) |
| C 308 | -1, 604 | Calle sin nombre (105231473) |
| C 322 | 25, 591 | Calle compartida sin nombre (526893424) |
| C 322 | 23, 611 | Entrada de servicio (1236166465) |
| C 399 | 100, 604 | Calle sin nombre (1200745826) |
| C 516 | 215, 579 | Entrada de servicio (526893422) |
| C 579 | 276, 565 | Ruta 4 (entrada este) |
| Fin de C | 429, 586 | Ruta 3 |
| Fin de C | 415, 596 | Ruta 1 |

## Pendientes

Nivel: estimado. El modelo de alturas tiene cuadros de 30 m e incluye techos y árboles. El juego lo suaviza a lo largo de unos 150 m de vía.

| Tramo | Largo | Mayor pendiente en el juego, en 20 m |
|---|---|---|
| Avenida a La Morita | 1244 m | 6 % |
| Desvío a Las Polonias | 830 m | 12 % |

Donde el modelo parece mostrar techos o árboles en vez del suelo (hipótesis):

- Tramo A, metros 380 a 500: salto de 1377 a 1389 m y vuelta a 1384 m. Hay árboles pegados a la vía. También metros 130 a 150.
- Tramo B, metros 100 a 450: sube de 1385 a 1421 m y baja a 1409 m. La vía pasa entre bosque. Una recta del metro 100 al 450 daría 7 % en vez de 20 %. No está aplicada: el juego sigue el modelo suavizado.
- Tramo B, metros 440 a 450 y 730 a 740: diferencias de 2 a 3 m.
- Tramo C, metros 730 a 740: final junto al colegio, diferencia de hasta 4,6 m.

## Límites

- El mapa trae pocos edificios aquí. Las casas salen de los techos.
- Solo se revisaron techos a unos 150 m de la ruta (hasta 170 m los añadidos a ojo). Más allá hay casas que no están.
- Los techos que caen fuera del terreno (z mayor que 1320) se dejaron fuera: 27.
- Los techos del sur empiezan en z 292. Más al norte valen los de `data/roofs.json`, que tratan la iglesia como comercio.
- Los edificios del mapa no llevan color de techo en el juego. El rojo del colegio y el anaranjado de la iglesia hay que ponerlos a mano.
- Los contornos añadidos a ojo son rectángulos aproximados. En racimos densos de Las Polonias un techo puede juntar dos casas o faltar otra.
- La foto puede ser anterior a hoy. Bajo los árboles puede haber techos que no se ven.
- Las calles se guardan enteras. 9 calles nuevas salen del terreno, igual que ya pasa con 22 calles actuales.
- Un muro o portón privado que no esté en el mapa no aparece en los cierres.
