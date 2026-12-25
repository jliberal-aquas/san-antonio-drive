# Manejo

## Resumen

Manejas un deportivo bajo y ancho con el teclado entre las dos redomas, por el elevado o por debajo. También subes a las torres OPS, entras a Los Castores, subes por la calle Venezuela hasta el colegio de Las Marianitas y pasas detrás de El Picacho hasta la Panamericana. Desde Rosalito cruzas el pueblo por la calle Bolívar, das la vuelta a la plaza y la iglesia, y subes por El Faro hasta el mismo colegio. Debajo del elevado doblas hacia el sur y subes por La Gonzalera hasta La Morita o Las Polonias.
El carro tiene seis velocidades y un resorte en cada rueda.
Sirve para recorrer el tramo sin salirte de él: cada calle sin construir tiene un bloqueo.
Se maneja con teclado o con mando de juego.
No cubre daños, combustible ni multas.

## Ejemplo de punta a punta

Entrada: `npx playwright test tests/e2e/full-drive.spec.ts`. La prueba pulsa las mismas teclas que tú.

Salida:

```text
Running 4 tests using 2 workers
  4 passed (21.0s)
```

La primera prueba sale de la Redoma de San Antonio y cruza el elevado hasta Rosalito. Luego regresa y sube a las torres OPS. Después empieza arriba, baja y pasa bajo el elevado hasta el inicio.

## Cómo encaja

```mermaid
flowchart LR
  T[Teclado o mando] --> S[Simulación: 120 pasos por segundo]
  M[Mundo: alturas y límites] --> S
  S --> V[Vista en 3D]
  S --> P[Velocímetro, altura y mapa]
```

La simulación avanza en pasos fijos. Por eso el mismo recorrido da siempre el mismo resultado.

El sonido y la imagen se explican en [Imagen y sonido](look-and-sound.md).

## Cómo se prueba

| Qué promete | Prueba que lo obliga | Cómo lo compruebas tú |
|---|---|---|
| El carro acelera, gira, frena y retrocede | `tests/e2e/road.spec.ts` | Maneja con las flechas |
| El carro pasa las velocidades, se hunde al frenar, se inclina y absorbe el brocal | `tests/e2e/handling.spec.ts` | Acelera a fondo y frena con Espacio |
| El carro pasa de 80 km/h en menos de 3,2 segundos, agarra en la curva, derrapa y se recupera, y acepta cambios manuales y mando | `tests/e2e/sports-handling.spec.ts` | Dobla con `Espacio` y sigue acelerando; pulsa `T` y cambia con `E` y `Q` |
| El elevado se cruza por arriba o por debajo | `tests/e2e/overpass.spec.ts` | Abre `?start=overpass` |
| Se puede subir a las torres OPS | `tests/e2e/ops-climb.spec.ts` | Abre `?start=ops` |
| Entras a Los Castores, das la vuelta al final de La Fraternidad y regresas | `tests/e2e/castores.spec.ts` | Abre `?start=castores` |
| Subes por la calle Venezuela hasta el colegio de Las Marianitas y bajas por el otro lado | `tests/e2e/climb.spec.ts` | Abre `?start=picacho` y `?start=marianitas` |
| Pasas frente a Trébol Country, detrás de El Picacho, hasta la Panamericana cerrada, y regresas a la avenida | `tests/e2e/behind-picacho.spec.ts` y `tests/e2e/fourth-review.spec.ts` | Abre `?start=panamericana` |
| Cruzas el pueblo desde Rosalito, subes por El Faro al colegio y bajas por el mismo camino | `tests/e2e/town.spec.ts` y `tests/e2e/town-road.spec.ts` | Abre `?start=pueblo`, `?start=suiza` y `?start=faro` |
| Doblas debajo del elevado, subes a La Morita o a Las Polonias y regresas | `tests/e2e/south-road.spec.ts` y `tests/e2e/south-zone.spec.ts` | Abre `?start=gonzalera`, `?start=morita` o `?start=polonias` |
| Das la vuelta a la Plaza Bolívar y la iglesia | `tests/e2e/town-road.spec.ts` | Abre `?start=pueblo` |
| Cortar la vuelta junto al colegio no inclina el carro | `tests/e2e/leftovers.spec.ts` | Abre `?start=marianitas` y corta la vuelta |
| Un escalón entre dos calles no voltea el carro | `tests/e2e/castores.spec.ts` | Entra a Los Castores y corta la curva |
| Ningún bloqueo te deja salir | `tests/e2e/roadblocks.spec.ts` | Acelera contra uno |
| Al derrapar quedan marcas y humo, y con la velocidad la vista se abre | `tests/e2e/skid-effects.spec.ts` | Dobla rápido con `Espacio` |
| `Esc` pausa, `R` reinicia y `C` cambia la cámara | `tests/e2e/review-fixes.spec.ts` | Pulsa cada tecla |
| Ves los cauchos, las ruedas giran con la dirección y la cabina tiene su volante | `tests/e2e/sports-car.spec.ts` | Gira parado y pulsa `C` |
| El tablero marca la velocidad, la mediana te detiene y el portal no se atraviesa | `tests/e2e/third-review.spec.ts` | Pulsa `C` y acelera |
| Si el carro no se descarga, el botón ofrece reintentar | `tests/e2e/third-review.spec.ts` | Abre el juego sin conexión |
| El recorrido completo se puede manejar | `tests/e2e/full-drive.spec.ts` | Haz la ruta del ejemplo |

## Qué no cubre

- Las demás calles del pueblo y de La Suiza: se ven, pero tienen bloqueo. La carretera El Faro sigue más allá del colegio y ahí también está cerrada.
- Las demás calles de La Gonzalera, La Morita y Las Polonias: se ven, pero tienen bloqueo.
- La vuelta arriba en OPS: se puede dar, pero la prueba del recorrido empieza de nuevo arriba.
- La Panamericana: se ve, pero está cerrada. También las calles internas de las urbanizaciones de El Picacho.
- Si en la realidad hay un portón en la calle que cruza Trébol Country. El mapa solo dice que la calle existe.
- Las calles después de los bloqueos, como Don Blas, El Kinder y El Manantial.
- Salir de Los Castores hacia el oeste: el cruce de la mediana está abierto, pero ninguna prueba lo maneja.
- La vuelta de casas de Los Castores: termina en el bloqueo de la calle Don Blas, sin retorno. Hay que salir en reversa.
- Chocar con las casas, los muros o la caseta: el límite de la calle te detiene antes.
- Teléfonos.
- Vibración del mando y volantes. El mando se probó simulado, no con uno real.
- La rampa de OPS llega a 17 % de pendiente y la calle Venezuela a 20 %. Es un suavizado del relieve, no una medida.
