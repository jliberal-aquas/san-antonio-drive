import {
  clamp,
  densify,
  hitSegment,
  lengths,
  nearest,
  rounded,
  SegmentIndex,
  smoothstep,
  soften,
  type Point,
  squareTo,
} from './geometry';
import { CarParks } from './car-parks';
import { profile, Relief } from './relief';
import type { SiteData } from './site-data';

export type RoadKind = 'avenue' | 'ring' | 'deck' | 'ops' | 'zone' | 'street';

export type Road = {
  id: string;
  name: string;
  kind: RoadKind;
  /** Half of the paved width, in metres. */
  half: number;
  points: Point[];
  heights: number[];
  stations: number[];
  closed: boolean;
  /** Mapped as a way of service: inside a car park it is only the room between the stalls. */
  service?: boolean;
};

export type RoadHit = {
  road: Road;
  margin: number;
  side: number;
  height: number;
  index: number;
  t: number;
};

const STEP = 4;
const LANE = 3.25;
export const SIDEWALK = 2.2;
export const KERB = 0.15;
/** Largest distance from a road at which it still shapes the ground. */
const INFLUENCE = 16;

/** Estimated from photos, not measured: OSM and the press give no overpass heights. */
export const OVERPASS = {
  half: 4.1,
  rise: 6,
  rampStart: 12,
  rampLength: 118,
  thickness: 1.5,
  /** Length of closed ramp at each end; the rest stands on piers. */
  solid: 110,
  /** Distance between piers. */
  span: 26,
};

/** For roads that the map leaves without a name. */
const NAMES: Record<string, string> = {
  ops: 'Subida a las torres OPS',
  zone: 'Entrada a Los Castores',
  street: 'Calle sin nombre',
};

const WIDTHS: Record<string, number> = {
  trunk: 9,
  primary: 9,
  tertiary: 7,
  residential: 6,
  service: 4.8,
};

/** Streets of Los Castores that can be driven, by OpenStreetMap id. */
const CASTORES = {
  entry: 375239448,
  main: 306169491,
  loop: 306150084,
  exit: 306180126,
  crossing: 760217176,
  fraternidad: [988096125, 204843877],
};
/** Streets behind El Picacho that can be driven, by OpenStreetMap id. */
const PICACHO = {
  foot: 1110899899,
  climb: 104627932,
  fork: 105429389,
  school: [1201881015, 1201881014],
  link: 104627931,
  behind: [204844380, 220410217],
};
/** Streets of the town and of the climb by La Suiza that can be driven, by OpenStreetMap id. */
const TOWN = {
  street: [963050305, 963679724, 963684542],
  climb: 105429401,
  /** One way round Plaza Bolívar and the church. */
  square: [963684541, 105233181, 526031920, 105233175, 526032292],
};
/** Streets south of the avenue that can be driven, by OpenStreetMap id. */
const SOUTH = {
  /** Below the overpass there is one carriageway each way: up from the avenue, and back to it. */
  gate: [411452445, 411452426],
  road: 204843872,
  polonias: 105231475,
  morita: [105231479, 963050307, 963050308],
};
/**
 * Where a mapped street is cut in two: at the top of the climb, whose two branches run side by
 * side at different heights, and where only its first part can be driven.
 */
