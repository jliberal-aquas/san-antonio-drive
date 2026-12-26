# Imagen y sonido

## Resumen

Dibuja la avenida con materiales, luz y reflejos detallados, y hace sonar el carro y la calle.
Sirve para que el tramo se sienta como un juego de consola en una computadora con tarjeta de video.
La tecla `N` cambia entre día, atardecer y noche.
No cubre lluvia, daños ni música.

## Ejemplo de punta a punta

Entrada: `npx playwright test tests/e2e/console-quality.spec.ts`. La prueba recorre el tramo completo por el elevado.

Salida:

```text
Running 1 test using 1 worker
  1 passed
```

El carro llega a la Redoma de Rosalito con una velocidad puesta, y al llegar suenan el motor y el ambiente.

## Cómo encaja

```mermaid
flowchart LR
  R[Superficies escaneadas] -->|se preparan al abrir| T[Texturas]
  C[Planos de cada carro] --> K[Carrocerías]
  N[Cielo con nubes] -->|se calcula una vez| L[Luz y reflejos]
  T --> E[Escena]
  K --> E
  L --> E
  E --> P[Oscurecer rincones, neblina, brillo y color] --> V[Pantalla]
  S[Simulación] --> A[Mezcla de sonido] --> B[Cornetas]
```

De noche alumbran los postes, los faros, las ventanas y los letreros. La luz de los postes se suma una sola vez en un mapa visto desde arriba; por eso cientos de postes cuestan lo mismo que uno. Los faros se calculan en cada cuadro: los tuyos y los de los carros más cercanos. El haz es ancho: alumbra el asfalto desde el parachoques y hacia los dos lados.

Los postes dobles de la avenida salen de fotos. Los faroles colgados de los postes de electricidad son un estimado: no hay fotos nocturnas de cada calle.

Con la velocidad, la vista se abre y la calle se desenfoca. Tu carro queda nítido.

El asfalto, el concreto, el friso, el ladrillo, las tejas, la lámina, la piedra, la corteza, la grama, la acera y las hojas son [superficies reales escaneadas](research/scans.md). Ninguna es de San Antonio: son parecidas. Las manchas grandes y la suciedad las agrega el juego, para que no se note la repetición. De lejos, la grama y las montañas dejan de usar esas manchas de la foto, que se repetían en filas, y usan otras que no se repiten.

Detrás de cada vitrina hay un local con fondo, pasillos y techo, que cambia de ángulo cuando pasas. No está construido: se calcula en cada punto del vidrio. Muestra lo que dice su letrero, y ningún letrero cuelga sobre un vidrio vacío. Cada letrero es de un [comercio hallado en Google Maps](research/shops.md) en ese edificio. En un centro comercial, el local que no se pudo comprobar tiene la santamaría abajo y no lleva letrero. En los demás edificios sin comercio conocido, la planta baja es pared. Donde el terreno taparía la vitrina no hay local, y los muros de la calle se interrumpen delante de los locales. En OPS algunos vidrios sin letrero son oscuros: no tienen local detrás. La mercancía es un dibujo del rubro, no la del local real.

El friso tiene ondas, grietas finas y sitios donde se cayó la pintura. El concreto de OPS lleva las juntas y los huecos de sus paneles. Ese desgaste es inventado: no copia el de cada pared real.

No hay fotos de San Antonio pegadas ni grabaciones. Los carros del tráfico y los sonidos se fabrican al abrir el juego.

Tu carro es la excepción: viene de un modelo libre, *Car Concept*, de Eric Chadwick, con licencia CC BY 4.0. `tools/clean-car.py` le quita los logotipos. El juego le suma alerón, difusor y escapes, y separa un poco las ruedas.

Los colores de los edificios salen de fotos y videos que se miraron, sin copiarlos. El color de cada techo que el mapa no trae sale de la [vista satelital](research/satellite.md), y el pueblo tiene [su propia página](research/town.md). Las demás fuentes están en [fachadas del lado este](research/facades-east.md), [fachadas del lado oeste](research/facades-west.md) y [segunda ronda de fotos](research/facades-round-2.md).

## Cómo se prueba

