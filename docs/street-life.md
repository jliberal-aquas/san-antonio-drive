# Vida en la calle

## Resumen

Circulan 53 vehículos: 34 en la avenida, nueve en el pueblo y diez en la subida a Las Polonias. Caminan o esperan unas 280 personas en la avenida, Los Castores, El Picacho, el pueblo, la subida por El Faro y la zona sur.
Sirve para que la avenida se sienta habitada y para que manejar pida atención.
No cubre peatones que cruzan, semáforos que cambian ni choques entre terceros.

## Ejemplo de punta a punta

Entrada: `npx playwright test tests/e2e/pedestrians.spec.ts`. La prueba también maneja sobre el brocal y mide el espacio con la gente.

Salida:

```text
Running 3 tests using 2 workers
  3 passed (17.4s)
```

Mezcla de vehículos: 18 sedanes, 9 compactos, 11 camionetas, 9 motos, 2 autobuses y 4 pick-ups.

Las formas de los vehículos son inventadas y no llevan marca. Sus planos están en `src/render/cars/`.

## Cómo encaja

```mermaid
stateDiagram-v2
  [*] --> Circula
  Circula --> Frena: hay alguien adelante
  Frena --> Detenido: no queda espacio
  Detenido --> Circula: la vía se despeja
```

Cada conductor sigue una línea cerrada. En la avenida, un grupo usa el elevado y otro pasa por debajo. En el pueblo, nueve van de Rosalito a la plaza y regresan. Al sur, diez suben a Las Polonias y dan la vuelta. La distancia sale del modelo Intelligent Driver Model, que calcula el espacio seguro según la velocidad.

## Cómo se prueba

| Qué promete | Prueba que lo obliga | Cómo lo compruebas tú |
|---|---|---|
| Los vehículos no se atraviesan | `tests/e2e/traffic.spec.ts` | Obsérvalos en una redoma |
| El de atrás frena si tú frenas | `tests/e2e/traffic.spec.ts` | Párate en el elevado |
| Chocar contra otro te detiene | `tests/e2e/traffic.spec.ts` | Retrocede contra la cola |
| Ningún autobús usa el elevado, limitado a 2,60 m | `tests/e2e/review-fixes.spec.ts` | Míralo desde `?start=overpass` |
| Nadie camina por la calzada | `tests/e2e/pedestrians.spec.ts` | Mira las aceras |
| Hay vecinos y carros estacionados en Los Castores | `tests/e2e/castores.spec.ts` | Abre `?start=castores` |
| Hay vecinos, muros, postes, matas y carros estacionados en las calles nuevas, y nada tapa el asfalto | `tests/e2e/picacho-life.spec.ts` | Abre `?start=picacho` y sube |
| El pueblo tiene gente, carros en marcha y estacionados, postes y matas, y el juego sigue fluido | `tests/e2e/town-life.spec.ts` y `tests/e2e/fifth-review.spec.ts` | Abre `?start=pueblo` |
| La zona sur tiene gente, postes, matas y carros que suben a Las Polonias y regresan | `tests/e2e/south-buildings.spec.ts` | Abre `?start=gonzalera` |
| La gente se aparta de tu carro | `tests/e2e/pedestrians.spec.ts` | Sube una rueda al brocal |

## Qué no cubre

- En Los Castores, detrás de El Picacho, en La Morita y en la subida por El Faro no circulan otros vehículos: solo hay carros estacionados.
- La gente, los puestos y los postes detrás de El Picacho son inventados: no salen de fotos.
- El semáforo es decorativo y siempre está en verde.
- Nadie te adelanta. Si te quedas parado en un canal por varios minutos, la avenida se tranca en ambos sentidos. Se despeja cuando te mueves.
- Los carros estacionados no detienen el tuyo, porque están fuera de la zona manejable.