const CUTS = new Map<number, Point>([
  [PICACHO.climb, [423, -1028.7]],
  [PICACHO.fork, [543, -921.4]],
  [PICACHO.school[0], [483, -1062]],
  [PICACHO.link, [-71.6, -637.6]],
  [TOWN.climb, [712, -1024.4]],
  [SOUTH.polonias, [-520.1, 1227.4]],
  [TOWN.square[1], [1214, 79.1]],
  [TOWN.square[3], [1306.4, 152.8]],
]);
/** Halves of the cut streets that stay closed. */
const SHUT = [
  ...[PICACHO.school[0], PICACHO.link, TOWN.climb, TOWN.square[1], SOUTH.polonias].map(
    (id) => `${id}-1`,
  ),
  `${TOWN.square[3]}-0`,
];
const PANAMERICANA = 'Carretera Panamericana';
/** The Panamericana crosses a stream here, at the level of the road. */
const CULVERTS = [375232953, 375232957];
/** Metres of the street of the school that stay level: a crossing where cars turn both ways. */
const LEVEL_START = new Map([[PICACHO.school[0], 18]]);
/** Closed streets that climb from the end of the main one to the school: the steepest go first. */
const SUMMIT = [1201881016, 105690017];
/** Names that OpenStreetMap lacks: the first is on Google Maps, the others say where they lead. */
const NAMED: Record<number, string> = {
  [PICACHO.link]: 'Avenida Venezuela',
  [PICACHO.foot]: 'Calle Venezuela',
  [PICACHO.fork]: 'Subida a Las Marianitas',
  [PICACHO.school[0]]: 'Subida a Las Marianitas',
  [PICACHO.school[1]]: 'Subida a Las Marianitas',
  [TOWN.street[1]]: 'Calle Bolívar',
  [TOWN.climb]: 'Carretera El Faro',
  [TOWN.square[0]]: 'Plaza Bolívar',
  [TOWN.square[1]]: 'Plaza Bolívar',
  [TOWN.square[2]]: 'Plaza Bolívar',
  [TOWN.square[3]]: 'Plaza Bolívar',
};
/** Coming down from the school I turn back on myself. Estimated: wide enough for a car. */
const FORK_BEND: Point[] = [
  [545, -926],
  [541.8, -920.8],
  [536.4, -918.6],
  [531.8, -921],
  [530.6, -926],
];
const HILL = new Set(Object.values(PICACHO).flat());
const DOWNTOWN = new Set(Object.values(TOWN).flat());
const OUTSKIRTS = new Set(Object.values(SOUTH).flat());
/** Their identifiers in the network, in the order in which I drive them. */
export const PICACHO_LINES = {
  foot: `${PICACHO.foot}-0`,
  climb: `${PICACHO.climb}-1`,
  school: [`${PICACHO.fork}-0`, ...PICACHO.school.map((id) => `${id}-0`)],
  descent: `${PICACHO.climb}-0`,
  link: `${PICACHO.link}-0`,
  behind: PICACHO.behind.map((id) => `${id}-0`),
};
/** The same streets, where people live: with walls, poles, plants and neighbours. */
export const PICACHO_STREETS = [
  PICACHO_LINES.climb,
  PICACHO_LINES.descent,
  PICACHO_LINES.link,
  ...PICACHO_LINES.behind,
  ...PICACHO_LINES.school.slice(1),
];
/** Streets of the town, in the order in which I drive them from Rosalito. */
export const TOWN_LINES = {
  street: TOWN.street.map((id) => `${id}-0`),
  climb: `${TOWN.climb}-0`,
  /** From the end of the climb down to the school: it is drawn the other way round. */
  join: `${PICACHO.fork}-1`,
  square: TOWN.square.map((id) => `${id}-${id === TOWN.square[3] ? 1 : 0}`),
};
/** Where the town is busiest, and the climb between its woods and houses. */
export const TOWN_CENTRE = [...TOWN_LINES.street, ...TOWN_LINES.square];
export const TOWN_CLIMB = [TOWN_LINES.climb, TOWN_LINES.join];
/** Streets of the south, in the order in which I drive them from the avenue. */
export const SOUTH_LINES = {
  gate: SOUTH.gate.map((id) => `${id}-0`),
  /** From the fork down to the avenue: it is drawn the other way round. */
  road: `${SOUTH.road}-0`,
  polonias: `${SOUTH.polonias}-0`,
  morita: SOUTH.morita.map((id) => `${id}-0`),
};
/** The same streets, where people live. */
export const SOUTH_STREETS = [SOUTH_LINES.road, SOUTH_LINES.polonias, ...SOUTH_LINES.morita];
const ZONE = new Set([...Object.values(CASTORES).flat(), ...HILL, ...DOWNTOWN, ...OUTSKIRTS]);
/** Their identifiers in the network. */
export const CASTORES_LINES = {
  loop: `${CASTORES.loop}-0`,
  entry: `${CASTORES.entry}-0`,
  main: `${CASTORES.main}-0`,
  exit: `${CASTORES.exit}-0`,
  fraternidad: CASTORES.fraternidad.map((id) => `${id}-0`),
};
/** Asphalt between the avenue and the lane that enters Los Castores. */
export const CASTORES_STRIP = 'castores-strip';
/** Where a street without exit ends, there is room to turn round. Estimated: no source shows it. */
const TURNING = { radius: 4.8, half: 4.8 };

