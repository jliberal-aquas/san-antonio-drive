# Sitio recreado

## Resumen

Recrea la zona con su trazado, su relieve, más de 1800 edificios y diecinueve hitos, incluidas las siete torres OPS de 20 pisos.
Sirve para que un vecino reconozca la avenida.
No es un levantamiento topográfico: cada dato declara abajo si es medido o estimado.

## Ejemplo de punta a punta

Entrada: `npx playwright test tests/e2e/landmarks.spec.ts`. La prueba busca cada hito en su coordenada y revisa su altura.

Salida:

```text
Running 2 tests using 2 workers
  2 passed (10.3s)
```

| Dato | Nivel | Fuente |
|---|---|---|
| Trazado y contorno de los edificios | medido | OpenStreetMap |
| Contorno y base de las siete torres de OPS | medido a ojo, con unos 4 m de error | [Vista satelital](research/satellite.md) |
| Edificios que el mapa no trae: lugar y tamaño | medido, con unos 3 m de error | [Contornos de Microsoft y vista satelital](research/satellite.md) |
| Edificios que el mapa no trae: color del techo, uso y pisos | estimado a ojo | [Vista satelital](research/satellite.md) |
| Edificios sobre una vía del mapa | corridos y achicados para despejarla | `src/site/buildings.ts` |
| Relieve | medido con cuadros de 30 m y luego suavizado | Copernicus GLO-30 |
| Pisos de los edificios | medido o contado en fotos | OpenStreetMap y [fachadas](research/facades-east.md) |
| Altura del elevado (6 m) y de los edificios | estimado | Pisos contados por altura típica |
| Colores y ritmo de ventanas | estimado | Fotos y videos de 2007 a 2026, a ojo: [segunda ronda](research/facades-round-2.md) |
| Torres, centro comercial y cerro de OPS | contorno medido; formas y colores estimados | Cinco fotos del 2026-12-22, a ojo: `ops-towers.ts`, `ops-mall.ts` y `ops-grounds.ts` en `src/render/city/` |
| Torres eléctricas del cerro de OPS | estimado | Vistas en la foto aérea; el mapa no las trae |
| Calles, portal «Los Arcos» y casas de Los Castores | medido; cinco casas pegadas a la calle se corren entre 0,9 m y 2,9 m | OpenStreetMap y `src/site/buildings.ts` |
| Pisos, techos, ventanas y muros de esas casas; arco del portal | estimado | Pocas fotos públicas: [fachadas](research/facades-west.md) |
| Calle Venezuela, avenida Venezuela, Panamericana y las calles que las cruzan | medido | OpenStreetMap |
| Nombre «Subida a Las Marianitas», giro de bajada y retorno circular en el colegio | estimado | El mapa no trae nombre ni ancho; hacía falta para dar la vuelta |
| Retorno circular al final de La Fraternidad | estimado | El mapa la muestra sin salida; hacía falta para volver |
| Comercios: que existen, su edificio y su rubro | medido en el mapa el 2026-12-25; el local dentro del edificio es estimado | [Comercios](research/shops.md) |
| Plaza Bolívar e iglesia San Antonio de Padua | lugar medido; formas y colores vistos en fotos; alturas estimadas | [El pueblo](research/town.md) |
| Nombre «Carretera El Faro» y calles del pueblo | medido; el nombre sale de Google Maps | [El pueblo](research/town.md) |
| Vías, edificios y techos de La Gonzalera, La Morita y Las Polonias | lugar medido; ancho de las vías, pisos de las casas y colores estimados | [La zona sur](research/south.md) |
| Muro de ladrillo y árboles entre la avenida y Los Castores | lugar visto; altura estimada | [Vista satelital](research/satellite.md) |
| Montañas alrededor del mapa | medido, un punto cada 120 m | Copernicus GLO-30: `data/far-relief.json`. No llevan calles ni casas |
| Edificios sin foto | estimado | Contorno real y fachada genérica |

## Cómo encaja

```mermaid
flowchart LR
  O[OpenStreetMap y Copernicus] --> M[Mundo]
  F[Observaciones de fotos] --> E[Catálogo de fachadas]
  M --> C[Edificios, vía y relieve]
  E --> C
  C --> V[Vista en 3D]
```

