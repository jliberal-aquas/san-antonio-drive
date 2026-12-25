import { densify, nearest, rounded, type Point } from './geometry';
import { CASTORES_LINES, PICACHO_LINES, SOUTH_LINES, TOWN_LINES, type RoadNetwork } from './roads';
import type { SiteData } from './site-data';

export type Place = { x: number; z: number };

/** Bend just above the avenue, where the inner lane would climb the kerb. */
const ELBOW: Point = [271, -113];

/** Lines a driver would follow, in travel order. */
export function buildRoute(data: SiteData, network: RoadNetwork, name: string): Place[] {
  const { avenue } = data;
  const line = (id: string) => network.roads.find((road) => road.id === id)!.points;
  const ring = (points: readonly Point[], from: number, count: number) =>
    Array.from({ length: count }, (_, i) => points[(from + i) % points.length]);
  const west = avenue.ring_san_antonio.points;
  const east = avenue.ring_rosalito.points;
  const deck = network.deck.points;
  const lane = (points: readonly Point[], offset: number): Point[] =>
    points.map(([x, z], i) => {
      const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [x - ((b[1] - a[1]) / size) * offset, z + ((b[0] - a[0]) / size) * offset];
    });
  const via = (road: Point[], over: Point[]) => {
    const start = nearest(road, ...over[0]).index;
    const end = nearest(road, ...over[over.length - 1]).index;
    return [...road.slice(0, start - 6), ...over.slice(1, -1), ...road.slice(end + 6)];
  };
  const routes: Record<string, () => Point[]> = {
    eastbound: () => [...ring(west, 1, 3), ...line('eastbound'), ...ring(east, 1, 3)],
    westbound: () => [...ring(east, 5, 2), ...line('westbound'), ...ring(west, 10, 4)],
    'eastbound-deck': () => [
      ...ring(west, 1, 3),
      ...via(line('eastbound'), lane(deck, 1.9)),
      ...ring(east, 1, 3),
    ],
    'westbound-deck': () => [
      ...ring(east, 5, 2),
      ...via(line('westbound'), lane([...deck].reverse(), 1.9)),
      ...ring(west, 10, 4),
    ],
  };
  const climb = () => {
    const west = line('westbound');
    const [access, private_] = ['105233179-0', '167194632-0'].map(line);
    const turn = nearest(west, ...access[0]).index;
    const fork = nearest(access, ...private_[0]).index;
    return { west, turn, up: [...access.slice(1, fork + 1), ...private_.slice(1, -6)] };
  };
  routes['ops-up'] = () => {
    const { west, turn, up } = climb();
    // The turn is taken from the lane beside the kerb.
    const outer = lane(west, 1.65).slice(turn - 10, turn - 5);
    const entry = [...outer, ...line('ops-turn'), ...up.slice(6, 9)];
    return rounded([...rounded(entry, 80), ...up.slice(9)], 40);
  };
  routes['ops-down'] = () => {
    const { west, turn, up } = climb();
    return rounded([...up.reverse().slice(0, -1), ...west.slice(turn + 3, turn + 14)], 40);
  };
  const castores = CASTORES_LINES;
  const streets = () => {
    // Always on the right-hand side of the street, and round its end.
    const main = line(castores.main);
    const [first, last] = castores.fraternidad.map(line);
    return { main, street: [...last, ...first.slice(1)] };
  };
  routes['castores-in'] = () => {
    const { main, street } = streets();
    const east = line('eastbound');
    const entry = line(castores.entry);
    const start = nearest(east, ...entry[0]).index;
    const turn = rounded([...entry.slice(1), ...[...main].reverse().slice(1, 9)], 80);
    const way = [...[...main].reverse().slice(9), ...[...street].reverse().slice(1)];
    return [
      ...ring(west, 1, 3),
      ...rounded([...east.slice(0, start - 1), ...entry.slice(1, 4)], 6).slice(0, -4),
      ...turn.slice(6, -3),
      ...rounded(lane(way, 1.4), 6),
    ];
  };
  routes['castores-loop'] = () => {
    const back = [...line(castores.main)].reverse().slice(9);
    const houses = [...line(castores.loop)].reverse().slice(1, -2);
    return [...back.slice(0, -8), ...rounded([...back.slice(-8), ...houses], 20)];
  };
  routes['castores-out'] = () => {
    const { main, street } = streets();
    const east = line('eastbound');
    const exit = line(castores.exit);
    const join = nearest(east, ...exit[exit.length - 1]).index;
    const circle = line('fraternidad-end').slice(0, -1);
    const way = rounded(lane([...street, ...main.slice(1, -8)], 1.4), 6);
    const turn = rounded(
      [...main.slice(-8), ...exit.slice(1, -2), ...east.slice(join + 2, join + 16)],
      60,
    );
    return [...circle.slice(1, -1), ...way.slice(2), ...turn.slice(2)];
  };
  const picacho = PICACHO_LINES;
  const back = (id: string) => [...line(id)].reverse();
  const near = (points: Point[], [x, z]: Point) => nearest(points, x, z).index;
  /** The right-hand lane of several streets, one after the other. */
  const drive = (...pieces: Point[][]) => {
    const middle = pieces.flatMap((piece, i) => piece.slice(i ? 1 : 0));
    return rounded(lane(rounded(middle, 14), 1.5), 8);
  };
  const slope = back(picacho.climb);
  const [fork, along, end] = picacho.school.map(line);
  const [toPanamericana, toAvenue] = picacho.behind;
  const crossing = (points: Point[], at: Point) => {
    const i = near(points, at);
    return [
      [...points.slice(0, i + 1), at],
      [at, ...points.slice(i + 1)],
    ];
  };
  /** Corners are too sharp for the lane: there I follow the middle of the wider asphalt. */
  const through = (way: Point[], ...corners: (string | Point[])[]) =>
    corners
      .map((corner) => (typeof corner === 'string' ? line(corner) : corner))
      .reduce((path, corner) => {
        const [from, to] = [corner[0], corner[corner.length - 1]].map((at) => near(path, at));
        return [...path.slice(0, from - 1), ...corner.slice(1, -1), ...path.slice(to + 3)];
      }, way);
  routes['picacho-up'] = () => {
    const westbound = lane(line('westbound'), 1.5);
    const foot = back(picacho.foot);
    const [below] = crossing(slope, fork[0]);
    const turn = near(westbound, foot[0]);
    const way = [
      ...ring(east, 5, 2),
      ...densify(westbound.slice(0, turn + 1), 2),
      ...drive(foot, below, fork, along, end),
    ];
    return rounded(through(way, 'picacho-in', 'picacho-school'), 8);
  };
  routes['picacho-down'] = () => {
    const [, above] = crossing(slope, fork[0]);
    const [, north] = crossing(line(toPanamericana), line(picacho.link)[0]);
    const way = drive(
      [...end].reverse(),
      [...along].reverse(),
      [...fork].reverse(),
      above,
      back(picacho.descent),
      back(picacho.link),
      north.slice(0, -3),
    );
    return rounded(through(way, 'picacho-return', 'picacho-link-north'), 8);
  };
  routes['picacho-back'] = () => {
    const westbound = lane(line('westbound'), 1.5);
    const [below] = crossing(slope, line(toAvenue)[0]);
    const foot = line(picacho.foot);
    const turn = near(westbound, foot[foot.length - 1]);
    const way = [
      ...drive(back(toPanamericana).slice(4), back(toAvenue), [...below].reverse(), foot),
      ...densify(westbound.slice(turn, turn + 16), 2),
    ];
    const down = [...below].reverse();
    const bend = near(down, ELBOW);
    return rounded(through(way, down.slice(bend - 5, bend + 6), 'picacho-out'), 8);
  };
  const town = TOWN_LINES;
  const [first, second, third] = town.street.map(line);
  const toSchool = [line(town.climb), back(town.join), along, end];
  routes['town-up'] = () => {
    const way = [...ring(east, 6, 15), ...drive(first, second, third, ...toSchool)];
    return rounded(through(way, 'town-in', 'town-summit', 'town-school', 'picacho-school'), 8);
  };
  routes['town-down'] = () => {
    const down = [...toSchool].reverse().map((piece) => [...piece].reverse());
    const way = drive(...down, back(town.street[2]), back(town.street[1]), back(town.street[0]));
    const corner = (id: string) => back(id);
    return rounded(
      through(way, corner('picacho-school'), corner('town-school'), corner('town-summit')),
      8,
    );
  };
  routes['town-square'] = () => {
    const [slip, start, side, below, around] = town.square.map(line);
    // I come back by the same street: each half is joined to its corners on its own.
    const go = through(drive(first, slip, start, side), 'town-slip', 'town-square');
    const home = drive(side.slice(-8), below, around, back(town.street[1]), back(town.street[0]));
    const round = through(home, 'town-church', 'town-corner', 'town-out');
    return rounded([...go.slice(0, near(go, round[0])), ...round], 8);
  };
  const south = SOUTH_LINES;
  const [enter, leave] = south.gate.map(line);
  /** From the avenue to the end of a street of the south. */
  const outward = (...streets: Point[][]) => {
    const avenue = lane(line('eastbound'), 1.5);
    const turn = near(avenue, line('south-in')[0]);
    const way = [
      ...ring(west, 1, 3),
      ...densify(avenue.slice(0, turn + 6), 2),
      ...enter.slice(near(enter, line('south-in').at(-1)!) + 1),
      ...drive(back(south.road), ...streets).slice(2),
    ];
    return rounded(through(way, 'south-in'), 8);
  };
  /** And from there back to the avenue, towards Rosalito. */
  const homeward = (...streets: Point[][]) => {
    const avenue = lane(line('eastbound'), 1.5);
    const turn = near(avenue, line('south-out').at(-1)!);
    const way = [
      ...drive(...streets, line(south.road)).slice(4, -2),
      ...leave.slice(1, near(leave, line('south-out')[0]) + 4),
      ...densify(avenue.slice(turn - 3, turn + 24), 2),
    ];
    return rounded(through(way, 'south-out'), 8);
  };
  const laMorita = south.morita.map(line);
  routes['south-polonias'] = () => outward(line(south.polonias));
  routes['south-morita'] = () => outward(...laMorita);
  routes['south-polonias-back'] = () => homeward(back(south.polonias));
  routes['south-morita-back'] = () => homeward(...south.morita.map(back).reverse());
  /** For the traffic: up to Las Polonias, round its end and back, without entering the avenue. */
  routes['south-loop'] = () => {
    const [first, last] = [near(enter, [-67, 41]), near(leave, [-59.4, 42.3])];
    return [
      ...drive(enter.slice(first), back(south.road), line(south.polonias)).slice(0, -2),
      ...line('polonias-end').slice(3, -3),
      ...drive(back(south.polonias), line(south.road), leave.slice(0, last + 1)).slice(2),
      [-62.5, 37],
      [-67, 36.5],
    ];
  };
  const build = routes[name];
  if (!build) throw new Error(`Unknown route: ${name}`);
  return densify(build(), 2).map(([x, z]) => ({ x, z }));
}