/** Streets that meet the avenue at its own level and can be crossed. */
export const isSideStreet = (road: Road) => road.kind === 'street' || road.kind === 'zone';

export class RoadNetwork {
  readonly roads: Road[] = [];
  readonly deck: Road;
  readonly carParks: CarParks;
  /** Ground height below the deck at each of its points. */
  readonly deckGround: number[];
  private readonly index = new SegmentIndex<Road>(16, INFLUENCE + 5);

  constructor(
    data: SiteData,
    private readonly relief: Relief,
  ) {
    const { avenue } = data;
    this.carParks = new CarParks(data.areas);
    const middle = this.middleLine(
      avenue.eastbound_via_overpass.points,
      avenue.westbound_via_overpass.points,
    );
    const deckLine = this.middleLine(
      avenue.overpass_eastbound.points,
      avenue.overpass_westbound.points,
    );

    const ringPoints = (points: readonly Point[]) => densify(points, 2, true);
    const west = ringPoints(avenue.ring_san_antonio.points);
    const east = ringPoints(avenue.ring_rosalito.points);

    // One height profile serves both carriageways, so they stay level with each other.
    const spine = densify(middle, STEP);
    const spineHeights = profile(
      spine.map(([x, z]) => relief.at(x, z)),
      new Map(),
      STEP,
      70,
    );
    const spineHeight = (x: number, z: number) => {
      const hit = nearest(spine, x, z);
      return spineHeights[hit.index] * (1 - hit.t) + spineHeights[hit.index + 1] * hit.t;
    };

    const level = (points: Point[], height: number) => points.map(() => height);
    this.add(
      'ring-san-antonio',
      'Redoma de San Antonio',
      'ring',
      4.6,
      west,
      level(west, spineHeights[0]),
      true,
    );
    this.add(
      'ring-rosalito',
      'Redoma de Rosalito',
      'ring',
      3.4,
      east,
      level(east, spineHeights[spineHeights.length - 1]),
      true,
    );
    for (const [id, line] of [
      ['eastbound', avenue.eastbound_at_grade.points],
      ['westbound', avenue.westbound_at_grade.points],
    ] as const) {
      const points = this.spread(densify(soften(line, 2), STEP), spine, deckLine);
      this.add(
        id,
        'Av. Perimetral Francisco Salias',
        'avenue',
        LANE,
        points,
        points.map(([x, z]) => spineHeight(x, z)),
      );
    }

    const deck = densify(soften(deckLine, 2), STEP);
    const stations = lengths(deck);
    const total = stations[stations.length - 1];
    this.deckGround = deck.map(([x, z]) => spineHeight(x, z));
    const { rise, rampStart, rampLength } = OVERPASS;
    this.deck = {
      id: 'deck',
      name: 'Elevado San Antonio',
      kind: 'deck',
      half: OVERPASS.half,
      points: deck,
      heights: this.deckGround.map((ground, i) => {
        const up = smoothstep(rampStart, rampStart + rampLength, stations[i]);
        const down = smoothstep(rampStart, rampStart + rampLength, total - stations[i]);
        return ground + rise * Math.min(up, down);
      }),
      stations,
      closed: false,
    };

    this.addMappedRoads(data);
  }