| Qué promete | Prueba que lo obliga | Cómo lo compruebas tú |
|---|---|---|
| El motor en reposo y la corneta se oyen; cauchos, viento, golpes y tráfico reciben su volumen | `tests/e2e/sound.spec.ts` y `tests/e2e/second-review.spec.ts` | Acelera, frena con Espacio y choca |
| `M` silencia y `H` toca la corneta | `tests/e2e/sound.spec.ts` | Pulsa cada tecla |
| Los carros tienen detalle de cerca y luces de freno | `tests/e2e/vehicles.spec.ts` y `tests/e2e/sports-car.spec.ts` | Abre `?start=rosalito` y mira tu carro |
| El cielo, los rincones y los reflejos dan volumen | `tests/e2e/lighting.spec.ts` | Compara con `?quality=low` |
| Al derrapar quedan marcas negras y sale humo, que se va solo | `tests/e2e/skid-effects.spec.ts` | Dobla con `Espacio` a buena velocidad |
| `N` trae el atardecer, la noche y otra vez el día; de noche alumbran faros, postes y ventanas | `tests/e2e/day-and-night.spec.ts` | Pulsa `N`, o abre `?hora=noche` o `?hora=atardecer` |
| De noche tus faros alumbran el asfalto cercano y sus lados | `tests/e2e/headlights.spec.ts` | Abre `?start=marianitas&hora=noche` |
| Detrás del vidrio está lo que dice el letrero; de noche los locales abiertos alumbran y las santamarías no | `tests/e2e/shop-windows.spec.ts` | Para frente a una vitrina y pulsa `N` |
| Cada local abierto es un comercio de la lista, cerca de su punto en el mapa y con el letrero de su rubro; los 30 más cercanos a la avenida alumbran de noche; ni el terreno ni un muro tapan una vitrina | `tests/e2e/shop-signs.spec.ts` | Abre `?start=ops` y pulsa `N` |
| El letrero de la tienda de celulares de OPS se lee completo desde la avenida | `tests/e2e/shop-windows.spec.ts` | Abre `?start=ops` |
| El friso y el concreto de OPS muestran su material, y la isla central no tiene grama sobre el concreto | `tests/e2e/walls-and-median.spec.ts` | Para junto a una pared; mira la isla al salir de la Redoma de San Antonio |
| Los árboles y las matas tienen hojas reales y copas llenas | `tests/e2e/vegetation.spec.ts` | Para junto a un árbol |
| El asfalto y la acera muestran su material de cerca | `tests/e2e/scanned-surfaces.spec.ts` | Para junto a la acera |
| La sombra sigue debajo de tu carro cuando acelera, frena y dobla | `tests/e2e/moving-shade.spec.ts` | Acelera y mira tu carro desde atrás |
| Detenido, tu carro se asienta en la vía con una sombra oscura debajo, el asfalto es oscuro con grietas y la placa se lee | `tests/e2e/grounded-car.spec.ts` | Mira tu carro desde atrás |
| El asfalto, la acera y la grama tienen grano | `tests/e2e/street-materials.spec.ts` | Maneja despacio junto al brocal |
| La grama lejana y las montañas no se repiten en filas | `tests/e2e/even-grass.spec.ts` | Abre `?start=marianitas` y mira las montañas |
| Las luces de freno se apagan en reversa y el sonido descansa con la pestaña oculta | `tests/e2e/second-review.spec.ts` | Retrocede; cambia de pestaña |
| Tres edificios y la escultura llevan los colores de sus fotos | `tests/e2e/facades.spec.ts` | Compara con las fuentes |

## Qué no cubre

- Las paredes de ladrillo y de piedra, y los techos: se ven en el juego, pero ninguna prueba los mira de cerca.
- El paso de las horas: la hora solo cambia cuando pulsas `N`.
- Sombras de los postes y de los faros: su luz atraviesa los objetos.
- La calidad baja (`?quality=low`): conserva formas y colores. Usa el mismo modelo del carro, de 11,3 MB. No tiene sombras, reflejos de la calle, grama suelta ni efectos de luz, y usa texturas pequeñas.
- Equipos más modestos: la fluidez solo se midió en una RTX 5080, a 1920×1080. Una medición a mano dio de 80 a 120 cuadros por segundo. Ninguna prueba lo obliga.
- La zona detrás de El Picacho no bajó la fluidez en cinco puntos medidos a 1920×1080: se mantuvo en 60 cuadros por segundo, que es el tope de esa medición. A cambio, el arranque tarda 1,2 segundos más.
- Que el sonido se parezca al de un carro real: la prueba mide el volumen total que llega a las cornetas, no el parecido. Los volúmenes por separado son los que pide la mezcla.
- Arranque inmediato: abrir el juego tomó unos 20 segundos en el equipo de prueba, medido a mano.
- Memoria de video: en el equipo de prueba el juego pidió entre 2 y 3 GB al arrancar. Son dos mediciones a mano; ninguna prueba lo limita.
- Marcas: ningún carro es de una marca real y los letreros no llevan logotipos.