El catálogo de fachadas está en `src/render/city/styles.ts`. Las texturas son [superficies escaneadas](research/scans.md) de uso libre, parecidas a las reales. No hay fotos de San Antonio ni logotipos dentro del juego.

## Cómo se prueba

| Qué promete | Prueba que lo obliga | Cómo lo compruebas tú |
|---|---|---|
| Doce hitos en su sitio y con altura creíble | `tests/e2e/landmarks.spec.ts` | Recorre la avenida |
| El centro comercial OPS y siete torres de 20 pisos | `tests/e2e/ops-complex.spec.ts` | Abre `?start=ops-top` |
| OPS como en las fotos: torres grises con costillas, carros en el techo, tres barras, retícula de vigas y cerro boscoso | `tests/e2e/ops-photos.spec.ts` | Abre `?start=ops` y mira hacia el centro comercial |
| Las casas de Los Castores están en su contorno y fuera de la calle | `tests/e2e/castores.spec.ts` | Abre `?start=castores` |
| Cada edificio del mapa tiene pisos y ventanas | `tests/e2e/buildings.spec.ts` | Compara con el mapa |
| Tres edificios y la escultura de Rosalito llevan los colores de sus fotos | `tests/e2e/facades.spec.ts` | Compara con las fuentes |
| Trébol Country, Trébol Hill y el colegio con sus torres, pisos y materiales, y las casas de la subida fuera de la calle | `tests/e2e/picacho-buildings.spec.ts` y `tests/e2e/fourth-review.spec.ts` | Abre `?start=marianitas` y baja |
| Ningún edificio está puesto a ojo: cada uno que el mapa no trae tiene su techo en el satélite | `tests/e2e/satellite-built.spec.ts` | Compara con la vista satelital |
| La Poma Rosa, Residencias San Antonio y los árboles frente a Los Castores | `tests/e2e/satellite-missing.spec.ts` | Recorre la avenida |
| La iglesia, la plaza y los edificios del pueblo | `tests/e2e/town-buildings.spec.ts` | Abre `?start=pueblo` |
| Una calle le quita a un techo grande solo lo que estorba, y un brocal separa la calle Bolívar de la vía de al lado | `tests/e2e/leftovers.spec.ts` | Abre `?start=pueblo` y maneja hacia la plaza |
| Ninguna entrada de garaje termina sobre una calle, y el asfalto llega a los brocales de la esquina del colegio | `tests/e2e/school-corner.spec.ts` | Abre `?start=marianitas` y mira los lados de la vuelta |
| Las casas de la subida por La Suiza | `tests/e2e/suiza-buildings.spec.ts` | Abre `?start=suiza` y sube |
| La Gonzalera, la iglesia, las torres de La Morita, el colegio y Las Polonias | `tests/e2e/south-buildings.spec.ts` | Abre `?start=gonzalera` y sube |
| Cada estacionamiento tiene un solo piso, las islas son de concreto parejo y cada local abre al nivel del suelo, sobre concreto y no sobre la grama | `tests/e2e/clean-ground.spec.ts` | Abre `?start=san-antonio` y pasa frente a Don Blas |
| Matas, postes, cables, murales y rejas | `tests/e2e/environment.spec.ts` | Maneja de día por la avenida |

## Qué no cubre

- Remates finos: en los cruces y las islas la acera es de concreto liso; las baldosas van en los tramos corridos.
- La semejanza de cada fachada con la real: solo tres colores se miden, el resto lo juzgas tú.
- Los cambios posteriores a los sismos de junio de 2026. No se hallaron fotos de esa fecha.
- Marcas registradas: los avisos muestran nombres o rubros en texto.
- La grúa y el hueco de la foto aérea de OPS: se tomaron como obra temporal.
- Los comercios que Google Maps no muestra, o que muestra sin lugar exacto: su local queda cerrado y sin letrero.
- Los edificios que tapan los árboles en la foto del satélite.
- Los pisos de las casas y torres que el mapa no trae: se estiman por la sombra.
- El orden, el nombre y el giro exacto de cada torre detrás de El Picacho.
- La fachada de cada casa de la subida: es genérica.
- La carretera después del primer acceso a Las Polonias, y las rutas 1 a 4 de La Morita.
- El ancho real de las vías de la zona sur: el mapa no lo trae.
- Interiores y lluvia.