  private addMappedRoads(data: SiteData) {
    const used = new Set(Object.values(data.avenue).flatMap((line) => line.way_ids));
    const { x0, z0, step, columns, rows } = data.terrain;
    const right = x0 + (columns - 1) * step;
    const bottom = z0 + (rows - 1) * step;
    const inGrid = ([x, z]: Point) =>
      x > x0 + 20 && x < right - 20 && z > z0 + 20 && z < bottom - 20;
    const highway = data.roads.filter(({ name }) => name === PANAMERICANA).map(({ id }) => id);
    // The road to the towers goes first: its slope matters most, the rest adapts to it.
    // Avenida Venezuela comes down to the Panamericana, and not the other way round.
    const first = [105233179, 167194632, ...highway, PICACHO.foot, PICACHO.climb, ...HILL];
    first.push(...SUMMIT, ...DOWNTOWN, ...OUTSKIRTS);
    const rank = (id: number) => first.indexOf(id) + 1 || 99;
    const mapped = data.roads
      .filter((road) => !used.has(road.id) && (!road.bridge || CULVERTS.includes(road.id)))
      .sort((a, b) => rank(a.id) - rank(b.id) || Number(b.ops ?? false) - Number(a.ops ?? false));
    for (const road of mapped) {
      let run: Point[] = [];
      let part = 0;
      const flush = () => {
        if (run.length > 1) this.addMapped(`${road.id}-${part++}`, road, run);
        run = [];
      };
      for (const piece of this.pieces(road)) {
        for (const point of densify(piece, STEP)) {
          if (inGrid(point)) run.push(point);
          else flush();
        }
        flush();
      }
    }
    this.addOpsTurn();
    this.addCastoresCorners();
    this.addPicachoCorners();
    this.addTownCorners();
    this.addSouthCorners();
  }

  /** A mapped line, cut where it has to be, with its corners turned into curves. */
  private pieces({ id, ops, points }: SiteData['roads'][number]): Point[][] {
    if (ops) return [rounded(points, 22)];
    if (!HILL.has(id) && !DOWNTOWN.has(id) && !OUTSKIRTS.has(id)) return [points];
    const cut = CUTS.get(id);
    const at = cut ? points.findIndex(([x, z]) => x === cut[0] && z === cut[1]) : -1;
    const parts = at < 0 ? [points] : [points.slice(0, at + 1), points.slice(at)];
    return parts.map((part) => rounded(part, HILL.has(id) ? 6 : 3));
  }

  /** The turn from the avenue is sharper than 90 degrees: pave its inside corner. */
  private addOpsTurn() {
    const [avenue, access] = ['westbound', '105233179-0'].map((id) =>
      this.roads.find((road) => road.id === id)!,
    );
    const { index } = nearest(avenue.points, ...access.points[0]);
    const corner = [...avenue.points.slice(index - 5, index), ...access.points.slice(1, 7)];
    const points = densify(rounded(corner, 70), STEP);
    const heights = points.map(([x, z]) => this.blend(this.hits(x, z))!.height);
    // The turn still belongs to the avenue: the private road begins where it ends.
    this.add('ops-turn', avenue.name, 'ops', access.half + 0.4, points, heights);
  }

