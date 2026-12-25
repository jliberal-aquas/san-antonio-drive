# Techos vistos desde el satélite

Leídos el 2026-12-23. Los datos viven en `data/roofs.json`.

## De dónde salen

| Dato | Nivel | Fuente |
|---|---|---|
| Lugar y tamaño de cada techo | medido, con unos 3 m de error | [Contornos de edificios de Microsoft](https://github.com/microsoft/GlobalMLBuildingFootprints), revisados cuadro a cuadro sobre la vista satelital de Google Maps |
| Techos que Microsoft no trae o une mal | medido a ojo, con unos 4 m de error | Vista satelital de Google Maps |
| Color, uso y forma del techo | estimado a ojo | La misma vista |
| Pisos | estimado por la sombra y las paredes que se ven. En 300 techos no se distinguen | La misma vista |
| Color de las paredes de las casas | desconocido: el juego elige uno | Ninguna |

La vista satelital se miró y se anotó. Ninguna imagen se copió al repositorio.

## Cómo se leyó

La zona se partió en 116 cuadros de 205 por 118 metros. En cada cuadro se comparó cada contorno con la foto.
Los cuadros dieron 1475 techos dentro del terreno del juego. De ellos, 33 corrigen un edificio del mapa.
Un contorno sin techo real en la foto se descartó. Pasó con sombras, terrazas, canchas y claros entre árboles.

## Lo que corrigió

- Las siete torres de OPS son siete también en la foto. El juego ya tenía siete, pero con la forma equivocada. Cada una son cuerpos unidos por el centro.
- Entre la avenida y Los Castores no hay acera ancha ni grama. La vía de entrada toca la avenida.
- Los edificios puestos antes a ojo se quitaron. Los reemplazan los techos de esta lista.

## Límites

- La foto se inclina hacia un lado en las zonas altas. Junto al colegio los techos salen unos 7 m corridos contra las calles. Se corrigió por cuadro.
- Las torres se ven inclinadas. Su contorno se llevó hasta la base, a ojo.
- Algunos techos caen sobre una calle del mapa. Ahí se conserva la calle: el edificio se corre hasta 4 m y se le recorta solo la parte que estorba. Si queda menos del 30 %, si su centro termina a más de 8 m del real (algo más en los grandes) o si el edificio cae sobre otro, no se dibuja.
- Bajo los árboles puede haber techos que no se ven.
- El nombre de Residencias Mont Blanc sale de la marca de Google Maps, que cae a unos 3 m de ese techo. Los pisos de sus torres y de Residencias San Antonio se estimaron por la sombra.
