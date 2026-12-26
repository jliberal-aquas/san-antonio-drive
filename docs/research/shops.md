# Comercios

Fuente: búsquedas en Google Maps, leídas el 2026-12-25. Se buscaron 46 rubros con el nombre del pueblo, hasta que casi todo lo que salía estaba repetido.
De cada ficha se tomó nombre, rubro, dirección y punto del mapa. No se copió ninguna foto ni logotipo.

## Qué entra al juego

Entran 250 comercios, en 106 edificios. Están en `data/shops.json`.

| Dato | Nivel |
|---|---|
| Que el comercio existe | Medido: tiene ficha abierta en Google Maps en esa fecha. Nadie fue al sitio. |
| En qué edificio está | Medido por el punto del mapa sobre el contorno del techo; si la dirección nombra otro centro comercial, manda la dirección. |
| En qué local del edificio | Estimado: el más cercano al punto entre los que se ven completos desde la calle. |
| Rubro del letrero | Medido por la categoría de Google; si es genérica, por el nombre. |
| Aspecto de la vitrina | Estimado: es un dibujo del rubro, no una foto del local. |

## Qué pasa donde no se sabe

- En un centro comercial conocido, un local sin comercio encontrado tiene la santamaría abajo y no lleva letrero.
- En cualquier otro edificio, la planta baja es pared lisa.

## Qué quedó fuera

- 75: no es un local.
- 50: sin lugar exacto en Google.
- 35: su punto no cae en un edificio.
- 20: su punto no cae en un edificio comercial.
- 16: en un piso alto o sótano, según su dirección.
- 6: cerrado, según Google.
- 6: Google no dice qué vende.
- 4: dirección y punto no coinciden.

Un punto «sin lugar exacto» es el centro genérico del pueblo, que Google pone cuando el dueño no fijó el sitio.

## Lista

Los nombres de los comercios no se publican. `data/shops.json` trae el rubro, el punto y el edificio de cada uno.