  /** The corners of the gate are too sharp for a car, and one street has no exit. */
  private addCastoresCorners() {
    const line = (id: string) => this.roads.find((road) => road.id === id)!;
    const { entry, main, exit, fraternidad } = CASTORES_LINES;
    const [into, along, out] = [entry, main, exit].map(line);
    const gate = [...along.points].reverse();
    const east = line('eastbound').points;
    const join = nearest(east, ...out.points[out.points.length - 1]).index;
    const corners: [string, Point[]][] = [
      ['castores-in-turn', [...into.points.slice(-6), ...gate.slice(1, 7)]],
      ['castores-out-turn', [...along.points.slice(-6), ...out.points.slice(1, 6)]],
      ['castores-exit-turn', [...out.points.slice(-7, -2), ...east.slice(join + 2, join + 9)]],
    ];
    for (const [id, corner] of corners) {
      this.addLevel(id, along.name, 3.2, densify(rounded(corner, 80), STEP));
    }
    // From above, the lane of the entry touches the avenue: only paint lies between them.
    const strip = into.points
      .map(([x, z]) => ({ x, z, hit: nearest(east, x, z) }))
      .filter(({ x, hit }) => x > -522 && x < -396 && hit.distance < 13)
      .map(({ x, z, hit }): Point => {
        const [a, b] = [east[hit.index], east[hit.index + 1]];
        return [(x + a[0] + (b[0] - a[0]) * hit.t) / 2, (z + a[1] + (b[1] - a[1]) * hit.t) / 2];
      });
    this.addLevel(CASTORES_STRIP, into.name, 2.6, strip);
    const street = line(fraternidad[1]);
    this.addTurningPlace('fraternidad-end', street, street.points[0], street.points[1]);
  }

  /** The street from the avenue, the fork to the school and the two ways out of the link. */
  private addPicachoCorners() {
    const line = (id: string) => this.roads.find((road) => road.id === id)!;
    const { foot, climb, school, descent, link, behind } = PICACHO_LINES;
    const back = (id: string) => [...line(id).points].reverse();
    const west = line('westbound').points;
    const start = [...line(foot).points].reverse();
    const up = back(climb);
    const join = nearest(west, ...start[0]).index;
    const [toPanamericana, toAvenue] = behind;
    const [fork, along, last] = school.map(line);
    const from = (points: Point[], [x, z]: Point) => nearest(points, x, z).index;
    const middle = (points: Point[], at: Point): [Point[], Point[]] => {
      const i = from(points, at);
      return [points.slice(Math.max(0, i - 6), i + 1), points.slice(i + 1, i + 8)];
    };
    const linked = line(link).points;
    const [south, north] = middle(line(toPanamericana).points, linked[0]);
    const [bend, onward] = middle(up, back(toAvenue)[back(toAvenue).length - 1]);
    const [below, above] = middle(up, fork.points[0]);
    const corners: [string, string, Point[]][] = [
      ['picacho-in', climb, [...west.slice(join - 7, join), ...start, ...up.slice(1, 7)]],
      [
        'picacho-out',
        climb,
        [...up.slice(1, 7).reverse(), ...line(foot).points, ...west.slice(join + 2, join + 8)],
      ],
      ['picacho-bend', climb, [...bend, ...onward]],
      [
        'picacho-behind',
        climb,
        [...onward.slice(0, 6).reverse(), ...line(toAvenue).points.slice(1, 7)],
      ],
      ['picacho-fork', climb, [...below, ...fork.points.slice(1), ...along.points.slice(1, 6)]],
      [
        'picacho-return',
        climb,
        [...along.points.slice(3, 7).reverse(), ...FORK_BEND, ...above.slice(3)],
      ],
      ['picacho-school', school[2], [...along.points.slice(-7), ...last.points.slice(1, 7)]],
      ['picacho-link-north', link, [...linked.slice(1, 7).reverse(), ...north]],
      ['picacho-link-south', link, [...linked.slice(1, 7).reverse(), ...south.reverse()]],
      ['picacho-top', climb, [...up.slice(-7), ...back(descent).slice(1, 7)]],
    ];
    for (const [id, named, corner] of corners)
      this.addLevel(
        id,
        line(named).name,
        // Without room on its inner side, a car that cuts the hairpin stays wedged there.
        id === 'picacho-return' ? 5.2 : 3.6,
        densify(rounded(corner, id === 'picacho-return' ? 10 : 40), STEP),
      );
    const [end, before] = [...last.points].reverse();
    this.addTurningPlace('school-end', last, end, before);
  }

  /** Where I leave the roundabout, turn round the square and arrive at the school. */
  private addTownCorners() {
    const line = (id: string) => this.roads.find((road) => road.id === id)!.points;
    const { street, climb, join, square } = TOWN_LINES;
    const [first, second] = street.map(line);
    const [slip, up, side, down, back] = square.map(line);
    const ring = line('ring-rosalito');
    const leave = nearest(ring, ...first[0]).index;
    const toSchool = [...line(join)].reverse();
    const turn = (from: Point[], to: Point[]) => [...from.slice(-6), ...to.slice(1, 7)];
    const corners: [string, string, Point[]][] = [
      ['town-in', street[0], [...ring.slice(leave - 5, leave), ...first.slice(0, 5)]],
      ['town-slip', square[0], turn(first, slip)],
      ['town-square', square[1], [...slip.slice(-5), ...up, ...side.slice(1, 7)]],
      ['town-church', square[2], turn(side, down)],
      ['town-corner', square[4], turn(down, back)],
      ['town-out', street[1], turn(back, [...second].reverse())],
      ['town-summit', climb, turn(line(climb), toSchool)],
      ['town-school', join, turn(toSchool, line(PICACHO_LINES.school[1]))],
    ];
    for (const [id, named, corner] of corners) {
      const { name } = this.roads.find((road) => road.id === named)!;
      this.addLevel(id, name, 3.6, densify(rounded(corner, 30), STEP));
    }
  }

  /** Out of the avenue and back to it, the fork to La Morita and both ends of the road. */
  private addSouthCorners() {
    const line = (id: string) => this.roads.find((road) => road.id === id)!;
    const { gate, road, polonias, morita } = SOUTH_LINES;
    const [into, out] = gate.map((id) => line(id).points);
    const east = line('eastbound').points;
    const up = [...line(road).points].reverse();
    // Metres of asphalt before and after the corner itself.
    const [enter, leave] = [into, out].map((way) => {
      const { index } = way
        .map((point, i) => ({ index: i, gap: nearest(east, ...point).distance }))
        .reduce((best, item) => (item.gap < best.gap ? item : best));
      return { index, join: nearest(east, ...way[index]).index };
    });
    const corners: [string, Point[]][] = [
      [
        'south-in',
        [
          ...east.slice(enter.join - 6, enter.join - 1),
          ...into.slice(enter.index + 2, enter.index + 7),
        ],
      ],
      [
        'south-out',
        [
          ...out.slice(leave.index - 6, leave.index - 1),
          ...east.slice(leave.join + 2, leave.join + 8),
        ],
      ],
      ['south-fork', [...up.slice(-6), ...line(morita[0]).points.slice(1, 7)]],
    ];
    const { name } = line(road);
    for (const [id, corner] of corners)
      this.addLevel(id, name, 3.4, densify(rounded(corner, 40), STEP));
    for (const [id, last] of [
      ['polonias-end', polonias],
      ['morita-end', morita[2]],
    ]) {
      const street = line(last);
      const [end, before] = [...street.points].reverse();
      this.addTurningPlace(id, street, end, before);
    }
  }

  /** Room to turn round where a street ends. */
  private addTurningPlace(id: string, street: Road, end: Point, before: Point) {
    const turn = Math.atan2(end[1] - before[1], end[0] - before[0]);
    const { radius, half } = TURNING;
    const centre: Point = [end[0] + Math.cos(turn) * radius, end[1] + Math.sin(turn) * radius];
    const circle = Array.from({ length: 24 }, (_, i): Point => {
      const at = turn + Math.PI - (i / 24) * Math.PI * 2;
      // Travelled with the kerb on the right, as everywhere in Venezuela.
      return [centre[0] + Math.cos(at) * radius, centre[1] + Math.sin(at) * radius];
    });
    const level = this.blend(this.hits(...end))!.height;
    this.add(
      id,
      street.name,
      'zone',
      half,
      [...circle, circle[0]],
      [...circle, circle[0]].map(() => level),
      true,
    );
  }

  private addLevel(id: string, name: string, half: number, points: Point[]) {
    const met = points.map(([x, z]) => this.blend(this.hits(x, z))!.height);
    // The hairpin joins two streets of different height: it climbs evenly from one to the other.
    const ends = new Map([0, met.length - 1].map((i) => [i, met[i]]));
    const heights = id === 'picacho-return' ? profile(met, ends, STEP, 60) : met;
    this.add(id, name, 'zone', half, points, heights);
  }

  private addMapped(id: string, road: SiteData['roads'][number], points: Point[]) {
    const open = ZONE.has(road.id) && !SHUT.includes(id);
    const kind = road.ops ? 'ops' : open ? 'zone' : 'street';
    const width =
      road.ops && road.highway === 'residential'
        ? 6.2
        : HILL.has(road.id) || DOWNTOWN.has(road.id)
          ? 6.8
          : OUTSKIRTS.has(road.id)
            ? // Estimated on the satellite view: the map does not give any width.
              SOUTH.gate.includes(road.id)
              ? 5.4
              : 7.4
            : (WIDTHS[road.highway] ?? 5.5);
    const name = (open && NAMED[road.id]) || (road.name ?? NAMED[road.id] ?? NAMES[kind]);
    const fixed = new Map<number, number>();
    points.forEach(([x, z], i) => {
      // A side street that runs beside the climb keeps its level: their pavements touch.
      // So do both carriageways of the Panamericana.
      const beside = ({ margin, road: other }: RoadHit) =>
        kind === 'street' &&
        margin < width / 2 + SIDEWALK * 2 &&
        (other.id === PICACHO_LINES.climb || (name === PANAMERICANA && other.name === name));
      const hits = this.hits(x, z).filter((hit) => hit.margin < 0.5 || beside(hit));
      if (hits.length) fixed.set(i, this.blend(hits)!.height);
    });
    const start = fixed.get(0);
    const level = LEVEL_START.get(road.id);
    if (start !== undefined && level !== undefined && id.endsWith('-0'))
      lengths(points).forEach((station, i) => station <= level && fixed.set(i, start));
    const heights = profile(
      points.map(([x, z]) => this.relief.at(x, z)),
      fixed,
      STEP,
      road.ops
        ? 200
        : HILL.has(road.id) || road.id === TOWN.climb || OUTSKIRTS.has(road.id)
          ? 150
          : DOWNTOWN.has(road.id)
            ? 90
            : 28,
    );
    this.add(id, name, kind, width / 2, points, heights);
    this.roads[this.roads.length - 1].service = kind === 'street' && road.highway === 'service';
  }

  /** Whether a road is there no more than the way between the stalls of a car park. */
  isAisle({ road, index, t }: Pick<RoadHit, 'road' | 'index' | 't'>): boolean {
    if (!road.service) return false;
    const [a, b] = [road.points[index], road.points[Math.min(index + 1, road.points.length - 1)]];
    return this.carParks.has(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
  }

  /** The roads near a place, without the ways between stalls. */
  streets(x: number, z: number): RoadHit[] {
    return this.hits(x, z).filter((hit) => !this.isAisle(hit));
  }

  private add(
    id: string,
    name: string,
    kind: RoadKind,
    half: number,
    points: Point[],
    heights: number[],
    closed = false,
  ) {
    const road = { id, name, kind, half, points, heights, stations: lengths(points), closed };
    this.roads.push(road);
    this.index.add(road, points);
  }

  /** Line half way between two opposite carriageways, in the direction of the first. */
  private middleLine(forward: readonly Point[], back: readonly Point[]): Point[] {
    return densify(forward, 12).map(([x, z]) => {
      const hit = nearest(back, x, z);
      const [a, b] = [back[hit.index], back[hit.index + 1]];
      return [(x + a[0] + (b[0] - a[0]) * hit.t) / 2, (z + a[1] + (b[1] - a[1]) * hit.t) / 2];
    });
  }

  /**
   * OSM centrelines are drawn closer together than the real lanes are wide.
   * Push each carriageway outwards by the minimum that leaves room for the
   * median and for the overpass.
   */
  private spread(points: Point[], spine: readonly Point[], deck: readonly Point[]): Point[] {
    const last = deck.length - 1;
    return points.map(([x, z], i) => {
      if (i < 3 || i > points.length - 4) return [x, z];
      const hit = nearest(spine, x, z);
      const beside = nearest(deck, x, z);
      const along = (beside.index + beside.t) / last;
      const near = beside.distance < 20 ? smoothstep(0, 0.12, Math.min(along, 1 - along)) : 0;
      const wanted = LANE + 0.45 + near * (OVERPASS.half + 0.35);
      const offset = Math.abs(hit.side);
      if (offset >= wanted || hit.distance > 12) return [x, z];
      const [a, b] = [spine[hit.index], spine[hit.index + 1]];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const push = (wanted - offset) * Math.sign(hit.side);
      return [x - ((b[1] - a[1]) / size) * push, z + ((b[0] - a[0]) / size) * push];
    });
  }

  /** Every ground road near a place, with the distance to its edge (negative on the asphalt). */
  hits(x: number, z: number, accept: (road: Road) => boolean = () => true): RoadHit[] {
    const best = new Map<Road, RoadHit>();
    for (const { owner, index } of this.index.at(x, z)) {
      const [a, b] = [owner.points[index], owner.points[index + 1]];
      if (squareTo(a, b, x, z) > (owner.half + INFLUENCE) ** 2 || !accept(owner)) continue;
      const hit = hitSegment(a, b, x, z, index);
      const margin = hit.distance - owner.half;
      if (margin > INFLUENCE || margin >= (best.get(owner)?.margin ?? Infinity)) continue;
      const height = owner.heights[index] * (1 - hit.t) + owner.heights[index + 1] * hit.t;
      best.set(owner, { road: owner, margin, side: hit.side, height, index, t: hit.t });
    }
    return [...best.values()];
  }

  /** Continuous height where several roads meet. */
  blend(hits: readonly RoadHit[]): { height: number; margin: number } | null {
    if (!hits.length) return null;
    let sum = 0;
    let weights = 0;
    let margin = Infinity;
    for (const hit of hits) {
      const weight = 1 / (Math.max(0, hit.margin) + 0.4) ** 3 + Math.max(0, -hit.margin);
      sum += weight * hit.height;
      weights += weight;
      margin = Math.min(margin, hit.margin);
    }
    return { height: sum / weights, margin };
  }

  onDeck(x: number, z: number) {
    const hit = nearest(this.deck.points, x, z);
    const { heights } = this.deck;
    const mix = (values: readonly number[]) =>
      values[hit.index] * (1 - hit.t) + values[hit.index + 1] * hit.t;
    const ended =
      (hit.index === 0 && hit.t === 0) || (hit.index === heights.length - 2 && hit.t === 1);
    return {
      over: hit.distance <= this.deck.half && !(ended && hit.distance > 0.01),
      distance: hit.distance,
      side: hit.side,
      height: mix(heights),
      ground: mix(this.deckGround),
      index: hit.index,
      t: hit.t,
    };
  }

  /** Bare terrain shaped by the roads. */
  ground(x: number, z: number): number {
    const base = this.relief.at(x, z);
    const road = this.blend(this.hits(x, z));
    if (!road) return base;
    return (
      road.height +
      (base - road.height) *
        smoothstep(SIDEWALK + 0.6, INFLUENCE - 1, clamp(road.margin, 0, INFLUENCE))
    );
  }
}
